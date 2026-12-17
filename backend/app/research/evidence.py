"""Offline research evidence only: no training, predictions, or artifact writes."""
import csv
import hashlib
import io
import json
import math
from collections import Counter
from functools import lru_cache

from fastapi import APIRouter, HTTPException
from app.core.config import PROJECT_ROOT

router = APIRouter(prefix="/api/v1/research/evidence", tags=["Saved research evidence"])
RESULTS = PROJECT_ROOT / "notebooks/results"

# Explicit source registry prevents user-selected filesystem access. Preferred
# paths are resolved first; a unique relocated filename is accepted, never an
# arbitrary first match. A missing/ambiguous artifact is visible to the client.
SPECS = [
    ("benchmarks", "benchmark", "Eight-model benchmark", "paper_benchmark/final_paper_model_comparison.csv"),
    ("seeds", "rigor", "Five-seed stability · fixed 33", "rigorous_evaluation/original_fixed33_multiseed_metrics.csv"),
    ("grouped-fixed", "rigor", "Alternative grouped splits · fixed 33", "rigorous_evaluation/grouped_fixed33_results.csv"),
    ("grouped-fresh", "rigor", "Fresh feature selection per split", "rigorous_evaluation/fresh33_grouped_results.csv"),
    ("grouped-models", "rigor", "Grouped model comparison · fresh features", "rigorous_evaluation/grouped_all_models_comparison.csv"),
    ("reversal", "rigor", "Controlled benign-run reversal", "rigorous_evaluation/controlled_benign_reversal.csv"),
    ("ablation", "rigor", "Feature and temporal ablation", "rigorous_evaluation/feature_temporal_ablation.csv"),
    ("protocols", "protocols", "Evaluation protocol comparison", "rigorous_evaluation/binary_evaluation_protocol_comparison.csv"),
    ("paper-ml", "papers", "Literature-derived ML · our experiments", "paper_benchmark/published_ml_baselines.csv"),
    ("paper-complete", "papers", "ML and Transformer comparison", "paper_benchmark/complete_model_comparison.csv"),
    ("datcn", "papers", "Centralized DA-TCN · our adaptation", "paper_benchmark/datcn_strict_results.csv"),
    ("subtypes", "subtypes", "Seven excluded subtypes · two benign directions", "rigorous_evaluation/unseen_subtype_results.csv"),
    ("transfer", "cross", "Bidirectional transfer · LR / RF", "cross_dataset/cross_dataset_transfer_results.csv"),
    ("combined", "cross", "Combined training · LR / RF", "cross_dataset/combined_dataset_training_results.csv"),
    ("feature-transformer", "cross", "Row-level Feature Transformer", "cross_dataset/cross_dataset_transformer_results.csv"),
    ("cicev2025-internal", "cross", "CICEV2025 internal evaluation · grouped row split", "cross_dataset/cicev2025_internal_results.csv"),
    ("temporal-final", "improvement", "Six temporal representations · both directions", "rigorous_evaluation/FINAL_temporal_experiments.csv"),
    ("temporal-summary", "improvement", "Mean and worst-direction balanced accuracy", "rigorous_evaluation/FINAL_temporal_summary.csv"),
    ("temporal-improved", "improvement", "Raw, relative and hybrid experiments", "rigorous_evaluation/improved_temporal_transformer.csv"),
    ("temporal-window", "improvement", "Window-centered experiments", "rigorous_evaluation/window_relative_transformer.csv"),
    ("nb09-binary", "archive", "Notebook 09 · historical binary comparison", "final_binary_model_comparison.csv"),
    ("nb09-ablation", "archive", "Notebook 09 · architecture ablation", "FINAL_CNN_LSTM_architecture_ablation.csv"),
    ("nb09-seeds", "archive", "Notebook 09 · historical multiseed summary", "FINAL_binary_multiseed_summary.csv"),
    ("nb09-mcnemar", "archive", "Notebook 09 · McNemar test", "FINAL_mcnemar_cnn_lstm_vs_transformer.csv"),
    ("nb09-complexity", "archive", "Notebook 09 · deployment complexity", "FINAL_comparable_deployment_complexity.csv"),
    ("nb09-strict", "archive", "Notebook 09 · frozen binary reference", "results/transformer_33_strict_FINAL_test_results.json"),
    ("nb09-tcn", "archive", "Notebook 09 · TCN reference", "results/multiscale_tcn_se_attention_FINAL_test_results.json"),
    ("nb09-multiclass", "archive", "Notebook 09 · multiclass architectures", "multiclass_ablation_comparison.csv"),
    ("nb09-xgboost", "archive", "Notebook 09 · multiclass XGBoost", "xgboost_4class_summary.csv"),
    ("nb09-protocols", "archive", "Notebook 09 · multiclass protocols", "multiclass_80_20/FINAL_multiclass_protocol_comparison.csv"),
    ("nb09-shift", "archive", "Notebook 09 · multiclass run shift", "multiclass_run_level_distribution_shift_summary.csv"),
    ("nb09-features", "archive", "Notebook 09 · robust feature comparison", "robust_feature_test_comparison.csv"),
]
REGISTRY = {item[0]: dict(id=item[0], category=item[1], title=item[2], expected_path=item[3]) for item in SPECS}
METRICS = {
    "accuracy": ("accuracy", "Accuracy", "Test Accuracy"),
    "balanced_accuracy": ("balanced_accuracy", "Balanced Accuracy"),
    "f1": ("f1", "F1", "Test F1"), "roc_auc": ("roc_auc", "ROC-AUC", "Test AUC"),
    "fpr": ("fpr", "FPR", "Test FPR"), "fnr": ("fnr", "FNR"),
    "recall": ("recall", "Recall"), "precision": ("precision", "Precision"),
}


def resolve(spec):
    preferred = RESULTS / spec["expected_path"]
    paths = [preferred] if preferred.is_file() else list(RESULTS.rglob(preferred.name))
    if len(paths) != 1:
        raise ValueError("Missing artifact" if not paths else "Ambiguous artifact location")
    path = paths[0].resolve()
    if not path.is_relative_to(RESULTS.resolve()):
        raise ValueError("Artifact resolves outside research results")
    return path


def pick(row, *names):
    return next((row[name] for name in names if row.get(name) not in (None, "")), None)


def numeric(value):
    if value is None or str(value).strip().lower() in ("", "nan", "none", "null"):
        return None
    result = float(value)
    if not math.isfinite(result):
        raise ValueError("Nonfinite metric")
    return result


def normalized(row, index, artifact_id):
    metrics = {key: numeric(pick(row, *names)) for key, names in METRICS.items()}
    if any(v is not None and not 0 <= v <= 1 for v in metrics.values()):
        raise ValueError("Metric outside fraction range")
    derived = []
    if metrics["balanced_accuracy"] is None and metrics["fpr"] is not None and metrics["fnr"] is not None:
        metrics["balanced_accuracy"] = (2 - metrics["fpr"] - metrics["fnr"]) / 2
        derived.append("Balanced accuracy = (2 − FPR − FNR) / 2")
    experiment = pick(row, "Experiment", "experiment")
    protocol = pick(row, "Protocol", "protocol")
    # Reversal CSV retains stale 'Original' in lowercase protocol for fresh
    # features: its explicit experiment label is authoritative for direction.
    if artifact_id == "reversal" and experiment:
        protocol = "Benign_Reversed" if str(experiment).startswith("Reversed") else "Original"
    if artifact_id == "seeds":
        protocol = "Original"
    model = pick(row, "Model", "model", "model_name")
    if model == "Transformer":
        model = "Temporal Transformer (fresh 33)"
    counts = {key: numeric(pick(row, key, key.upper())) for key in ["tn", "fp", "fn", "tp"]}
    matrix = None
    if all(v is not None and v >= 0 and v.is_integer() for v in counts.values()):
        matrix = [[int(counts["tn"]), int(counts["fp"])], [int(counts["fn"]), int(counts["tp"])]]
    elif isinstance(row.get("confusion_matrix"), list):
        candidate = row["confusion_matrix"]
        if len(candidate) == 2 and all(isinstance(r, list) and len(r) == 2 and all(isinstance(v, int) and v >= 0 for v in r) for r in candidate):
            matrix = candidate
    seed = pick(row, "seed", "Seed")
    representation = pick(row, "Representation")
    subtype = pick(row, "Excluded Attack")
    benign = pick(row, "Test Benign Run")
    label = str(representation or subtype or experiment or model or (f"Seed {seed}" if seed is not None else protocol) or f"Record {index + 1}")
    if representation and model:
        label = f"{model} · {representation}"
    return dict(id=index, label=label, model=model, protocol=protocol, representation=representation,
                training=pick(row, "Training"), seed=seed, subtype=subtype, benign_run=benign,
                metrics=metrics, counts=counts, confusion_matrix=matrix, derived=derived,
                raw={k: (None if isinstance(v, float) and not math.isfinite(v) else v) for k, v in row.items()})


def load_evidence(spec):
    path = resolve(spec)
    content = path.read_bytes()
    if path.suffix == ".csv":
        reader = csv.DictReader(io.StringIO(content.decode("utf-8-sig")))
        if not reader.fieldnames or len(set(reader.fieldnames)) != len(reader.fieldnames):
            raise ValueError("Missing or duplicate CSV columns")
        rows = list(reader)
        if any(None in row for row in rows):
            raise ValueError("Invalid CSV row width")
    else:
        document = json.loads(content)
        rows = document if isinstance(document, list) else [document]
    if not rows or len(rows) > 2000 or not all(isinstance(row, dict) for row in rows):
        raise ValueError("Empty, oversized or unsupported evidence")
    result = dict(**spec, status="available", source=path.relative_to(PROJECT_ROOT).as_posix(),
                sha256=hashlib.sha256(content).hexdigest(), rows=[normalized(row, i, spec["id"]) for i, row in enumerate(rows)])
    if spec["id"] == "cicev2025-internal":
        # These protocol facts were supplied with the completed experiment;
        # the metric CSV itself does not save partition counts or the baseline.
        result["metadata"] = dict(train_observations=3536, test_observations=884,
            majority_baseline_accuracy=0.8914,
            provenance="User-supplied experiment specification; not encoded in the metric CSV",
            split="Row-level split; identical relative feature vectors grouped to avoid exact-vector overlap between partitions")
    return result


def evidence(spec):
    try:
        return load_evidence(spec)
    except (OSError, ValueError, TypeError, csv.Error) as exc:
        # Do not expose exception paths or fabricate replacement data.
        return dict(**spec, status="unavailable", rows=[], message="Saved artifact missing, ambiguous, or invalid.")


@router.get("")
def catalog():
    artifacts = []
    for spec in REGISTRY.values():
        item = evidence(spec)
        artifacts.append({k: v for k, v in item.items() if k != "rows"} | {"row_count": len(item["rows"])})
    return {"artifacts": artifacts, "offline_only": True,
            "published_metrics_available": False,
            "notes": ["All registered benchmark metrics are our saved experiments, including published_ml_baselines.csv; no independently sourced published numeric results were supplied.",
                      "Notebook 08 explainability and robustness remain scoped to the frozen original 33-feature checkpoint."]}


@lru_cache(maxsize=4)
def dataset_summary(path_string, mtime_ns, size):
    # Counts only; never expose large raw harmonized tables in the dashboard.
    with open(path_string, encoding="utf-8-sig", newline="") as stream:
        reader = csv.DictReader(stream)
        columns = reader.fieldnames or []
        labels, runs = Counter(), set()
        for row in reader:
            labels[row["label"]] += 1
            if "run_id" in columns:
                runs.add(row["run_id"])
    return dict(rows=sum(labels.values()), labels=dict(labels), columns=columns,
                acquisition_runs=len(runs) if runs else None)


@router.get("/datasets")
def datasets():
    output = []
    for year in (2024, 2025):
        relative = f"cross_dataset/harmonized_{year}.csv"
        try:
            path = resolve({"expected_path": relative})
            stat = path.stat()
            output.append(dict(dataset="CICEVSE2024" if year == 2024 else "CICEV2025", status="available",
                               source=path.relative_to(PROJECT_ROOT).as_posix(),
                               **dataset_summary(str(path), stat.st_mtime_ns, stat.st_size)))
        except (OSError, ValueError, KeyError, csv.Error):
            output.append(dict(dataset=str(year), status="unavailable"))
    return {"datasets": output}


@router.get("/{artifact_id}")
def artifact(artifact_id: str):
    if artifact_id not in REGISTRY:
        raise HTTPException(404, "Unknown research artifact")
    return evidence(REGISTRY[artifact_id])
