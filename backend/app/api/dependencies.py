from fastapi import Request
from app.api.errors import DetectorUnavailableError
from app.services.predictions import PredictionService


def get_prediction_service(request: Request) -> PredictionService:
    if getattr(request.app.state, "detector", None) is None:
        raise DetectorUnavailableError()
    service = getattr(request.app.state, "prediction_service", None)
    if service is None:
        raise DetectorUnavailableError()
    return service
