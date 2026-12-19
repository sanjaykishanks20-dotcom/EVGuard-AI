# EVGuard AI

**Host-level cyberattack detection research with a frozen operational demonstration.**

EVGuard AI pairs a Temporal Transformer with a dashboard for recorded EV charging
host telemetry, model explanations, robustness stress tests, and generalization
research. The operational model classifies **Benign versus DoS** from ten ordered
observations containing 33 host/kernel/HPC features. It is not connected to a
physical charging station and does not claim production deployment validation.

## Features

- Recorded dataset replay, live prediction display, alerts, telemetry exploration,
  pause/resume, run-boundary handling and external-window input validation.
- Training-median occlusion tied to the current paused replay window.
- Saved local/global Integrated Gradients and temporal heatmaps for the original
  checkpoint; Gaussian perturbation and white-box FGSM robustness results.
- A source-backed research explorer with 32 registered CSV/JSON artifacts,
  protocol selectors, metric tables, charts, provenance and missing-data states.
- Grouped model benchmarking, five-seed stability, run reversal, ablations,
  unseen DoS subtype tests and six temporal feature representations.
- Cross-dataset transfer, combined training, and CICEV2025 internal evaluation.
- Separately labeled experimental multiclass inference. It does not replace the
  binary operational model or establish unseen-class detection.

## Architecture

| Component | Technology / responsibility | Local address |
| --- | --- | --- |
| Frontend | Next.js, React, TypeScript, Recharts | `http://localhost:3000` |
| Operational backend | FastAPI, in-memory replay, WebSocket events, frozen PyTorch inference | `http://127.0.0.1:8000` |
| Research backend | Read-only evidence API, research readiness and optional research inference | `http://127.0.0.1:8001` |

The full demonstration uses the existing `app.research_main` composition on port
8000 so replay and operational occlusion share the same session. Port 8001 serves
the independent offline research client. Both compositions retain the same frozen
production detector. `app.main` is the production-only alternative; it deliberately
omits occlusion/multiclass routes. In-memory sessions are not shared between ports.

The immutable inference contract is: 33 ordered features, window size 10, threshold
0.5, training-median imputation, negative-value clamping, log1p, saved StandardScaler,
and the saved Temporal Transformer checkpoint. Model weights are never updated by
the dashboard. Research artifacts are read, not recomputed or used as predictions.

## Repository structure

```text
backend/app/inference/       Frozen operational inference implementation
backend/app/services/        Replay and prediction services
backend/app/research/        Research APIs and optional inference
backend/tests/               Contract, API, replay, XAI and evidence tests
frontend/src/                Dashboard, clients and runtime response validation
frontend/tests/              Real-API integration and client tests
deployment_artifacts/       Saved production configuration and preprocessing
notebooks/                   Notebooks 01–11 and saved research evidence
notebooks/EVGuard_Reviewer_Notebook/  Notebook 12 and supporting files
notebooks/EVGuard_Notebook_13/        Notebook 13 and supporting files
notebooks/EVGuard_13B/                Notebook 13B and supporting files
notebooks/results/           Saved metrics, plots and required checkpoints
data/                       Local datasets (excluded from version control)
scripts/                    Integrity, numerical and release audit utilities
verification/               Current layout checks and historical verification records
docs/history/               Original integration reports
notebooks/README.md          Notebook index and execution instructions
```

## Installation and required local artifacts

Use Python **3.11** and a Node version supporting built-in TypeScript test execution
and WebSocket. The checked environment used Python 3.11.9, Node 25.9.0 and npm
11.12.1. Frontend dependencies are locked in `frontend/package-lock.json`; backend
direct versions are specified in `backend/pyproject.toml`. The complete dependency
graph and hardware are not yet a portable, independently reproduced environment.

From the project root, for a new local environment:

```powershell
py -3.11 -m venv .venv
& '.\.venv\Scripts\python.exe' -m pip install -e './backend[test]'
# The inspected Starlette 1.7.0 TestClient uses httpx2:
& '.\.venv\Scripts\python.exe' -m pip install httpx2==2.13.1
Set-Location frontend
npm.cmd ci
Set-Location ..
```

These are setup instructions; no clean-environment reinstall was performed during
the latest verification. Existing workspaces can retain their verified environment.
The current workspace uses an outer `.venv`; exact commands for it are in the
[integration report](docs/history/FINAL_RESEARCH_INTEGRATION_REPORT.md).

Before startup, restore authorized copies of the required local artifacts to the
original paths. At minimum the full app needs:

- `deployment_artifacts/model_config.json`, `training_medians.csv`,
  `standard_scaler.joblib`, and `verification.json`.
- `notebooks/results/transformer_33_strict_best.pt` and its saved reference
  prediction CSV. The redundant byte-identical checkpoint copy has been removed.
- `data/cleaned/binary_dos_benign_with_runs.csv` for recorded replay.
- `notebooks/results/multiclass_80_20/FINAL_multiclass_80_20_transformer.pt`, saved
  features/preprocessing/predictions, and
  `data/cleaned/multiclass_4class_raw_clean.csv` for the research startup gate.
- Saved evidence beneath `notebooks/results/rigorous_evaluation/`,
  `paper_benchmark/`, `cross_dataset/`, `final_phase/`, and historical result paths.
- `cross_dataset/harmonized_2024.csv` and `harmonized_2025.csv` beneath results for
  dataset metadata; they remain local datasets despite their directory name.

No dataset download or redistribution authorization is inferred. Dataset and model
license/provenance review is still required before publishing copies. Load pickle-
based preprocessing artifacts only from the trusted project source.

## Run the application

Use three PowerShell terminals, each initially at the project root. Commands below
assume the root-local `.venv` created above. Keep one backend worker because replay
sessions are in memory.

**Terminal 1 — operational demonstration, including session-bound occlusion:**

```powershell
& '.\.venv\Scripts\python.exe' -m uvicorn app.research_main:app --app-dir backend --host 127.0.0.1 --port 8000
```

**Terminal 2 — offline research API:**

```powershell
& '.\.venv\Scripts\python.exe' -m uvicorn app.research_main:app --app-dir backend --host 127.0.0.1 --port 8001
```

**Terminal 3 — production frontend:**

```powershell
Set-Location frontend
$env:NEXT_PUBLIC_API_BASE_URL='http://127.0.0.1:8000'
$env:NEXT_PUBLIC_RESEARCH_API_BASE_URL='http://127.0.0.1:8001'
npm.cmd run build
npm.cmd run start
```

Open **http://localhost:3000**. The existing CORS allowlist uses this exact origin.
For development, replace build/start with `npm.cmd run dev`. Public URL variables
are embedded at build time. Startup can take time because research readiness
verifies the saved multiclass experiment; it does not train the model.

Use **Live Detection** to create and start a replay session. Pause a complete
ten-observation window before requesting operational occlusion. Use **Model
Analytics → Cross-Dataset → CICEV2025 internal evaluation** for the new experiment.
**Research Findings** summarizes the evidence and retains robustness charts;
**Explainable AI** retains local/global IG and temporal heatmaps.

## Research methodology and results

Metrics shown in the application come from saved CSV/JSON files. Protocol metadata
absent from a CSV is labeled separately. Missing values are not displayed as zero;
confusion matrices require complete saved counts. The only inferred metric is
balanced accuracy from saved FPR/FNR when it is absent, with the formula disclosed.

- The original Temporal Transformer was perfect on one specified held-out split,
  reproduced by five seeds. Reversing benign acquisition runs caused severe failure.
- High ROC-AUC measures ranking and can coexist with poor fixed-threshold
  classification or 100% false-positive rate.
- Within-run studies use non-overlapping windows; strict temporal experiments use
  overlapping windows. Limited independent benign runs constrain conclusions.
- No tested temporal representation generalized satisfactorily in both directions.
  Representation changes are retrospective experiments on already examined runs.
- Literature-derived models were evaluated locally. File names containing
  `published` do not turn local metrics into quoted publication results. DA-TCN is
  a centralized adaptation, not a reproduction of the federated framework.
- DoS subtype holdouts are constrained experiments, not unrestricted zero-day tests.
- CICEV2025's processed data lacks verified acquisition-run and temporal identifiers.
  Its Feature Transformer uses row-level feature tokens, unlike the deployed
  Temporal Transformer. CICEV2023 was investigated for compatibility, not trained on.

### CICEV2025 internal evaluation

The supplied protocol describes 3,536 training and 884 testing observations, with
identical relative vectors kept together to avoid exact-vector overlap. This is a
**grouped row-level split**, not strict acquisition-run-held-out validation. The
majority-class baseline accuracy is **89.14%**. These protocol facts were supplied
with the experiment; they are not fields in the saved metric CSV.

Selected results from
`notebooks/results/cross_dataset/cicev2025_internal_results.csv`:

| Configuration | Accuracy | Balanced accuracy | FPR | FNR |
| --- | ---: | ---: | ---: | ---: |
| Raw Feature Transformer | 79.30% | 82.44% | 13.54% | 21.57% |
| Relative Feature Transformer | 90.16% | 83.96% | 23.96% | 8.12% |
| Relative Random Forest | 92.19% | 82.82% | 29.17% | 5.20% |

Relative Random Forest has the highest accuracy; the relative Feature Transformer
has the highest balanced accuracy among the six tested configurations. For the
Feature Transformer, relative features reduce missed attacks but increase false
positives. This trade-off does not hold uniformly for the other models. All six
configurations and the full metric set are available in the dashboard.

Direct cross-dataset transfer remains unsuccessful. Combined training improves
selected held-out configurations but does not universally resolve generalization.
Internal dataset performance is not evidence of successful cross-dataset transfer.

## Tests and reproducibility

With the three services running, from the project root:

```powershell
Push-Location backend
& '..\.venv\Scripts\python.exe' -m unittest discover -s tests -v
Pop-Location
Push-Location frontend
npm.cmd test
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run build
Pop-Location
```

`npm test` exercises real APIs, replay and HTML routes; it is not a browser visual
test. Latest results and exact protected-file hashes are documented in the
[integration report](docs/history/FINAL_RESEARCH_INTEGRATION_REPORT.md).

Two strict backend numerical gates remain unresolved. Differences are consistent
with float32 execution/batching effects; all 1,359 held-out classes still match.
Exact saved probabilities and batch-versus-single logits are not bit-identical.
No model changes, rounding, tolerance relaxations or test weakening were applied.
Run `scripts/diagnose_numerics.py` to repeat the read-only diagnostic.

Notebook 11 currently contains only one saved cell. Its full experimental source
and split manifest should be recovered for independent reproduction; the dashboard
does not rerun notebooks or verify vector separation from reconstructed splits.
Independent physical EVSE validation remains pending. Existing IG/FGSM results
apply only to the original checkpoint, not experimental alternatives.

## GitHub preparation and licensing

Nothing has been committed, pushed or published. `.gitignore` excludes local
environments, dependency folders, caches, credentials, raw/processed datasets,
harmonized row-level data and unused checkpoints. Only the two required runtime
checkpoints are exempted from the checkpoint exclusion, pending ownership and
redistribution review. Ignoring a file never removes it from local storage or an
already existing Git history.

No project/dataset/model license file was found in the audited project sources.
Do not assume redistribution rights; confirm original dataset terms and model
ownership, choose a project code license, add proper research citations and review
the actual staged files before a later upload. The local heuristic secret scan
found no candidates, but does not prove all secrets are absent. Notebook outputs
were preserved, not stripped. See `verification/release-audit.json` for the file
inventory and `scripts/audit_release.py` to repeat the scan.
