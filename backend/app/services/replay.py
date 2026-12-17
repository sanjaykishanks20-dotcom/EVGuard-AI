"""Deterministic row advancement and independent, paced in-memory sessions."""
import asyncio
from collections import deque
from dataclasses import dataclass, field
import logging
from uuid import uuid4
import numpy as np
import pandas as pd
from app.core.config import ArtifactPaths, FEATURES
from app.schemas.prediction import PredictionRequest
from app.schemas.replay import (CreateSession, SessionView, ReplayStatusEvent,
    TelemetryEvent, PredictionEvent, ReplayErrorEvent)
from app.services.predictions import PredictionService
from app.websocket.manager import SubscriptionManager

logger = logging.getLogger(__name__)


class ReplayError(ValueError):
    def __init__(self, status, code, message):
        super().__init__(message)
        self.status, self.code, self.message = status, code, message


@dataclass(frozen=True)
class ReplayRow:
    source_index: int
    run_id: int
    raw_row_id: int
    recorded_time: float | None
    recorded_time_numeric: float | None
    target: int
    features: dict


class ReplayDataset:
    def __init__(self, frame: pd.DataFrame):
        required = [*FEATURES, "run_id", "raw_row_id", "time", "time_numeric", "target"]
        if not frame.columns.is_unique or not set(required).issubset(frame.columns):
            raise ValueError("Replay dataset is missing required telemetry or metadata")
        if frame.empty or not frame.target.isin([0, 1]).all():
            raise ValueError("Replay dataset must have recorded binary targets")
        for name in ("run_id", "raw_row_id"):
            values = pd.to_numeric(frame[name], errors="raise").to_numpy(dtype=float)
            if not np.isfinite(values).all() or not (values == np.floor(values)).all():
                raise ValueError("Replay identifiers must be finite integers")
        rows = []
        for position, values in enumerate(frame[required].to_dict(orient="records")):
            def nullable(value):
                return None if pd.isna(value) else value
            rows.append(ReplayRow(position, int(values["run_id"]), int(values["raw_row_id"]),
                nullable(values["time"]), nullable(values["time_numeric"]), int(values["target"]),
                {name: nullable(values[name]) for name in FEATURES}))
        self.rows = tuple(rows)
        self.run_ids = tuple(dict.fromkeys(row.run_id for row in rows))

    @classmethod
    def load(cls):
        return cls(pd.read_csv(ArtifactPaths().dataset))


@dataclass
class ReplaySession:
    session_id: str
    rows: tuple[ReplayRow, ...]
    speed: float
    status: str = "idle"
    cursor: int = 0
    current_run_id: int | None = None
    buffer: deque = field(default_factory=lambda: deque(maxlen=10))
    emitted_observations: int = 0
    emitted_predictions: int = 0
    generation: int = 0
    event_sequence: int = 0
    lock: asyncio.Lock = field(default_factory=asyncio.Lock)
    wake: asyncio.Event = field(default_factory=asyncio.Event)
    task: asyncio.Task | None = None
    closed: bool = False

    def view(self):
        return SessionView(session_id=self.session_id, status=self.status,
            generation=self.generation, event_sequence=self.event_sequence,
            cursor=self.cursor, next_source_index=(self.rows[self.cursor].source_index if self.cursor < len(self.rows) else None),
            current_run_id=self.current_run_id, selected_run_ids=list(dict.fromkeys(r.run_id for r in self.rows)),
            total_observations=len(self.rows), observations_per_second=self.speed,
            emitted_observations=self.emitted_observations, emitted_predictions=self.emitted_predictions,
            buffer_size=len(self.buffer), window_ready=len(self.buffer) == 10)


class ReplayService:
    def __init__(self, dataset: ReplayDataset, predictions: PredictionService, max_sessions=16):
        self.dataset = dataset
        self.predictions = predictions  # Same service and detector as POST /predict.
        self.sessions: dict[str, ReplaySession] = {}
        self.connections = SubscriptionManager()
        self.max_sessions = max_sessions

    def create(self, request: CreateSession):
        if len(self.sessions) >= self.max_sessions:
            raise ReplayError(429, "session_limit", "Delete an existing session before creating another.")
        if request.run_ids is not None and not set(request.run_ids).issubset(self.dataset.run_ids):
            raise ReplayError(422, "unknown_run", "Selected run is not present in the replay dataset.")
        rows = tuple(r for r in self.dataset.rows if request.run_ids is None or r.run_id in request.run_ids)
        session = ReplaySession(str(uuid4()), rows, request.observations_per_second)
        self.sessions[session.session_id] = session
        return session

    def get(self, session_id):
        session = self.sessions.get(session_id)
        if session is None or session.closed:
            raise ReplayError(404, "session_not_found", "Replay session not found.")
        return session

    def _publish(self, session, event_class, **fields):
        session.event_sequence += 1
        event = event_class(session_id=session.session_id, generation=session.generation,
            event_sequence=session.event_sequence, **fields).model_dump(mode="json")
        self.connections.publish(session.session_id, event)
        return event

    def _status(self, session, event_type="replay_status"):
        session.event_sequence += 1
        event = ReplayStatusEvent(**session.view().model_dump(), event_type=event_type).model_dump(mode="json")
        self.connections.publish(session.session_id, event)
        return event

    async def status(self, session_id):
        session = self.get(session_id)
        async with session.lock:
            return session.view()

    async def subscribe(self, session_id):
        session = self.get(session_id)
        async with session.lock:
            try:
                queue = self.connections.subscribe(session_id)
            except ValueError as exc:
                raise ReplayError(429, "subscriber_limit", "Session subscriber limit reached.") from exc
            queue.put_nowait(ReplayStatusEvent(**session.view().model_dump(), event_type="replay_status").model_dump(mode="json"))
            return queue

    async def control(self, session_id, action, value=None):
        session = self.get(session_id)
        async with session.lock:
            if session.closed:
                raise ReplayError(404, "session_not_found", "Replay session not found.")
            if action == "start":
                if session.status == "completed":
                    raise ReplayError(409, "replay_completed", "Restart or seek before starting a completed replay.")
                session.status = "playing"
            elif action == "pause":
                if session.status not in ("playing", "paused"):
                    raise ReplayError(409, "invalid_transition", "Only a playing replay can be paused.")
                session.status = "paused"
            elif action == "stop":
                session.status = "stopped"
                session.buffer.clear()
                session.current_run_id = None
            elif action in ("restart", "seek"):
                cursor = 0
                if action == "seek":
                    cursor = next((i for i, row in enumerate(session.rows) if row.source_index == value), None)
                    if cursor is None:
                        raise ReplayError(422, "invalid_seek", "Source index is outside the selected replay rows.")
                session.cursor = cursor
                session.buffer.clear()
                session.current_run_id = None
                session.emitted_observations = session.emitted_predictions = 0
                session.generation += 1
                session.status = "idle" if action == "restart" else "paused"
            elif action == "speed":
                if not isinstance(value, (int, float)) or not 0.5 <= value <= 100:
                    raise ReplayError(422, "invalid_speed", "Speed must be between 0.5 and 100 observations per second.")
                session.speed = float(value)
            else:
                raise ReplayError(422, "invalid_control", "Unknown replay control.")
            self._status(session)
            session.wake.set()
            if action == "start" and (session.task is None or session.task.done()):
                session.task = asyncio.create_task(self._run(session), name=f"replay-{session.session_id}")
            return session.view()

    async def advance(self, session):
        """Consume at most one row. Shared by the clock runner and numerical tests."""
        async with session.lock:
            if session.closed or session.status != "playing":
                return []
            if session.cursor >= len(session.rows):
                session.status = "completed"
                return [self._status(session, "replay_complete")]
            row = session.rows[session.cursor]
            if row.run_id != session.current_run_id:
                session.buffer.clear()
                session.current_run_id = row.run_id
            session.buffer.append(row)
            session.cursor += 1
            session.emitted_observations += 1
            events = [self._publish(session, TelemetryEvent, source_index=row.source_index,
                run_id=row.run_id, raw_row_id=row.raw_row_id, recorded_time=row.recorded_time,
                recorded_time_numeric=row.recorded_time_numeric, features=dict(row.features),
                buffer_size=len(session.buffer), window_ready=len(session.buffer) == 10)]
            if len(session.buffer) == 10:
                try:
                    # Metadata is excluded before it reaches even preprocessing.
                    payload = PredictionRequest(observations=[dict(r.features) for r in session.buffer])
                    result = await asyncio.to_thread(self.predictions.predict, payload)
                except Exception:
                    logger.exception("Replay inference failed")
                    session.status = "stopped"
                    session.buffer.clear()
                    events.append(self._publish(session, ReplayErrorEvent, code="inference_failed",
                        message="Replay stopped because inference failed."))
                    events.append(self._status(session))
                    return events
                session.emitted_predictions += 1
                fields = dict(run_id=row.run_id, window_source_indices=[r.source_index for r in session.buffer],
                    window_end_source_index=row.source_index, window_end_raw_row_id=row.raw_row_id,
                    recorded_time=row.recorded_time, prediction=result.prediction,
                    prediction_code=result.prediction_code, dos_probability=result.dos_probability,
                    threshold=result.threshold, recorded_ground_truth="DoS" if row.target else "Benign",
                    recorded_ground_truth_code=row.target)
                events.append(self._publish(session, PredictionEvent, event_type="prediction", **fields))
                if result.prediction_code == 1:
                    events.append(self._publish(session, PredictionEvent, event_type="alert", **fields))
            if session.cursor == len(session.rows):
                session.status = "completed"
                events.append(self._status(session, "replay_complete"))
            return events

    async def _run(self, session):
        try:
            while not session.closed:
                session.wake.clear()
                if session.status == "playing":
                    await self.advance(session)
                    # Interval follows completed row work; rates are bounded demo
                    # targets, not promises of physical sampling or throughput.
                    try:
                        await asyncio.wait_for(session.wake.wait(), timeout=1 / session.speed)
                    except asyncio.TimeoutError:
                        pass
                else:
                    await session.wake.wait()
        except asyncio.CancelledError:
            raise
        except Exception:
            logger.exception("Replay runner failed")
            async with session.lock:
                session.status = "stopped"
                session.buffer.clear()
                self._publish(session, ReplayErrorEvent, code="replay_failed", message="Replay stopped due to an internal error.")
                self._status(session)

    async def delete(self, session_id):
        session = self.get(session_id)
        async with session.lock:
            session.status = "stopped"
            session.buffer.clear()
            session.current_run_id = None
            session.closed = True
            view = session.view()
            self._status(session)
            session.wake.set()
        if session.task is not None:
            await session.task
        self.connections.close(session_id)
        self.sessions.pop(session_id, None)
        return view

    async def shutdown(self):
        for session_id in list(self.sessions):
            await self.delete(session_id)
