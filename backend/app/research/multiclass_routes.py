"""Telemetry-only research API. Trusted model paths cannot be supplied by callers."""
import asyncio
import logging
from typing import Annotated
from fastapi import APIRouter, Request
from pydantic import Field
from app.schemas.base import StrictSchema
from app.schemas.prediction import TelemetryValue
from app.services.replay import ReplayError

router = APIRouter(prefix="/api/v1/research/multiclass", tags=["Experimental within-run multiclass"])
logger = logging.getLogger(__name__)


class MulticlassRequest(StrictSchema):
    observations: Annotated[list[Annotated[dict[str, TelemetryValue], Field(min_length=96, max_length=96)]],
                            Field(min_length=10, max_length=10)]


def ready_detector(request):
    detector = getattr(request.app.state, "multiclass_detector", None)
    if detector is None:
        raise ReplayError(503, "research_unavailable", "Research detector is not initialized. Start the research backend and retry.")
    return detector


@router.get("/contract")
async def contract(request: Request):
    return dict(features=list(ready_detector(request).preprocessor.features),
                num_features=96, window_size=10, experimental=True)


@router.post("/predict")
async def predict(payload: MulticlassRequest, request: Request):
    detector = ready_detector(request)
    if any(set(row) != set(detector.preprocessor.features) for row in payload.observations):
        raise ReplayError(422, "invalid_research_features", "Exactly the 96 research features are required; metadata is rejected.")
    try:
        return await asyncio.to_thread(detector.predict, payload.observations)
    except (ValueError, TypeError, OverflowError) as exc:
        raise ReplayError(422, "invalid_research_telemetry", "Telemetry must be finite after saved imputation and greater than -1 after the saved training shift.") from exc
    except Exception as exc:
        logger.exception("Multiclass research prediction failed")
        raise ReplayError(500, "research_inference_failed", "Research inference could not be completed.") from exc
