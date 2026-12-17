# Phase 1: Transformer-Based Host-Level DoS Detection

The verified 33-feature binary Benign-vs-DoS inference layer is locked.
Phase 2 adds a FastAPI interface; see [API.md](API.md) for endpoints and usage.
Phase 3 adds recorded dataset replay and WebSockets; see [REPLAY.md](REPLAY.md).
There is no frontend or physical EVSE connection.
Reconnaissance and Cryptojacking are not production detection capabilities.

## Verification

From the workspace root in PowerShell, using the existing environment:

```powershell
Push-Location backend
..\.venv\Scripts\python.exe -B -m unittest tests.test_artifact_contract -v
..\.venv\Scripts\python.exe -B -m unittest tests.test_preprocessing -v
..\.venv\Scripts\python.exe -B -m unittest tests.test_inference_verification -v
Pop-Location
```

No installation is required locally. Direct dependencies are pinned to inspected
versions, not a full transitive lockfile. Reproduction uses Python 3.11.9 and CPU
float32 inference on the entire 1,359-window batch. Different runtime, device or
batch execution requires repeating the gate; exact equality is never relaxed.

## Reuse

With `backend` on the Python import path, construct `Detector()` from
`app.inference.detector` once. Call `detector.preprocessor.transform(dataframe)`
for observations, then `detector.predict(preprocessed_windows)` for a batch shaped
`(batch, 10, 33)`. Outputs are DoS probabilities and fixed-threshold classifications,
not calibrated confidence scores. `build_run_safe_windows` is a verification
helper requiring run IDs and final-observation binary targets, not a replay engine.

Paths resolve from the package workspace location, independent of shell cwd.
`ArtifactPaths(root=Path(...))` can specify another trusted workspace. No wildcard
checkpoint search is used. Existing artifacts stay in their authoritative paths.
Checkpoint loading uses `weights_only=True` with scoped NumPy metadata types;
joblib requires a trusted local scaler. Never pass uploaded/untrusted artifacts.

Preprocessing uses configured order, numeric coercion, saved training medians,
float32 conversion, negative clamping, log1p and saved scaler transformation.
No fitting occurs. Missing columns, duplicate columns, invalid shapes and remaining
non-finite values fail explicitly. Run windows preserve source order and never
cross run boundaries. Disjoint occurrences of the same run ID are rejected.

Test-only split reconstruction divides each training-pool run temporally 80/20;
held-out runs are [4, 6, 7, 10, 12]. Saved CSV probabilities are cast to float32,
matching the verified notebook. This gate does not establish universal real-world
accuracy and must not be used to tune the threshold, features or model.
