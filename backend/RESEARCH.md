# Optional research API — Phases 6 and 6.5

From `backend/`:

```powershell
..\.venv\Scripts\python.exe -B -m uvicorn app.research_main:app --host 127.0.0.1 --port 8000 --ws websockets-sansio
```

One worker, existing CORS configuration and in-memory replay semantics apply.
The original `app.main:app` production-only entrypoint remains unchanged.

## Routes

| Route | Contract |
| --- | --- |
| POST `/api/v1/predict` | Existing production binary route; exactly ten observations with all 33 named features, no metadata |
| POST `/api/v1/research/explain` | Existing genuine training-median occlusion for the current paused/completed replay window; session ID, generation and ten source indices required |
| GET `/api/v1/research/multiclass/contract` | New: exact ordered 96-feature list, window size 10, experimental flag; no filesystem paths |
| POST `/api/v1/research/multiclass/predict` | New: `{"observations": [ten objects with exactly 96 named features]}`; separate frozen within-run research model |

Multiclass response: `experimental: true`, `production_ready: false`,
`zero_day_detection: false`, `unseen_class_detection: false`, protocol
`within_run_chronological_60_20_20`, parameters 73412, num_features 96,
window_size 10, prediction, prediction_code and probabilities keyed by
Benign, DoS, Reconnaissance and Cryptojacking (codes 0–3 respectively).
Probabilities are actual softmax output, not calibrated confidence.

**Experimental / within-run benchmark / not production-ready.** Strong
within-run scores do not establish unseen-acquisition-run generalization.
A novel attack class can only be forced into one of the four known outputs.
The failed strict multiclass checkpoint is never loaded by this service.

## Authoritative artifacts

All paths below are relative to the project root; no caller can supply a path.

```text
notebooks/results/multiclass_80_20/FINAL_multiclass_80_20_transformer.pt
notebooks/results/multiclass_80_20/FINAL_multiclass_80_20_features.csv
notebooks/results/multiclass_80_20/FINAL_multiclass_80_20_preprocessing.csv
notebooks/results/multiclass_80_20/FINAL_multiclass_80_20_predictions.csv
data/cleaned/multiclass_4class_raw_clean.csv
```

Architecture/preprocessing references are code cells 9 and 7 (zero-based) of
`notebooks/notebooks/notebooks/notebooks/07_multiclass_80_20_comparison.ipynb`.
The notebook is read, never executed or modified.

Research preprocessing: exact named feature order → numeric coercion → saved
training medians → float32 → saved training feature shifts → log1p → saved
StandardScaler means/scales → float32. The scaler is reconstructed from saved
statistics without fitting. The installed scikit-learn casts its stored means
and scales to input dtype during transform. This behavior is independently
checked. There is **no production-style negative clamp** in this research path;
values <= -1 after the saved shift are rejected, never repaired using new input
statistics. Missing feature keys and extra metadata are errors. Present null or
non-numeric strings follow saved-median imputation. Arrays, booleans and
unrecoverable non-finite values are rejected. Caller controls chronological
continuity; the service cannot establish an external window's physical origin.

Architecture: 96→64 projection, sinusoidal positional encoding (max_len 100),
two TransformerEncoder layers, four heads, feedforward 128, GELU, dropout .3,
batch_first, temporal mean pooling, dropout .3, 64→4 classifier. Exactly 73,412
parameters. The explicit trusted checkpoint is loaded with `weights_only=True`
and strict state-dict checks once per optional research application startup.
Inference calls are serialized within the separate research detector.

## Reproduction gate

Saved prediction run IDs and raw-row endpoints identify actual ten-row windows.
Verification reads only the required raw telemetry and metadata columns; labels
and identifiers are used for alignment, never passed into preprocessing/model.
No training or validation statistic is recalculated from these observations.

Before serving requests, startup verifies all 916 saved windows at the original
batch size 64, plus first/last windows of each true class individually. Missing
or inconsistent artifacts or failed reproduction abort the optional research
entrypoint. Production-only startup remains available independently.

The full standalone/test gate checks all 916 windows individually as well:

```powershell
..\.venv\Scripts\python.exe -B -m app.research.multiclass_verification
..\.venv\Scripts\python.exe -B -m unittest tests.test_external_inference -v
```

Verified: original-batch maximum absolute probability difference **0.0**;
single-window maximum **2.384185791015625e-07**; all 916 classes identical in
both modes. Declared probability tolerance is absolute **1e-6**, relative 0;
class equality is exact. This accounts for float32 Transformer/softmax batching
rounding without rounding outputs or substituting saved predictions. Saved
probabilities are read only by the gate, not used to answer prediction requests.

## Input handling / scope

Frontend CSV parsing enforces a 1 MiB limit and exactly ten finite numeric rows.
It explicitly rejects unknown/metadata columns and blank/invalid cells; this is
stricter than direct API median recovery. APIs receive structured telemetry, not
file uploads. No upload persistence, arbitrary model deserialization or user
filesystem paths. Validation/unexpected errors use sanitized messages.

Existing replay occlusion remains unchanged. Optional external binary and
multiclass explanations are deferred; no fabricated attribution is provided.
Production preprocessing/model/scaler/checkpoint/threshold and all saved research
artifacts remain unchanged. No Phase 7, training, Docker or deployment work.


## Phase 7 readiness and failure isolation

`GET /api/v1/research/health` returns 200 only when the production detector needed
for occlusion and the verified multiclass detector are initialized. Fields:
status, service, occlusion_ready, multiclass_ready, multiclass_experimental (true),
production_detector (binary_benign_vs_dos). Otherwise it returns 503. The check
does not run inference, reload a model or expose artifact paths.

An uninitialized research contract/prediction service returns sanitized 503.
Malformed multiclass payloads refer to ten observations and 96 research features;
malformed explanation requests refer to session/generation/ten source indices.
Production request validation retains its 33-feature contract. Research failures
do not carry a misleading dataset_replay mode.

Tests cover repeated session/subscriber cleanup and health responsiveness while
research work is held in its background worker. Resource bounds and production
inference code remain unchanged. Full release checks and startup walkthrough:
[demo guide](../frontend/DEMO_GUIDE.md).
