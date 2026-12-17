# Phase 6.5 — external inference and demo clarity

## Delivered

Live Detection has three separate input modes: default Dataset Replay,
production External Binary Window, and Experimental Multiclass Window.
The two upload modes support local CSV upload/paste, exact downloadable
templates, explicit validation and real frozen-model inference. Production
cards/alerts remain binary. Command Center links to external input; Research
Findings and System Architecture distinguish production and experimental paths.

Replay adds truthful run transitions, recorded-ground-truth/prediction match,
warm-up counter explanations and an explicit confirmed clean-demo replacement.
Existing replay controls, root provider, socket ownership and XAI are retained.

No training, threshold changes, saved-result edits, new notebooks, package
installation, Docker, deployment or Phase 7 work occurred.

## Verification results

| Check | Result |
| --- | --- |
| Existing backend regressions | 39/39 passed |
| Existing research/XAI tests | 4/4 passed; combined existing run: 43 tests in 139.167 s |
| New backend external/research tests | 8/8 passed in 112.764 s |
| Existing frontend integration tests | 3/3 passed |
| New Phase 6.5 frontend integration tests | 4/4 passed; final sequential run: 7 tests in 52.383 s |
| TypeScript | Passed standalone after final build; also passed in build |
| ESLint | Passed without warnings after correcting effect cleanup |
| Final production build | Passed, all eight dashboard routes |
| Protected production inference files | 4/4 SHA-256 hashes unchanged |
| Broader pre-edit manifest | 284 tracked paths: 271 unchanged, 13 planned modifications, zero missing |
| Saved research asset regeneration | Existing deterministic-source test passed |
| Browser availability | Discovery timed out twice; actual browser interaction/visual acceptance not performed |

The sandbox blocked Next.js and Node test workers with `spawn EPERM`. These
commands passed when rerun with the required worker permissions. Existing
Starlette test-client deprecation and Node module-type warnings remain; no
dependency/configuration changes were made merely to suppress them.

Final source review caught Windows encoding corruption in edited labels. Those
files were restored to correct UTF-8 text, followed by clean lint, build,
standalone TypeScript and a repeat of the seven frontend integration tests.
A concurrent repeat exceeded the new transition test’s 45-second deadline while
two paced replay suites shared the CPU; the existing three suites passed.
The documented command runs test files sequentially (`--test-concurrency=1`)
to avoid this resource contention without changing detector/replay behavior.

An initial new independent-preprocessing test used float64 scaler arithmetic
and failed. Inspection of the installed scikit-learn transform confirmed it
casts mean/scale to input float32. Correcting the independent test to use that
arithmetic passed exactly. The service itself already reproduced original-batch
saved probabilities with zero difference and did not need a preprocessing change.

### Unchanged production numerical gates

- Strict original batch: 1,359/1,359 correct, maximum and mean probability
  difference **0.0**. Benign 1,142; DoS 217.
- Streaming: exact input/logit/order/independent single-window equality.
  Compared with saved original batch: 118 differing probabilities, maximum
  **2.3283064365386963e-10**, mean **1.2678048715020207e-11**, maximum **2 ULPs**.
- These remain results on the defined held-out split, not universal accuracy.

### Multiclass reproduction

Authoritative checkpoint:

`notebooks/results/multiclass_80_20/FINAL_multiclass_80_20_transformer.pt`

Feature/preprocessing artifacts:

```text
notebooks/results/multiclass_80_20/FINAL_multiclass_80_20_features.csv
notebooks/results/multiclass_80_20/FINAL_multiclass_80_20_preprocessing.csv
```

Verification inputs:

```text
notebooks/results/multiclass_80_20/FINAL_multiclass_80_20_predictions.csv
data/cleaned/multiclass_4class_raw_clean.csv
notebooks/notebooks/notebooks/notebooks/07_multiclass_80_20_comparison.ipynb
```

The notebook was inspected only. Saved run/raw-row endpoints identify all 916
real test windows; labels are alignment metadata only. Saved training medians,
shifts and scaler means/scales are reused without fitting. The research pipeline
uses saved shifts, not production's negative clamp.

| Reproduction mode | Windows | Maximum absolute probability difference | Classes |
| --- | --- | --- | --- |
| Original batch size 64 | 916 | 0.0 | 916/916 identical |
| Independent single windows | 916 | 2.384185791015625e-07 | 916/916 identical |

The declared absolute probability tolerance is **1e-6**, relative tolerance 0,
with exact class equality. This accommodates float32 CPU Transformer/softmax
batch rounding; outputs are not rounded or replaced by saved predictions.
Research startup verifies all saved batch windows plus first/last windows per
true class individually before serving. It loads one research model and fails
startup if artifacts or reproduction are invalid. The original production-only
entrypoint remains unchanged.

Context metrics are taken from the existing source-generated research asset:
within-run result JSON (98.47% accuracy, 95.71% macro F1) and strict multiclass
result JSON (8.36%, 26.38%). Neither source was overwritten. The failed strict
research checkpoint is never loaded for external multiclass inference.

## Endpoints

- Reused unchanged: `POST /api/v1/predict` — external production 10×33 input.
- Added: `GET /api/v1/research/multiclass/contract` — ordered 96-feature contract.
- Added: `POST /api/v1/research/multiclass/predict` — external research 10×96 input.
- Retained unchanged: `POST /api/v1/research/explain` — genuine replay occlusion.

Research routes are available through `app.research_main:app`. Responses mark
multiclass experimental, not production-ready, not zero-day and not unseen-class
detection. Routes accept telemetry only; no model paths or uploads.

## Test coverage

New backend tests cover exact binary detector/API equality, 9/11-row rejection,
missing features, metadata/reference-label rejection, numeric imputation,
normalization by named feature order, complete multiclass reproduction, exact
saved preprocessing arithmetic/no fitting, parameter count, four known outputs,
softmax sum, explicit research scope, cross-contract rejection, log-domain/type
errors, sanitized messages and preservation of both models and production scaler.

New frontend tests use actual recorded telemetry and real endpoints: CSV shape,
duplicates/missing/unknown columns, bad values, empty template, byte-size limit,
quoting/BOM, ordering, observations-only payload, binary probabilities, exact
96-feature artifact order, known research probability agreement, cross-mode
rejection, real run 4→6 transition (including unknown new-run ground truth during
warm-up), derived warm-up count, clean-demo deletion/clear/new-idle lifecycle,
and server-rendered input-mode controls/default replay content.

The unchanged integration suite also verifies 67 replay observations / 58
predictions / 58 alerts on Run 6, actual XAI, control lifecycle, automatic/manual
reconnection and peak one socket. The two-run test retains bounded 300-event
histories with 1,218 observations, 58 alerts and boundary source index 2302.
HTTP tests cover all dashboard routes. These do not establish browser hydration,
click handling, chart rendering, native file-picker behavior or browser navigation.

Commands:

```powershell
# backend/
..\.venv\Scripts\python.exe -B -m unittest tests.test_artifact_contract tests.test_preprocessing tests.test_inference_verification tests.test_api tests.test_replay tests.test_research -v
..\.venv\Scripts\python.exe -B -m unittest tests.test_external_inference -v
..\.venv\Scripts\python.exe -B -m app.research.multiclass_verification

# frontend/, with research backend and built frontend running for integration:
node --test --test-concurrency=1 tests/external.test.ts tests/integration.test.ts
npm run lint
npm run build
npm run typecheck
```

## Exact new source/documentation files

```text
backend/app/research/multiclass_model.py
backend/app/research/multiclass_preprocessing.py
backend/app/research/multiclass_inference.py
backend/app/research/multiclass_verification.py
backend/app/research/multiclass_routes.py
backend/tests/test_external_inference.py
backend/RESEARCH.md
frontend/src/lib/external-input.ts
frontend/src/lib/external-inference.ts
frontend/src/lib/clean-demo.ts
frontend/src/lib/replay-validation.ts
frontend/src/components/operational/external-window.tsx
frontend/src/components/operational/replay-validation.tsx
frontend/tests/external.test.ts
frontend/PHASE6_5_VERIFICATION.md
```

Additional ignored local verification file:
`frontend/verification/phase6_5-baseline.json` (pre-edit SHA-256 manifest).
Next.js/TypeScript generated their normal ignored build outputs.

## Exact modified files

```text
backend/app/research_main.py
backend/API.md
frontend/src/hooks/use-monitor.tsx
frontend/src/components/operational/live-detection.tsx
frontend/src/components/operational/page-status.tsx
frontend/src/components/replay-controls.tsx
frontend/src/components/replay-progress.tsx
frontend/src/components/command-center.tsx
frontend/src/components/top-bar.tsx
frontend/src/components/research/research-findings.tsx
frontend/src/components/research/system-architecture.tsx
frontend/src/app/globals.css
frontend/README.md
```

## Protected inference SHA-256 — identical before/after

All paths below are under `backend/app/inference/`.

```text
model.py
DC37D13B81CA6E2A337486414A5477E1FFB2D41E9CAD2DF173ADE8D16E3DAABD
preprocessing.py
C00F6DD987AA66A48B1AF2F07693CC64BC6959EF7EF1CF33E1E6544103A0B91A
artifacts.py
2B64CF9DFE406C41ACE00E8AC1FA0137A90C543CA52F346C175CA0E30852711C
detector.py
198C5AF36FF6AEF328ABD628A9EB1E1A5505137A5329E2C95576FBCAFC6F0AA6
```

The broader manifest includes existing backend files, data, deployment artifacts,
notebooks, checkpoints/results, research files and frontend sources/tests/scripts
plus README/package manifests. Only the 13 listed changes differ. Existing
checkpoints, preprocessing artifacts, notebooks, datasets, saved results and
package manifests/lockfile are unchanged; none are missing.

## UX details and limitations

- Clean Demo confirms replacement when a session exists, then deletes it,
  clears histories/gaps and creates an idle all-run session at 5 obs/sec. User
  presses Start after connection. No implicit replay start.
- First received new-run buffer is shown honestly (normally 1/10); new-run
  ground truth is unavailable until received with prediction metadata. The
  transition ages out with the existing bounded telemetry history. No backfill.
- External ground truth is UNKNOWN; optional binary reference labels remain
  separate and never enter requests. An external window is not a live connection.
- UI numeric validation is stricter than direct API saved-median recovery.
  Exactly ten numeric rows, exact named columns, no unknown metadata. CSV size
  limit is 1 MiB; no upload persistence or execution. Collector semantics and
  observation continuity still need independent validation.
- Switching external modes discards that mode's local input/results. Replay
  remains independent and must be paused with its own controls when desired.
- Genuine replay XAI is retained. Optional external binary and multiclass XAI
  are deferred; no fabricated explanation is displayed.
- Browser discovery timed out twice. Browser visual/interaction acceptance
  remains outstanding and is not inferred from transport/HTML tests.
- **Phase 7 has NOT started.** No final responsive acceptance, Docker or deployment.
