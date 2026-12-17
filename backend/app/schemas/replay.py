"""Recorded-data replay contracts; never imply a physical EVSE connection."""
from typing import Annotated, Literal
from pydantic import Field, field_validator
from app.schemas.base import StrictSchema

REPLAY_DESCRIPTION = (
    "Recorded CICEVSE2024-derived EVSE host telemetry is replayed to demonstrate "
    "the streaming inference pipeline. This is not a live connection to a physical EV charging station."
)
Speed = Annotated[float, Field(ge=0.5, le=100, description="Demo observations per second; not recorded physical timing.")]
ReplayState = Literal["idle", "playing", "paused", "stopped", "completed"]


class CreateSession(StrictSchema):
    observations_per_second: Speed = 5.0
    run_ids: list[int] | None = Field(default=None, min_length=1, description="Optional run filter. Original dataset order is retained.")

    @field_validator("run_ids")
    @classmethod
    def unique_runs(cls, value):
        if value is not None and len(value) != len(set(value)):
            raise ValueError("Run IDs must be unique")
        return value


class SpeedRequest(StrictSchema):
    observations_per_second: Speed


class SeekRequest(StrictSchema):
    source_index: Annotated[int, Field(ge=0, description="Zero-based position in the original CSV; must belong to selected runs.")]


class SessionView(StrictSchema):
    session_id: str
    mode: Literal["dataset_replay"] = "dataset_replay"
    dataset_description: str = REPLAY_DESCRIPTION
    status: ReplayState
    generation: int
    event_sequence: int
    cursor: int
    next_source_index: int | None
    current_run_id: int | None
    selected_run_ids: list[int]
    total_observations: int
    observations_per_second: Speed
    emitted_observations: int
    emitted_predictions: int
    buffer_size: int
    required_window_size: Literal[10] = 10
    window_ready: bool


class ReplayStatusEvent(SessionView):
    event_type: Literal["replay_status", "replay_complete"]


class EventBase(StrictSchema):
    event_type: str
    session_id: str
    mode: Literal["dataset_replay"] = "dataset_replay"
    generation: int
    event_sequence: int


class TelemetryEvent(EventBase):
    event_type: Literal["telemetry"] = "telemetry"
    source_index: int
    run_id: int
    raw_row_id: int
    recorded_time: float | None
    recorded_time_numeric: float | None
    buffer_size: int
    required_window_size: Literal[10] = 10
    window_ready: bool
    features: dict[str, int | float | str | None]


class PredictionEvent(EventBase):
    event_type: Literal["prediction", "alert"]
    run_id: int
    window_source_indices: list[int]
    window_end_source_index: int
    window_end_raw_row_id: int
    recorded_time: float | None
    prediction: Literal["Benign", "DoS"]
    prediction_code: Literal[0, 1]
    dos_probability: Annotated[float, Field(ge=0, le=1)]
    threshold: Literal[0.5] = 0.5
    recorded_ground_truth: Literal["Benign", "DoS"]
    recorded_ground_truth_code: Literal[0, 1]


class ReplayErrorEvent(EventBase):
    event_type: Literal["error"] = "error"
    code: str
    message: str
