"""Read saved research artifacts; never train, fit, tune or overwrite sources."""
import argparse
import hashlib
import json
import re
from pathlib import Path
import pandas as pd
from sklearn.metrics import confusion_matrix, precision_recall_curve, roc_curve

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "frontend/src/data/research.json"
R = "notebooks/results/"
S = R + "results/"
M = R + "multiclass_80_20/"


def generate():
    sources = {}

    def register(path):
        sources[path] = hashlib.sha256((ROOT / path).read_bytes()).hexdigest()
        return ROOT / path

    def js(path):
        return json.loads(register(path).read_text(encoding="utf-8"))

    def frame(path, **kwargs):
        return pd.read_csv(register(path), **kwargs)

    def records(path):
        return frame(path).to_dict(orient="records")

    production_path = S + "transformer_33_strict_FINAL_test_results.json"
    production = js(production_path)
    prediction_path = S + "transformer_33_strict_FINAL_predictions.csv"
    predictions = frame(prediction_path)
    cm = confusion_matrix(predictions.y_true, predictions.prediction).tolist()
    assert cm == [[production["tn"], production["fp"]], [production["fn"], production["tp"]]]
    assert len(predictions) == 1359
    fpr, tpr, _ = roc_curve(predictions.y_true, predictions.probability_dos)
    precision, recall, _ = precision_recall_curve(predictions.y_true, predictions.probability_dos)
    config = js("deployment_artifacts/model_config.json")
    js("deployment_artifacts/verification.json")
    register("backend/app/inference/model.py")
    register("backend/app/services/replay.py")
    baselines = []
    for name, filename, field in [
        ("Logistic Regression", "logistic_regression_34_results.json", "test"),
        ("CNN-LSTM", "cnn_lstm_34_results.json", "test_threshold_050"),
        ("LSTM-only", "lstm_only_34_results.json", "test"),
        ("CNN-only", "cnn_only_mean_34_results.json", "test"),
        ("CNN + attention", "cnn_only_attention_34_results.json", "test"),
    ]:
        path = R + filename
        result = js(path)
        metrics = result[field]
        baselines.append(dict(name=name, features=result.get("features", result.get("num_features")),
            parameters=result["parameters"], accuracy=metrics["accuracy"], f1=metrics["f1"],
            auc=metrics["auc"], fpr=metrics["fpr"],
            samples=sum(map(sum, metrics["confusion_matrix"])),
            training_seconds=result.get("training_time_seconds"), latency_ms=None,
            source=path, scope="Observation-level" if name == "Logistic Regression" else "Temporal windows"))
    tcn_path = S + "multiscale_tcn_se_attention_strict_test_results.json"
    tcn = js(tcn_path)
    for name, result, path in [("TCN diagnostic", tcn, tcn_path), ("Transformer (production)", production, production_path)]:
        baselines.append(dict(name=name, features=result["features"], parameters=result["parameters"],
            accuracy=result["accuracy"], f1=result["f1"], auc=result["roc_auc"], fpr=result["fpr"],
            samples=sum(result[key] for key in ("tn", "fp", "fn", "tp")), training_seconds=None,
            latency_ms=result["latency_ms_per_window"], source=path, scope="Temporal windows"))

    # Preserve conflicts, rather than silently overwriting one saved result.
    comparison = records(R + "final_binary_model_comparison.csv")
    multiseed = records(R + "multiseed_summary.csv")
    seeds = sorted(frame(R + "multiseed_results.csv")["Seed"].unique().tolist())
    comparable = records(R + "FINAL_comparable_deployment_complexity.csv")
    records(R + "FINAL_binary_multiseed_summary.csv")
    records(R + "FINAL_CNN_LSTM_architecture_ablation.csv")
    mcnemar = records(R + "FINAL_mcnemar_cnn_lstm_vs_transformer.csv")[0]
    strict_path = R + "transformer_4class_FINAL_test_results.json"
    within_path = M + "FINAL_multiclass_80_20_results.json"
    strict = js(strict_path)
    within = js(within_path)
    strict_classes = records(R + "transformer_4class_per_class_metrics.csv")
    within_classes = records(M + "FINAL_multiclass_80_20_per_class.csv")
    within_matrix = frame(M + "FINAL_multiclass_80_20_confusion_matrix.csv", index_col=0).values.tolist()
    assert sum(map(sum, within_matrix)) == within["test_windows"]
    assert sum(within_matrix[i][i] for i in range(4)) / within["test_windows"] == within["accuracy"]
    protocol = records(M + "FINAL_multiclass_protocol_comparison.csv")
    dataset_path = "data/cleaned/multiclass_4class_raw_clean.csv"
    dataset = frame(dataset_path, usecols=["target", "run_id"])
    counts = dataset.groupby("target").run_id.nunique()
    assert dataset.groupby("run_id").target.nunique().max() == 1
    diversity = [dict(name=name, runs=int(counts[i])) for i, name in enumerate(strict["classes"])]

    notebook_path = "notebooks/notebooks/02_clean_dataset.ipynb"
    notebook = js(notebook_path)
    cell = notebook["cells"][117]
    output = "\n".join("".join(item.get("text", [])) for item in cell.get("outputs", []))
    shift = []
    for heading, name in [("MODEL TRAINING WINDOWS", "Training benign"), ("VALIDATION WINDOWS", "Validation benign"), ("HELD-OUT TEST WINDOWS", "Held-out benign")]:
        section = output.split(heading, 1)[1].split("DoS:", 1)[0]
        shift.append(dict(name=name, probability=float(re.search(r"Mean\s*:\s*([0-9.]+)", section)[1])))
    # This notebook output is a separate diagnostic from the CNN-LSTM JSON.
    assert len(shift) == 3
    return dict(
        production=production, production_source=production_path, config=config, binary_matrix=cm,
        curves=dict(source=prediction_path, roc=[dict(x=float(x), y=float(y)) for x, y in zip(fpr, tpr)],
                    pr=[dict(x=float(x), y=float(y)) for x, y in zip(recall, precision)]),
        baselines=baselines, final_comparison=comparison, multiseed=multiseed, seeds=seeds,
        comparable_training=comparable, mcnemar=mcnemar,
        strict=dict(metrics=strict, per_class=strict_classes, source=strict_path),
        within=dict(metrics=within, per_class=within_classes, matrix=within_matrix, source=within_path),
        protocol=protocol, diversity=diversity,
        dataset=dict(rows=len(dataset), runs=int(dataset.run_id.nunique()), class_pure=True, source=dataset_path),
        shift=dict(points=shift, source=notebook_path, cell_index=117),
        sources=[dict(path=path, sha256=digest) for path, digest in sorted(sources.items())])


def serialized():
    # DataFrames may contain missing optional values. JSON must use null, not NaN.
    raw = json.dumps(generate(), ensure_ascii=False, sort_keys=True)
    clean = json.loads(raw, parse_constant=lambda _: None)
    return json.dumps(clean, ensure_ascii=False, indent=2, sort_keys=True) + "\n"


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    content = serialized()
    if args.check:
        assert OUT.read_text(encoding="utf-8") == content, "Research asset differs from authoritative sources"
        print("Research source/asset verification passed")
    else:
        OUT.parent.mkdir(parents=True, exist_ok=True)
        OUT.write_text(content, encoding="utf-8")
        print("Generated", OUT.relative_to(ROOT))
