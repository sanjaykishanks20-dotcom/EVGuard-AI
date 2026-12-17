"""Load only the explicit, trusted local production artifacts."""
from dataclasses import dataclass
import json
import joblib
import numpy as np
import pandas as pd
import torch
from sklearn.preprocessing import StandardScaler

from app.core.config import ArtifactPaths, FEATURES, PARAMETER_COUNT
from app.inference.model import TemporalTransformer


class ArtifactContractError(ValueError):
    """An artifact differs from the immutable production contract."""


def require(condition, message):
    if not condition:
        raise ArtifactContractError(message)


@dataclass(frozen=True)
class Artifacts:
    config: dict
    medians: pd.Series
    scaler: StandardScaler
    verification: dict
    checkpoint: dict


def load_artifacts(paths: ArtifactPaths | None = None) -> Artifacts:
    paths = paths or ArtifactPaths()
    for path in (paths.config, paths.medians, paths.scaler, paths.checkpoint, paths.verification):
        if not path.is_file():
            raise FileNotFoundError(f"Required production artifact missing: {path}")
    config = json.loads(paths.config.read_text(encoding="utf-8"))
    for key, expected in {"model_name": "strict_temporal_transformer", "num_features": 33,
                          "window_size": 10, "stride": 1, "threshold": 0.5}.items():
        require(config.get(key) == expected, f"Invalid model_config {key}: expected {expected}")
    require(config.get("feature_names") == list(FEATURES), "Configured feature order differs from production contract")
    require(config.get("preprocessing") == {
        "numeric_coercion": True, "imputation": "training_median", "negative_clamp": 0,
        "transform": "log1p", "scaler": "StandardScaler",
        "scaler_fit_scope": "training_observations_only",
    }, "Preprocessing configuration differs from verified pipeline")
    table = pd.read_csv(paths.medians)
    require(list(table.columns) == ["feature", "median"], "Invalid training median columns")
    require(table["feature"].tolist() == list(FEATURES), "Median feature order differs from configuration")
    medians = pd.to_numeric(table.set_index("feature")["median"], errors="raise")
    require(np.isfinite(medians.to_numpy()).all(), "Training medians must be finite")
    # joblib is a pickle format: this path must remain a trusted local artifact,
    # never an uploaded or remote file.
    scaler = joblib.load(paths.scaler)
    require(isinstance(scaler, StandardScaler), "Expected saved StandardScaler")
    require(getattr(scaler, "n_features_in_", None) == 33, "Scaler must have 33 inputs")
    for name in ("mean_", "var_", "scale_"):
        values = np.asarray(getattr(scaler, name, []))
        require(values.shape == (33,) and np.isfinite(values).all(), f"Invalid scaler {name}")
    require((scaler.scale_ > 0).all() and (scaler.var_ >= 0).all(), "Invalid scaler scale/variance")
    require(scaler.with_mean and scaler.with_std, "Scaler centering and scaling must be enabled")
    if hasattr(scaler, "feature_names_in_"):
        require(list(scaler.feature_names_in_) == list(FEATURES), "Scaler feature order mismatch")
    verification = json.loads(paths.verification.read_text(encoding="utf-8"))
    for key, expected in {"pipeline_verified": True, "saved_prediction_match": True,
                          "test_windows": 1359, "maximum_probability_difference": 0.0,
                          "mean_probability_difference": 0.0}.items():
        require(verification.get(key) == expected, f"Invalid verification metadata: {key}")
    # Permit only the NumPy metadata types used by this checkpoint. Do not fall
    # back to unrestricted pickle loading (weights_only=False).
    with torch.serialization.safe_globals([
        np._core.multiarray.scalar, np.dtype, np.dtypes.Float64DType,
    ]):
        checkpoint = torch.load(paths.checkpoint, map_location="cpu", weights_only=True)
    require(isinstance(checkpoint, dict), "Checkpoint must be a dictionary")
    require(checkpoint.get("num_features") == 33, "Checkpoint must have 33 features")
    require(isinstance(checkpoint.get("model_state_dict"), dict), "Missing model_state_dict")
    return Artifacts(config, medians, scaler, verification, checkpoint)


def load_model(artifacts: Artifacts) -> TemporalTransformer:
    model = TemporalTransformer()
    require(sum(p.numel() for p in model.parameters() if p.requires_grad) == PARAMETER_COUNT,
            "Model parameter count must equal 69,185")
    model.load_state_dict(artifacts.checkpoint["model_state_dict"], strict=True)
    model.eval()
    return model
