from fastapi import APIRouter, Depends
from app.api.dependencies import get_prediction_service
from app.schemas.model import ModelResponse
from app.schemas.error import ErrorResponse
from app.services.predictions import PredictionService

router = APIRouter()


@router.get("/model", response_model=ModelResponse, responses={503: {"model": ErrorResponse}}, tags=["Model"])
def model_information(service: PredictionService = Depends(get_prediction_service)):
    """Readiness and loaded binary detector metadata. No inference or local paths."""
    detector = service.detector
    config = detector.artifacts.config
    return ModelResponse(
        status="ready", model_name=config["model_name"], task="binary_host_level_dos_detection",
        classes=("Benign", "DoS"), num_features=config["num_features"],
        window_size=config["window_size"], stride=config["stride"], threshold=config["threshold"],
        parameters=sum(p.numel() for p in detector.model.parameters() if p.requires_grad),
        device=str(next(detector.model.parameters()).device),
    )
