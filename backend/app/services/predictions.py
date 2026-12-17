from threading import Lock
import pandas as pd
from app.inference.detector import Detector
from app.schemas.prediction import PredictionRequest, PredictionResponse


class UnusableTelemetryError(ValueError):
    """The verified preprocessor could not recover the supplied values."""


class PredictionService:
    def __init__(self, detector: Detector):
        self.detector = detector
        self._lock = Lock()

    def predict(self, payload: PredictionRequest) -> PredictionResponse:
        frame = pd.DataFrame([row.model_dump(by_alias=True) for row in payload.observations])
        # Serialize access to the shared CPU service; do not block the event loop.
        with self._lock:
            try:
                transformed = self.detector.preprocessor.transform(frame)
            except (ValueError, TypeError, OverflowError) as exc:
                raise UnusableTelemetryError("Telemetry cannot be processed") from exc
            result = self.detector.predict(transformed.reshape(1, 10, 33))
        return PredictionResponse(
            prediction=result.labels[0], prediction_code=int(result.prediction[0]),
            dos_probability=float(result.probability_dos[0]),
            threshold=result.threshold, window_size=10,
        )
