"""Isolated explanation route: current paused/completed replay window only."""
import asyncio
import logging
from typing import Annotated
from fastapi import APIRouter, Request
from pydantic import Field
from app.schemas.base import StrictSchema
from app.services.replay import ReplayError
from app.research.occlusion import explain_window

router = APIRouter(prefix="/api/v1/research", tags=["Research explanations"])
logger = logging.getLogger(__name__)


class ExplanationRequest(StrictSchema):
    session_id: str
    generation: Annotated[int, Field(ge=0)]
    source_indices: Annotated[list[Annotated[int, Field(ge=0)]], Field(min_length=10, max_length=10)]


@router.post("/explain")
async def explain(payload: ExplanationRequest, request: Request):
    service = request.app.state.replay_service
    if service is None:
        raise ReplayError(503, "replay_unavailable", "Dataset replay is not initialized.")
    session = service.sessions.get(payload.session_id)
    if session is None:
        raise ReplayError(404, "session_not_found", "Replay session does not exist.")
    async with session.lock:
        if session.closed or session.status not in ("paused", "completed"):
            raise ReplayError(409, "pause_required", "Pause replay before explaining its current window.")
        rows = tuple(session.buffer)
        if len(rows) != 10:
            raise ReplayError(409, "window_unavailable", "No valid 10-observation window available for explanation.")
        if session.generation != payload.generation or [r.source_index for r in rows] != payload.source_indices:
            raise ReplayError(409, "stale_window", "Replay window changed; select the current window again.")
        if len({r.run_id for r in rows}) != 1:
            raise ReplayError(409, "invalid_window", "Explanation requires one continuous acquisition run.")
        observations = [dict(row.features) for row in rows]
    gate = request.app.state.explanation_gate
    if gate.locked():
        raise ReplayError(429, "explanation_busy", "An explanation is already running. Try again shortly.")
    async with gate:
        try:
            result = await asyncio.to_thread(explain_window, request.app.state.detector, observations)
        except Exception as exc:
            logger.exception("Explanation failed")
            raise ReplayError(500, "explanation_failed", "Unable to compute this explanation.") from exc
    # Snapshot response remains explicitly identified even if controls changed during computation.
    return dict(result, session_id=payload.session_id, generation=payload.generation,
                source_indices=payload.source_indices, run_id=rows[-1].run_id)
