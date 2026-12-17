"""Saved within-run training statistics only. Never fit or clamp new inputs."""
from pathlib import Path
import numpy as np
import pandas as pd
from sklearn.preprocessing import StandardScaler

ROOT = Path(__file__).resolve().parents[3]
ARTIFACT_DIR = ROOT / "notebooks/results/multiclass_80_20"
PREFIX = "FINAL_multiclass_80_20_"


class MulticlassPreprocessor:
    def __init__(self):
        self.features = tuple(pd.read_csv(ARTIFACT_DIR / (PREFIX + "features.csv"))["feature"])
        stats = pd.read_csv(ARTIFACT_DIR / (PREFIX + "preprocessing.csv"))
        if len(self.features) != 96 or len(set(self.features)) != 96 or tuple(stats.feature) != self.features:
            raise ValueError("Research feature contract mismatch")
        if list(stats.columns) != ["feature", "train_median", "shift", "scaler_mean", "scaler_scale"]:
            raise ValueError("Research preprocessing columns mismatch")
        if not np.isfinite(stats.iloc[:, 1:].to_numpy(dtype=float)).all() or (stats.scaler_scale <= 0).any() or (stats['shift'] < 0).any():
            raise ValueError("Invalid saved research preprocessing statistics")
        self.medians = stats.set_index("feature").train_median
        self.shift = stats['shift'].to_numpy(dtype=np.float32)
        self.scaler = StandardScaler()
        self.scaler.mean_ = stats.scaler_mean.to_numpy(dtype=np.float64)
        self.scaler.scale_ = stats.scaler_scale.to_numpy(dtype=np.float64)
        self.scaler.n_features_in_ = 96

    def transform(self, frame):
        if not frame.columns.is_unique or set(frame.columns) != set(self.features) or frame.empty:
            raise ValueError("Exactly the 96 named research features are required; metadata and unknown columns are rejected")
        values = frame.loc[:, list(self.features)].apply(pd.to_numeric, errors="coerce").fillna(self.medians).to_numpy(dtype=np.float32)
        shifted = values + self.shift
        if not np.isfinite(shifted).all() or (shifted <= -1).any():
            raise ValueError("Telemetry is non-finite or outside log1p domain after the saved training shift")
        logged = np.log1p(shifted).astype(np.float32)
        scaled = self.scaler.transform(logged).astype(np.float32)
        if not np.isfinite(scaled).all():
            raise ValueError("Preprocessed research telemetry must be finite")
        return scaled
