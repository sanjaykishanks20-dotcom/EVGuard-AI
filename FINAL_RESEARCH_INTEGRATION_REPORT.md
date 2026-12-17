# EVGuard AI — Final Research Dashboard Integration

## Incremental update — CICEV2025 internal evaluation (12 December 2026)

This section supersedes the earlier integration counts and verification summary
below. The existing dashboard was extended, not rebuilt. All previous 31 artifact
IDs remain accessible; the catalog now contains 32 available artifacts.

### Implementation

- Added `cicev2025-internal` to the existing cross-dataset evidence registry:
  `GET /api/v1/research/evidence/cicev2025-internal` reads
  `notebooks/results/cross_dataset/cicev2025_internal_results.csv` without mutation.
- The existing Cross-Dataset selector now offers internal evaluation alongside
  transfer, combined training and the earlier Feature Transformer experiments.
  All six rows reuse the existing filters, charts, full metric table and details.
- Added a CSV-backed internal-evaluation summary to both the selected experiment
  and Research Findings. Accuracy/balanced-accuracy winners and the Feature
  Transformer raw/relative trade-off are computed from the loaded rows.
- Cross-dataset chart/table labels now include both model and representation,
  avoiding ambiguous repeated labels such as three identical “Relative features”.
- Split sizes (3,536 training / 884 testing), grouping of identical relative
  vectors and the 89.14% majority-class baseline are centrally declared protocol
  metadata with explicit provenance: the user-supplied experiment specification,
  not columns in the metric CSV. These facts are not presented as recovered split
  counts or independently reproduced overlap checks.

All 36 rounded acceptance values (six metrics × six configurations) were checked
against the live API and matched the supplied verification table. Exact values
continue to come from CSV. The relative Feature Transformer achieves 90.16%
accuracy and 83.96% balanced accuracy, the highest balanced accuracy among the six
configurations; relative Random Forest has the highest accuracy, 92.19%.

For the Feature Transformer, relative features reduce FNR from 21.57% to 8.12%
while raising FPR from 13.54% to 23.96%. This claim is deliberately model-specific:
Logistic Regression's FNR rises and Random Forest's FNR is unchanged. Internal
row-level evaluation is not strict acquisition-run-held-out validation, nor
evidence of successful cross-dataset transfer. Direct transfer remains unsuccessful;
combined training improves selected held-out configurations without a universal
solution. CICEV2023 was investigated for compatibility, not used for training.

### Incremental file inventory

Modified: `backend/app/research/evidence.py`, `backend/tests/test_evidence.py`,
`frontend/src/lib/research-evidence.ts`,
`frontend/src/components/research/evidence-explorer.tsx`,
`frontend/tests/research-evidence.test.ts`, `.gitignore`, and this report.

Added: professional root `README.md`, `scripts/audit_release.py`,
`scripts/diagnose_numerics.py`, and verification records under `verification/`:
`cicev2025-internal-before.json`, `cicev2025-internal-after.json`,
`release-audit.json`, `internal-environment.json`, `internal-api-audit.json`,
`internal-ignore-checks.json`, `internal-route-smoke.json`, and
`internal-numerical-diagnostic.json`. Backend/frontend logs use
`cicev2025-internal-tests*.log`. No dependencies, protected inference code,
notebooks, datasets, model weights or preprocessing artifacts were modified.

### Latest verification

- TypeScript, lint and production build passed; all 10 static pages generated.
- Frontend: all 14 tests passed on the separated rerun, using operational APIs on
  **8000**, offline evidence on **8001**, and the production frontend on **3000**.
  Real predictions, replay transitions, occlusion, existing IG/robustness,
  external input contracts and all research evidence clients were exercised.
- The first frontend run had 13 passes and one recorded-replay timeout during
  concurrent model-heavy work. No timeout or assertion was changed; the full
  original suite passed on rerun. Both logs are retained.
- The initial backend run executed 66 tests: 63 passed, two strict numerical gates
  failed, and one existing WebSocket test raised `CancelledError` during cleanup.
  The separated full rerun executed all 66 tests in 152.793 seconds: **64 passed,
  two strict numerical gates failed, zero errors**. The WebSocket cleanup error
  did not recur. All six evidence tests, including the new internal-evaluation
  check, passed. Existing assertions and timeouts were unchanged.
- All previous 31 artifacts and the new artifact were fetched successfully from
  the live API. Both backend health/readiness endpoints returned 200/ready.
  Eight HTML routes and their navigation links, plus five existing final-phase
  data/image endpoints, returned 200. HTML availability does not prove rendering.
- SHA-256 comparison against a new baseline taken before this update verified
  **288 protected files unchanged**, including the newly supplied CSV. No protected
  paths were added, removed or modified during this update.
- Browser smoke testing was retried; the browser access host remains unavailable.
  No browser interaction, visual layout, responsive viewport or tooltip behavior
  is claimed verified. Existing responsive CSS and API/client logic were inspected;
  interactive browser and narrow-viewport review remain pending.

### Numerical-equality investigation

The read-only diagnostic reproduces the existing float32 differences and compares
batch/single execution with a separate float64 in-memory model copy. It does not
replace or change the production model, preprocessing, weights or runtime settings.

| Diagnostic | Observed result |
| --- | ---: |
| Held-out windows | 1,359 |
| Batch versus saved probability maximum difference | 3.725290298461914e-09 |
| Differing saved probabilities / maximum float32 ULP distance | 492 / 17 |
| Batch versus single-window logit maximum difference | 9.5367431640625e-07 |
| Float32 batch versus diagnostic float64 logit maximum difference | 1.1890692048766027e-06 |
| Float32 single versus diagnostic float64 logit maximum difference | 1.2658598009807065e-06 |
| Smallest probability distance from threshold 0.5 | 0.49535053968429565 |
| Saved labels, single-window labels and ground-truth classifications | All exact |
| Production weights before/after diagnostic | Unchanged |

The evidence supports floating-point execution/batching differences, not an
observed inference/classification defect. It does not recover the exact historical
runtime or prove bitwise reproducibility. All strict assertions and tolerances
remain unchanged; the two numerical test failures are still disclosed.

### GitHub readiness audit

- Added a root README covering architecture, features, installation, required
  artifacts, startup, methodology, internal results, reproducibility and limits.
- The local heuristic scan inspected 195 source/configuration/JSON/notebook files,
  including notebook outputs and metadata. No credential candidates matched the
  checked patterns. This is not proof of absence; no outputs were stripped.
- `.gitignore` now excludes unnecessary checkpoints and harmonized datasets, while
  retaining only the two required runtime checkpoints for explicit redistribution
  review. All files remain on disk. Anchored dataset exclusions avoid accidentally
  hiding the required `frontend/src/data/research.json`. Seventeen ignore checks
  passed using the installed ignore parser; Git itself was not available.
- Five audited source/data files exceed 10 MiB; the largest is 22,524,971 bytes.
  All five are beneath ignored dataset directories. No audited source/data file
  reaches 100 MiB. Environments/dependencies/caches were excluded from this scan.
- Seventeen checkpoint files exist; fifteen are unnecessary or duplicate runtime
  copies and are now ignored. The two retained runtime checkpoints are approximately
  314 KB and 331 KB. Retention does not establish redistribution permission.
- No license files were found in the audited project. Dataset and model
  redistribution rights therefore remain unverified; confirm original terms,
  ownership and citations, and choose a code license before publication.
- Notebook 11 still contains only one saved cell and no saved outputs. Restore the
  full experiment code and split manifest to independently reproduce vector grouping
  and all cross-dataset experiments. The notebook was not modified.
- No Git repository initialization, commit, upload or push occurred.

The exact existing-workspace startup commands later in this report remain valid.
The README additionally provides portable root-local virtual-environment setup.
Temporary verification servers were stopped after the checks; no application
process was intentionally left running.

---

## Earlier integration record (before the incremental update)

Implementation and verification completed on 12 December 2026, Asia/Calcutta.
No retraining, notebook execution, model deployment, Git initialization, publishing,
or push was performed. Browser visual verification remains blocked as described below.

## Changes implemented

Model Analytics now opens with a **Final Research Evaluation** explorer containing
eight modules: model benchmarks, rigorous generalization, evaluation protocols,
paper benchmarking, unseen subtypes, cross-dataset evaluation, representation
improvement, and Notebook 09 supporting evidence. Existing model analytics and
operational pages remain available.

The explorer provides artifact selection, protocol/model/representation/training
and benign-run filters as applicable, eight-row pagination, percentage metric
tables, interactive balanced-accuracy versus ROC-AUC charts, row details, source
paths, SHA-256 hashes, loading/error/retry states, and per-artifact availability.
It displays complete confusion matrices only when saved counts support them.
Partial FP/FN counts remain visible in row details without invented TN/TP counts.

Research Findings now includes concise final findings and limitations. Existing
Integrated Gradients, global/local heatmaps, Gaussian and FGSM modules remain;
their text explicitly limits them to the original frozen 33-feature checkpoint.
Experimental alternatives are never automatically deployed.

## Scientific interpretation

- The eight-model benchmark supports Original, Fold 1 and Fold 2. Its Transformer
  is explicitly identified as fresh 33-feature selection, not the production
  frozen feature contract. Notebook 10 source establishes that provenance.
- Five seeds reproduce the original split result. The UI distinguishes this
  training stability from independent-environment validation.
- A reversal CSV retains `Original` in a lowercase protocol field on a reversed
  fresh-feature row. The API uses that artifact's explicit Experiment direction
  label, preserving the raw source row in details.
- Balanced accuracy is derived only when absent and both saved FPR/FNR exist:
  `(2 - FPR - FNR) / 2`. This derivation is labeled. Other missing metrics remain
  missing and are never converted to zero.
- Within-run protocols use non-overlapping windows, strict protocols overlapping
  windows. Their sample sizes and dependence are not interchangeable.
- `published_ml_baselines.csv` contains **our experiments** with literature-derived
  model choices. No published-paper numeric results are supplied. The UI does not
  relabel these as quoted publication performance. DA-TCN is an adapted centralized
  reimplementation, not reproduction of a full federated framework.
- All 14 subtype experiments (seven subtypes, two benign directions) are available,
  with attack recall, balanced accuracy and FPR. No unrestricted zero-day claim.
- Six temporal representations and both directions are available. The saved
  six-row summary displays original/reversed, mean and worst-direction balanced
  accuracy. Relative 6's reversed improvement is paired with its original failure.
- Cross-dataset results distinguish LR, RF and the row-level Feature Transformer.
  CICEV2025 lacks verified temporal/run identifiers; it is not a temporal model
  evaluation. Broader attack labels differ from the CICEVSE2024 Benign/DoS scope.
  CICEV2023 remains excluded because measurement semantics are unresolved.
- Harmonized subset metadata is counted from saved CSVs: CICEVSE2024 has 3,167 rows
  (2,302 Benign, 865 Attack), 16 run identifiers; CICEV2025 has 4,420 rows (480
  Benign, 3,940 Attack), with no run identifiers. These are subset counts, not
  claims about the full published datasets.

## Artifacts integrated

All 31 registered artifacts were located and parsed successfully. Their resolved
paths, hashes, row counts and availability are recorded in
`verification/final-research-catalog.json`.

From `notebooks/results/rigorous_evaluation/`:

- `original_fixed33_multiseed_metrics.csv`
- `grouped_fixed33_results.csv`
- `fresh33_grouped_results.csv`
- `grouped_all_models_comparison.csv`
- `controlled_benign_reversal.csv`
- `feature_temporal_ablation.csv`
- `binary_evaluation_protocol_comparison.csv`
- `unseen_subtype_results.csv`
- `improved_temporal_transformer.csv`
- `window_relative_transformer.csv`
- `FINAL_temporal_experiments.csv`
- `FINAL_temporal_summary.csv`

From `notebooks/results/paper_benchmark/`:

- `published_ml_baselines.csv`
- `complete_model_comparison.csv`
- `datcn_strict_results.csv`
- `final_paper_model_comparison.csv`

From `notebooks/results/cross_dataset/`:

- `cross_dataset_transfer_results.csv`
- `combined_dataset_training_results.csv`
- `cross_dataset_transformer_results.csv`
- `harmonized_2024.csv`, `harmonized_2025.csv` (metadata only; no large raw UI table)

Notebook 09 source references were inspected. Twelve additional historical
artifacts are exposed under Notebook 09 Evidence: binary comparison, architecture
ablation, multiseed summary, McNemar, complexity, strict Transformer JSON, TCN JSON,
multiclass comparison, multiclass XGBoost, multiclass protocols, run shift and
robust features. Notebook 08's existing final-phase routes and images are preserved
and regression-tested. Legacy generated `frontend/src/data/research.json` is
unchanged; new modules load saved CSV/JSON evidence through the research API.

## API endpoints

All new routes are read-only and registered only in `app.research_main`:

- `GET /api/v1/research/evidence` — source registry and availability
- `GET /api/v1/research/evidence/datasets` — harmonized subset metadata
- `GET /api/v1/research/evidence/{artifact_id}` — normalized metrics and original rows

IDs include `benchmarks`, `seeds`, `grouped-fixed`, `grouped-fresh`, `grouped-models`,
`reversal`, `ablation`, `protocols`, `paper-ml`, `paper-complete`, `datcn`, `subtypes`,
`transfer`, `combined`, `feature-transformer`, `temporal-final`, `temporal-summary`,
`temporal-improved`, `temporal-window`, and twelve `nb09-*` IDs listed by the catalog.

Missing/ambiguous/invalid saved evidence returns a structured `unavailable` state,
allowing other artifacts to remain usable. Unknown IDs return 404; writes return
405. No arbitrary user filesystem paths are accepted. Preferred source paths are
used first; a relocated filename is used only if exactly one match exists beneath
the research results root.

Existing final-phase `/robustness`, `/xai/local`, `/xai/global` and allowlisted image
routes are unchanged. The production-only application does not acquire these new
research routes.

## Files added or modified

Added implementation and tests:

- `backend/app/research/evidence.py`
- `backend/tests/test_evidence.py`
- `frontend/src/lib/research-evidence.ts`
- `frontend/src/components/research/evidence-explorer.tsx`
- `frontend/tests/research-evidence.test.ts`
- `scripts/research_integrity.py`
- `.gitignore`
- `FINAL_RESEARCH_INTEGRATION_REPORT.md`

Modified:

- `backend/app/research_main.py` — registers the new evidence router
- `frontend/src/components/research/model-analytics.tsx` — mounts the explorer
- `frontend/src/components/research/research-findings.tsx` — mounts final findings
- `frontend/src/components/research/final-phase.tsx` — clarifies original-model scope
- `frontend/src/app/globals.css` — compact research navigation, tables and details

Generated verification evidence:

- `verification/final-research-before.json`, `final-research-after.json`
- `verification/final-research-catalog.json`
- `verification/final-research-numerics.json`
- `verification/final-research-health.json`
- `backend/final-research-tests.log`, `frontend/final-research-tests.log`

Build caches may have been refreshed. No application dependencies were installed
or changed during this integration. No Git diff can be claimed: this directory
has no `.git`, and Git is unavailable on the current shell PATH.

## Tests and build verification

| Check | Actual result |
| --- | --- |
| All backend tests: `python -m unittest discover -s tests -v` | 65 tests; 63 passed, 2 failed |
| New evidence backend tests | All 5 passed |
| Existing final-phase backend tests | All 3 passed |
| All frontend tests: `npm test` | All 14 passed |
| `npm run typecheck` | Passed |
| `npm run lint` | Passed after fixing an unused import and using Next Link |
| `npm run build` | Passed; all 10 static pages generated |
| Production 8000 health | HTTP 200 |
| Research 8001 health and readiness | HTTP 200 |
| Evidence catalog/datasets, existing global IG/robustness | HTTP 200 |
| Production-built Model Analytics / Research Findings HTML | HTTP 200 |
| Protected-file integrity | All 287 unchanged; none added or missing |

Frontend tests ran against the existing research composition on 8001, including
its production prediction/replay and occlusion endpoints. The built frontend was
served at localhost:3000 with its normal operational default of port 8000.
Production-only health on port 8000 was checked separately. Tests cover real
prediction, replay lifecycle and boundaries, occlusion, existing IG/robustness,
all new evidence protocols, missing evidence, malformed responses, source fidelity,
summary consistency and research/production route isolation.

The two existing failures were investigated without weakening their assertions:

1. `test_exact_saved_predictions`: 492 of 1,359 float32 probabilities differ from
   saved values; maximum absolute difference is 3.725290298461914e-09. All 1,359
   classifications match (1,142 Benign and 217 DoS).
2. `test_held_out_streaming_gate`: 513 of 1,359 single-window logits differ from
   full-batch logits; maximum absolute difference is 9.536743e-07. This exact-equality
   assertion fails before later assertions in that test, so those are not claimed
   passed.

A standalone diagnostic reproduced the saved-probability difference at both one
and six CPU threads. Single-window versus batch probabilities also differed, with
all classes identical. Environment: Windows, torch 2.14.0+cpu, NumPy 2.4.6,
scikit-learn 1.9.0. This supports a runtime numerical reproducibility limitation,
but does not establish its exact historical cause or justify changing the gates.
No production runtime settings, model code or saved predictions were altered.

## Browser verification and remaining limits

Browser smoke testing was attempted. The browser access host was unavailable.
Windows app inventory found Chrome, but selecting it timed out waiting for app
approval. No page interaction or visual verification was completed; this report
does not claim otherwise. HTML checks are not a substitute for visual review.
Manual checks of selector interactions, chart labels and narrow-screen layout
remain advisable before academic submission.

No requested result CSV is missing. Published-paper numeric results are unavailable.
Complete confusion counts are absent in many new metric rows, so no matrices are
invented. The saved Notebook 11 currently has only one cell and does not preserve
the complete code that produced all its result CSVs; recover its full experimental
source for reproducibility before submission. The full experiment outputs remain
unchanged and are not rerun here.

The strict numerical gates remain unresolved. Independent physical deployment
validation remains pending. No experiment establishes universal or bidirectional
generalization, unrestricted zero-day detection, or detection of adversarial
examples themselves.

## Exact application startup commands

These commands use the existing **outer** virtual environment verified in this
workspace. Open separate PowerShell terminals. Do not run a second server on a
port already in use.

Terminal 1 — operational replay/prediction **and existing occlusion**, port 8000:

```powershell
Set-Location 'C:\Users\HP\Downloads\EVGuard_Team_Copy\EVGuard_Team_Copy\backend'
& '..\..\.venv\Scripts\python.exe' -m uvicorn app.research_main:app --host 127.0.0.1 --port 8000
```

This is the existing documented research composition wrapping the unchanged
production app. It is needed on the operational port for session-bound occlusion
and the existing external multiclass mode. It does not replace the production
detector. A production-only server can instead use `app.main:app` on port 8000,
but that deliberately omits occlusion/multiclass routes; a separate 8001 process
cannot explain an in-memory replay session owned by 8000. No session bridging or
production architecture change was introduced.

Terminal 2 — saved/offline research API, port 8001:

```powershell
Set-Location 'C:\Users\HP\Downloads\EVGuard_Team_Copy\EVGuard_Team_Copy\backend'
& '..\..\.venv\Scripts\python.exe' -m uvicorn app.research_main:app --host 127.0.0.1 --port 8001
```

Terminal 3 — frontend, port 3000:

```powershell
Set-Location 'C:\Users\HP\Downloads\EVGuard_Team_Copy\EVGuard_Team_Copy\frontend'
$env:NEXT_PUBLIC_API_BASE_URL='http://127.0.0.1:8000'
$env:NEXT_PUBLIC_RESEARCH_API_BASE_URL='http://127.0.0.1:8001'
npm.cmd run build
npm.cmd run start
```

Open `http://localhost:3000`; that exact origin is allowed by the backend's
existing CORS configuration. For development, use `npm.cmd run dev` instead of
build/start. Public environment variables must be set before building. Use one
backend worker because operational replay sessions are in memory.

Tests, with 8001 and the built frontend running:

```powershell
Set-Location 'C:\Users\HP\Downloads\EVGuard_Team_Copy\EVGuard_Team_Copy\backend'
& '..\..\.venv\Scripts\python.exe' -m unittest discover -s tests -v
Set-Location '..\frontend'
$env:NEXT_PUBLIC_API_BASE_URL='http://127.0.0.1:8001'
npm.cmd test
npm.cmd run typecheck
npm.cmd run lint
```

Do not rebuild the operational frontend with the test-only 8001 base URL unless
intentionally switching the entire replay backend. The tests set it only for the
Node test process.

## GitHub preparation remaining

A root `.gitignore` now excludes local environments, caches, credentials/config,
logs, archives and datasets pending redistribution review. Saved result CSV/JSON
and completed notebooks remain eligible for inclusion. No files were deleted.

Before a future upload:

1. Install/locate Git and initialize the intended inner project root; review the
   staged file list. Nothing has been initialized, committed or pushed here.
2. Review dataset licenses and add dataset acquisition instructions; the default
   ignore intentionally excludes `data/` and `notebooks/data/`.
3. Review notebook outputs and machine-local paths, supply citations for literature
   inspirations, and recover the full cross-dataset experimental notebook source.
4. Decide checkpoint/artifact distribution and record trusted checksums. No files
   at least 100 MiB were found under data/models/notebooks/results during this audit.
5. Record a portable dependency lock/environment and the runtime/hardware needed
   to investigate the exact-equality gates. Existing backend pins are not a full
   transitive lock.
6. Complete browser smoke testing and resolve or explicitly disclose the two
   strict numerical gate failures before declaring a fully verified release.

No GitHub upload, publication, remote creation or push was performed.
