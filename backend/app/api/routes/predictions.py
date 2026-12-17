from fastapi import APIRouter, Depends
from app.api.dependencies import get_prediction_service
from app.schemas.prediction import PredictionRequest, PredictionResponse
from app.schemas.error import ErrorResponse
from app.services.predictions import PredictionService

router = APIRouter()


@router.post("/predict", response_model=PredictionResponse,
             responses={status: {"model": ErrorResponse} for status in (422, 500, 503)},
             tags=["Detection"])
def predict(payload: PredictionRequest, service: PredictionService = Depends(get_prediction_service)):
    """Transformer-Based Host-Level DoS Detection: one 10-observation window.

    Returns Benign or DoS at fixed threshold 0.5. Probability is the model's
    sigmoid output, not calibrated confidence. No live EVSE connection is implied.
    """
    return service.predict(payload)
