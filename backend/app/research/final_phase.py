"""Read-only saved final-phase evidence. Never loads or executes a model."""
import csv
import math
from typing import Literal

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse
from app.core.config import PROJECT_ROOT, FEATURES

router = APIRouter(prefix="/api/v1/research/final-phase", tags=["Final-phase research"])
RESULTS = PROJECT_ROOT / "notebooks/results/final_phase"
HEATMAPS = {"local": "integrated_gradients_temporal_heatmap.png",
            "global": "global_ig_dos_temporal_heatmap.png"}


def read_csv(filename, columns):
    try:
        with (RESULTS / filename).open(encoding="utf-8-sig", newline="") as source:
            reader = csv.DictReader(source)
            if set(reader.fieldnames or []) != set(columns):
                raise ValueError("Unexpected columns")
            rows = [{key: convert(row[key]) for key, convert in columns.items()} for row in reader]
        if not rows or any(not math.isfinite(value) for row in rows for value in row.values()
                           if isinstance(value, (int, float))):
            raise ValueError("Empty or nonfinite evidence")
        return rows
    except (OSError, ValueError, TypeError, KeyError, csv.Error) as exc:
        raise HTTPException(503, "Final-phase research artifact unavailable or invalid.") from exc


def robustness_rows(kind):
    magnitude = "sigma" if kind == "gaussian" else "epsilon"
    columns = {key: float for key in [magnitude, "accuracy", "precision", "recall", "f1", "roc_auc", "fpr", "fnr"]}
    columns.update({key: int for key in ["fp", "fn", "changed_predictions"]})
    rows = read_csv(f"{kind}_robustness_results.csv", columns)
    if any(row[magnitude] < 0 or any(not 0 <= row[key] <= 1 for key in
           ["accuracy", "precision", "recall", "f1", "roc_auc", "fpr", "fnr"])
           or any(not 0 <= row[key] <= 1359 for key in ["fp", "fn", "changed_predictions"]) for row in rows):
        raise HTTPException(503, "Invalid robustness metrics.")
    return sorted(rows, key=lambda row: row[magnitude])


@router.get("/robustness")
def robustness():
    return {"gaussian": robustness_rows("gaussian"), "fgsm": robustness_rows("fgsm"),
            "metadata": {"input_space": "standardized model-input space", "frozen_model": True,
                         "test_windows": 1359, "source": "notebooks/results/final_phase"}}


@router.get("/xai/{scope}")
def xai(scope: Literal["local", "global"]):
    global_scope = scope == "global"
    filename = "global_ig_dos_feature_importance.csv" if global_scope else "integrated_gradients_feature_importance.csv"
    column = "global_importance" if global_scope else "importance"
    rows = read_csv(filename, {"feature": str, column: float})
    if len(rows) != 33 or {row["feature"] for row in rows} != set(FEATURES) or any(row[column] < 0 for row in rows):
        raise HTTPException(503, "Invalid feature attribution evidence.")
    return {"ranking": sorted([{"feature": row["feature"], "importance": row[column]} for row in rows],
                              key=lambda row: row["importance"], reverse=True),
            "metadata": {"method": "Integrated Gradients", "scope": "global" if global_scope else "single research DoS window",
                         "dos_windows": 217 if global_scope else 1, "window_size": 10, "features": 33,
                         "baseline": "zero in standardized feature space", "output": "DoS logit",
                         "source": f"notebooks/results/final_phase/{filename}", "frozen_model": True},
            "heatmap_path": f"/api/v1/research/final-phase/images/{scope}"}


@router.get("/images/{scope}")
def heatmap(scope: Literal["local", "global"]):
    path = RESULTS / HEATMAPS[scope]
    if not path.is_file():
        raise HTTPException(503, "Final-phase temporal heatmap unavailable.")
    return FileResponse(path, media_type="image/png")
