"""Read-only reproduction using saved window endpoints. No training statistics computed."""
import json
import numpy as np
import pandas as pd
from app.research.multiclass_preprocessing import ROOT, ARTIFACT_DIR, PREFIX

# Float32 Transformer/softmax CPU batching can differ by a few rounding steps.
# Absolute probability tolerance is 1e-6; every predicted class must match exactly.
ATOL = 1e-6


def saved_windows(detector):
    saved = pd.read_csv(ARTIFACT_DIR / (PREFIX + "predictions.csv"))
    features = list(detector.preprocessor.features)
    raw = pd.read_csv(ROOT / "data/cleaned/multiclass_4class_raw_clean.csv",
                      usecols=features + ["run_id", "raw_row_id", "target"])
    if raw.duplicated(["run_id", "raw_row_id"]).any():
        raise ValueError("Ambiguous saved window identifiers")
    frames = []
    for row in saved.itertuples():
        run = raw[raw.run_id == row.run_id].sort_values("raw_row_id", kind="stable")
        starts = np.flatnonzero(run.raw_row_id.to_numpy() == row.start_raw_row_id)
        if len(starts) != 1:
            raise ValueError("Saved test window start missing")
        start = int(starts[0])
        frame = run.iloc[start:start + 10]
        if len(frame) != 10 or frame.raw_row_id.iloc[-1] != row.end_raw_row_id or frame.target.iloc[-1] != row.true_class:
            raise ValueError("Saved test window identity mismatch")
        frames.append(frame.loc[:, features])
    return saved, frames


def verify(detector, all_single=False):
    saved, frames = saved_windows(detector)
    windows = np.stack([detector.preprocessor.transform(frame) for frame in frames])
    expected = saved[["prob_benign", "prob_dos", "prob_recon", "prob_cryptojacking"]].to_numpy(dtype=np.float32)
    batched = np.concatenate([detector.probabilities(windows[i:i + 64]) for i in range(0, len(windows), 64)])
    indices = np.arange(len(saved)) if all_single else np.unique(np.concatenate([
        np.flatnonzero(saved.true_class.to_numpy() == c)[[0, -1]] for c in range(4)]))
    single = np.concatenate([detector.probabilities(windows[i:i + 1]) for i in indices])
    for actual, reference, labels in [(batched, expected, saved.predicted_class.to_numpy()),
                                     (single, expected[indices], saved.predicted_class.to_numpy()[indices])]:
        if not np.array_equal(actual.argmax(axis=1), labels) or not np.allclose(actual, reference, rtol=0, atol=ATOL):
            raise ValueError("Authoritative multiclass reproduction failed; research inference must stay disabled")
    return dict(windows=len(saved), batch_size=64, batch_max_abs=float(np.max(np.abs(batched - expected))),
                single_windows=len(indices), single_max_abs=float(np.max(np.abs(single - expected[indices]))),
                tolerance=ATOL, classes_exact=True)


if __name__ == "__main__":
    from app.research.multiclass_inference import MulticlassDetector
    print(json.dumps(verify(MulticlassDetector(), all_single=True), indent=2))
