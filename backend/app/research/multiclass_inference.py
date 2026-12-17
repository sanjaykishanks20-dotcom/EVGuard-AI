"""Isolated frozen known-class research inference; not production detection."""
from threading import Lock
import numpy as np
import pandas as pd
import torch
from app.research.multiclass_model import MulticlassTemporalTransformer
from app.research.multiclass_preprocessing import ARTIFACT_DIR, PREFIX, MulticlassPreprocessor

CLASSES = ("Benign", "DoS", "Reconnaissance", "Cryptojacking")


class MulticlassDetector:
    def __init__(self):
        self.preprocessor = MulticlassPreprocessor()
        checkpoint = torch.load(ARTIFACT_DIR / (PREFIX + "transformer.pt"), map_location="cpu", weights_only=True)
        expected = dict(num_features=96, num_classes=4, window_size=10, d_model=64, nhead=4,
                        num_layers=2, dim_feedforward=128, dropout=.3, parameters=73412)
        if any(checkpoint.get(k) != v for k, v in expected.items()):
            raise ValueError("Within-run checkpoint metadata mismatch")
        self.model = MulticlassTemporalTransformer()
        if sum(p.numel() for p in self.model.parameters()) != 73412:
            raise ValueError("Research parameter count mismatch")
        self.model.load_state_dict(checkpoint["model_state_dict"], strict=True)
        self.model.eval()
        self.lock = Lock()

    def probabilities(self, windows):
        values = np.asarray(windows, dtype=np.float32)
        if values.ndim != 3 or values.shape[1:] != (10, 96) or not len(values) or not np.isfinite(values).all():
            raise ValueError("Research windows require finite (batch, 10, 96) shape")
        with self.lock, torch.no_grad():
            return torch.softmax(self.model(torch.tensor(values, dtype=torch.float32)), dim=1).cpu().numpy()

    def predict(self, observations):
        if len(observations) != 10:
            raise ValueError("Exactly 10 observations are required")
        window = self.preprocessor.transform(pd.DataFrame(observations))[None]
        probs = self.probabilities(window)[0]
        code = int(probs.argmax())
        return dict(experimental=True, production_ready=False, zero_day_detection=False,
                    unseen_class_detection=False, protocol="within_run_chronological_60_20_20",
                    parameters=73412, num_features=96, window_size=10,
                    prediction=CLASSES[code], prediction_code=code,
                    probabilities={name: float(probs[i]) for i, name in enumerate(CLASSES)})
