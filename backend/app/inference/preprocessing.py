"""Saved preprocessing only: no fitting, feature selection or replay."""
from dataclasses import dataclass
import numpy as np
import pandas as pd
from app.core.config import FEATURES, WINDOW_SIZE
from app.inference.artifacts import Artifacts


class Preprocessor:
    def __init__(self, artifacts: Artifacts):
        self.medians = artifacts.medians
        self.scaler = artifacts.scaler

    def transform(self, observations: pd.DataFrame) -> np.ndarray:
        if not isinstance(observations, pd.DataFrame):
            raise TypeError("Observations must be a pandas DataFrame with named telemetry columns")
        if not observations.columns.is_unique:
            raise ValueError("Duplicate observation column names are not allowed")
        missing = [name for name in FEATURES if name not in observations.columns]
        if missing:
            raise ValueError(f"Missing required telemetry columns: {missing}")
        if observations.empty:
            raise ValueError("At least one observation is required")
        numeric = observations.loc[:, list(FEATURES)].apply(pd.to_numeric, errors="coerce")
        filled = numeric.fillna(self.medians)
        values = filled.to_numpy(dtype=np.float32)
        if not np.isfinite(values).all():
            raise ValueError("Telemetry must be finite after numeric coercion and saved-median imputation")
        logged = np.log1p(np.maximum(values, 0))
        transformed = self.scaler.transform(logged)
        if not np.isfinite(transformed).all():
            raise ValueError("Preprocessed telemetry contains non-finite values")
        return transformed


@dataclass(frozen=True)
class WindowBatch:
    windows: np.ndarray
    targets: np.ndarray
    run_ids: np.ndarray
    source_positions: np.ndarray


def build_run_safe_windows(transformed: np.ndarray, observations: pd.DataFrame) -> WindowBatch:
    """Verification windows in first-seen run order, retaining within-run order.

    Disjoint occurrences of one run ID are rejected rather than silently
    joining capture segments. Source positions are relative to observations.
    """
    values = np.asarray(transformed)
    if values.shape != (len(observations), 33) or not np.isfinite(values).all():
        raise ValueError("Transformed observations must be finite with shape (rows, 33)")
    if not {"run_id", "target"}.issubset(observations.columns):
        raise ValueError("Window verification requires run_id and target columns")
    if observations["run_id"].isna().any() or not observations["target"].isin([0, 1]).all():
        raise ValueError("Run IDs must be present and targets must be binary 0/1")
    runs = observations["run_id"].to_numpy()
    positions = []
    for run in pd.unique(runs):
        indices = np.flatnonzero(runs == run)
        if len(indices) > 1 and not np.all(np.diff(indices) == 1):
            raise ValueError(f"Run {run} occurs in disjoint source segments")
        for start in range(len(indices) - WINDOW_SIZE + 1):
            positions.append(indices[start:start + WINDOW_SIZE])
    positions = np.asarray(positions, dtype=np.int64).reshape(-1, WINDOW_SIZE)
    ends = positions[:, -1]
    return WindowBatch(
        values[positions].astype(np.float32),
        observations["target"].to_numpy(dtype=np.int64)[ends],
        runs[ends], positions,
    )
