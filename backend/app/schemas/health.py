from typing import Literal
from app.schemas.base import StrictSchema


class HealthResponse(StrictSchema):
    status: Literal["ok"] = "ok"
    service: Literal["EVGuard AI"] = "EVGuard AI"
    mode: Literal["inference-ready"] = "inference-ready"
