# Phase 6 — Research and intelligence dashboard

## Delivered

Explainable AI, Model Analytics, Research Findings and System Architecture are implemented. Existing operational pages retain the root monitor context and single socket owner. No retraining, threshold tuning, production inference changes, research-result overwrites, notebook execution/edits, package installation, Docker or deployment work was performed.

## Verification

| Check | Result |
| --- | --- |
| Production build | Passed for all dashboard routes |
| TypeScript | Passed (also checked within production build) |
| ESLint | Passed, no lint errors/warnings |
| Existing backend regressions | 39/39 passed: Phase 1 8, Phase 2 15, Phase 3 16 |
| New research/XAI tests | 4/4 passed |
| Frontend integration suites | 3/3 passed, including a real replay explanation |
| Deterministic research asset | Generated asset exactly matched regeneration from source artifacts |
| Protected existing files | 232 SHA-256 hashes unchanged; none missing |
| Browser availability | No browsers/apps returned by automation service |

The unchanged strict batch gate retained maximum and mean probability differences of 0.0. The streaming gate retained exact independent single-window equality, 1,359 correctly classified held-out windows, maximum saved-batch difference 2.3283064365386963e-10, mean difference 1.2678048715020207e-11, and maximum 2 float32 ULPs. These remain results for the defined held-out split, not universal field accuracy.

The final standalone TypeScript check was run after build completion because a concurrent check can race Next.js regenerating `.next/types`; the production build's own TypeScript check passed. An initial new XAI test failed on pandas rejecting a fractional median assigned into an integer test column; converting that independent test frame to float fixed the test without changing production code.

## Genuine XAI

Method: **training-median occlusion**, a deterministic perturbation analysis using the production model, not fabricated SHAP or an approximation presented as Integrated Gradients.

- Snapshot one paused/completed replay buffer, validated by session, generation and all ten source indices.
- Use only its exact 33-feature raw observations; no labels/metadata enter inference.
- Transform saved training medians with the locked preprocessor to define the replacement reference.
- Run original single-window inference, 33 feature replacements, 10 timestep replacements, a repeat of the original window and the all-median reference: 46 calls, each `(1, 10, 33)`.
- Return original minus occluded P(DoS), the actual perturbed probabilities, original prediction and window identity.
- Reject warm-up, stale windows, invalid lengths, playing sessions and deleted sessions. Serialize explanation jobs with a separate gate.
- Frontend verifies exact probability/identity agreement and hides results after the selected window changes.

The independent test replaces medians in raw frames, reruns the locked preprocessing and checks every feature/timestep delta against the explanation implementation. It also checks exact original probability equality before/after, all weights unchanged, evaluation mode unchanged, and no parameter gradients. API tests verify production `/predict` equality before/after XAI and lifecycle rejection. Real frontend transport validates all 33 and 10 attributions against an actual replay prediction.

Occlusion measures sensitivity relative to its baseline; effects are non-additive and not causal proof. Median replacement may yield unrealistic feature combinations, correlated inputs may mask importance and probability saturation may yield small differences. The baseline is not presumed benign.

Method reference: [Captum attribution algorithm definitions](https://captum.ai/docs/attribution_algorithms). Captum was not installed; equivalent direct forward-pass perturbations use existing dependencies.

## Backend additions and startup

All existing backend files, including the four locked inference files, remain unchanged. New optional entrypoint `app.research_main:app` calls the existing `create_app()` and adds only `/api/v1/research/explain`. It uses the original lifespan/model instance and error handlers. The explanation module remains separate from replay and production inference.

From `backend/`:

```powershell
..\.venv\Scripts\python.exe -B -m uvicorn app.research_main:app --host 127.0.0.1 --port 8000 --ws websockets-sansio
```

The original `app.main:app` still supports operational replay but does not expose XAI. README contains frontend startup and verification commands.

## Metric-to-source mapping

Paths below are relative to the project root. Every source is hashed in `frontend/src/data/research.json`; Model Analytics exposes that manifest.

| Displayed evidence | Authoritative source |
| --- | --- |
| Strict binary metrics, parameters, latency, throughput, class means | `notebooks/results/results/transformer_33_strict_FINAL_test_results.json` |
| Binary confusion matrix cross-check, actual ROC/PR coordinates | `notebooks/results/results/transformer_33_strict_FINAL_predictions.csv` |
| Feature order, window, threshold, preprocessing | `deployment_artifacts/model_config.json` |
| Original verification gate | `deployment_artifacts/verification.json` |
| Production architecture | `backend/app/inference/model.py` |
| Actual current replay order/buffering | `backend/app/services/replay.py` |
| Logistic Regression | `notebooks/results/logistic_regression_34_results.json`, `test` fields |
| CNN-LSTM fixed-threshold result | `notebooks/results/cnn_lstm_34_results.json`, `test_threshold_050` fields |
| LSTM-only | `notebooks/results/lstm_only_34_results.json`, `test` fields |
| CNN-only mean pooling | `notebooks/results/cnn_only_mean_34_results.json`, `test` fields |
| CNN attention pooling | `notebooks/results/cnn_only_attention_34_results.json`, `test` fields |
| TCN diagnostic | `notebooks/results/results/multiscale_tcn_se_attention_strict_test_results.json` |
| Comparison conflict disclosure | `notebooks/results/final_binary_model_comparison.csv` |
| Multi-seed full-precision means/SDs | `notebooks/results/multiseed_summary.csv` |
| Actual seed list | `notebooks/results/multiseed_results.csv` |
| Saved comparable experimental training summary | `notebooks/results/FINAL_comparable_deployment_complexity.csv` |
| Paired-error table and reported significance | `notebooks/results/FINAL_mcnemar_cnn_lstm_vs_transformer.csv` |
| Strict multiclass metrics/matrix | `notebooks/results/transformer_4class_FINAL_test_results.json` |
| Strict per-class recall | `notebooks/results/transformer_4class_per_class_metrics.csv` |
| Within-run multiclass metrics | `notebooks/results/multiclass_80_20/FINAL_multiclass_80_20_results.json` |
| Within-run class metrics and matrix | `notebooks/results/multiclass_80_20/FINAL_multiclass_80_20_per_class.csv`, `FINAL_multiclass_80_20_confusion_matrix.csv` in the same directory |
| Saved protocol comparison, retained for provenance | `notebooks/results/multiclass_80_20/FINAL_multiclass_protocol_comparison.csv` |
| Row/run counts and class purity | `data/cleaned/multiclass_4class_raw_clean.csv`, only `target` and `run_id` aggregated |
| CNN-LSTM training/validation/held-out benign probability shift | Saved output of zero-based cell 117 in `notebooks/notebooks/02_clean_dataset.ipynb` |

The generator also inspects/hashes `FINAL_binary_multiseed_summary.csv` and `FINAL_CNN_LSTM_architecture_ablation.csv`. Detailed JSON/full-precision summaries take precedence over rounded comparison copies for displayed primary values. No source files are rewritten.

### Important source distinctions

1. Logistic Regression JSON FPR is 0.9556907037358818 (1,100 FP / 1,151 benign observations), while the final comparison CSV says 0.9991. Both are disclosed. Its 1,404 individual observations are not the 1,359 temporal windows used by other models.
2. Experimental multi-seed Transformer has 69,249 parameters. It is labeled separately from the final strict 33-feature production model with 69,185 parameters. Training-time results from this variant are not assigned to production.
3. The notebook score-shift diagnostic reports training benign mean 0.000924556 and held-out benign mean 0.998120546. The separate CNN-LSTM JSON experiment reports held-out Run 4 mean 0.9980053901672363. They are not silently merged.
4. Saved McNemar p-value is numerically 0.0; the UI reports p < 0.001, not a posterior probability of model correctness. Overlapping windows can limit independence assumptions.
5. Saved latency is amortized evaluation time per window, not current API/WebSocket/XAI latency. Baseline timing comparability is limited; missing timing values are not fabricated.
6. Strict multiclass 8.3634486% accuracy and within-run 98.4716157% accuracy have distinct protocols/test populations. Detailed saved JSON is used instead of rounded protocol CSV values. Within-run 60/20/20 is correctly described as the chronological 80/20 benchmark with train+validation making the first 80%.

## Exact created files

```text
backend/app/research_main.py
backend/app/research/__init__.py
backend/app/research/occlusion.py
backend/app/research/routes.py
backend/tests/test_research.py
frontend/scripts/generate_research.py
frontend/src/data/research.json
frontend/src/lib/explanation.ts
frontend/src/components/research/shared.tsx
frontend/src/components/research/charts.tsx
frontend/src/components/research/model-analytics.tsx
frontend/src/components/research/research-findings.tsx
frontend/src/components/research/explainable-ai.tsx
frontend/src/components/research/system-architecture.tsx
frontend/PHASE6_VERIFICATION.md
```

## Exact modified source/documentation files

```text
frontend/src/app/[section]/page.tsx
frontend/src/app/globals.css
frontend/src/components/sidebar.tsx
frontend/tests/integration.test.ts
frontend/README.md
```

Next.js regenerates `next-env.d.ts` and ignored build outputs. An ignored local verification snapshot was created at `frontend/verification/phase6-protected-baseline.json`. Package manifests/lockfile, existing notebooks/results/checkpoints, and existing backend files were not modified.

## Limitations and stop boundary

Browser inventory was empty. Real HTTP/WebSocket/state tests passed, but visual layout, chart rendering, hydration/console behavior, actual browser controls and browser navigation could not be verified. The shared root layout/socket ownership remains unchanged; no browser-navigation claim is inferred from HTTP checks alone.

Existing harmless Node module-type and Starlette test-client deprecation warnings remain. No dependencies were changed to suppress them.

The optional publication-figure notebook/exports were deferred to prioritize the dashboard. No notebook was created or modified. Phase 7, Docker, deployment and final browser-polish work were not started.
