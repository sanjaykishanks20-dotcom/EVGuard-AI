"""Reusable CPU detector; probabilities are not calibrated confidence scores."""
from dataclasses import dataclass
import numpy as np
import torch
from app.core.config import ArtifactPaths, THRESHOLD
from app.inference.artifacts import load_artifacts, load_model
from app.inference.preprocessing import Preprocessor


@dataclass(frozen=True)
class DetectionBatch:
    probability_dos: np.ndarray
    prediction: np.ndarray
    labels: tuple[str, ...]
    threshold: float = THRESHOLD


class Detector:
    """Instantiate once and reuse; accepts already-preprocessed windows."""
    def __init__(self, paths: ArtifactPaths | None = None):
        self.artifacts = load_artifacts(paths)
        self.preprocessor = Preprocessor(self.artifacts)
        self.model = load_model(self.artifacts)

    def predict(self, windows: np.ndarray) -> DetectionBatch:
        values = np.asarray(windows, dtype=np.float32)
        if values.ndim != 3 or values.shape[1:] != (10, 33) or values.shape[0] == 0:
            raise ValueError("Expected a non-empty window batch with shape (batch, 10, 33)")
        if not np.isfinite(values).all():
            raise ValueError("Inference windows must contain only finite values")
        with torch.no_grad():
            logits = self.model(torch.tensor(values, dtype=torch.float32, device="cpu"))
            probabilities = torch.sigmoid(logits).cpu().numpy()
        predictions = (probabilities >= THRESHOLD).astype(np.int64)
        return DetectionBatch(probabilities, predictions,
                              tuple("DoS" if p else "Benign" for p in predictions))
