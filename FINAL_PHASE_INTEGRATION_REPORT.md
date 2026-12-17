# Final-phase integration report

Implemented CSV-backed Integrated Gradients and perturbation/FGSM research
results in the existing dashboard. Operational occlusion remains intact.
No model training or notebook execution occurred.

## Created files

- `backend/app/research/final_phase.py` — read-only CSV and allowlisted image routes.
- `backend/tests/test_final_phase.py` — CSV fidelity, scope, images, missing/invalid evidence tests.
- `backend/FINAL_PHASE.md` — API, configuration, source metadata and test instructions.
- `frontend/src/lib/final-phase.ts` — separate research URL, runtime schemas, timeout handling.
- `frontend/src/components/research/final-phase.tsx` — IG controls/charts/heatmaps and robustness panels.
- `frontend/tests/final-phase.test.ts` — unavailable/invalid responses and real API checks.
- `integrity-before.json`, `integrity-after.json` — protected-file SHA-256 audit.
- `backend/final-phase-tests.log`, `frontend/final-phase-tests.log` — full test output.
- `FINAL_PHASE_INTEGRATION_REPORT.md` — this report.

## Modified files

- `backend/app/research_main.py` — register final-phase router only.
- `frontend/src/components/research/explainable-ai.tsx` — retain operational occlusion; append research IG.
- `frontend/src/components/research/research-findings.tsx` — add robustness and paper-inspired sections.
- `frontend/src/app/globals.css` — attribution sizing and responsive saved-image presentation.
- `frontend/package.json` — add `npm test` to execute every test file.

Next.js/TypeScript build caches may also have been refreshed by verification.

## Checks executed

| Check | Result |
| --- | --- |
| `python -m unittest discover -s tests -v` | 60 tests: 58 passed, 2 failed |
| New final-phase backend tests | All 3 passed |
| `node --test tests/*.test.ts` | All 12 passed |
| `npm run typecheck` | Passed |
| `npm run lint` | Passed |
| `npm run build` | Passed; all 10 static pages generated |
| Protected source/artifact SHA-256 comparison | All 20 unchanged |

The first backend attempt could not import API tests because installed Starlette
requires `httpx2`. Installed that test dependency (plus `httpcore2` and `truststore`)
in the existing virtual environment and reran the entire suite. No frontend
packages or model/runtime implementation files were changed.

The two failures are existing exact numerical-equality checks:

1. `test_exact_saved_predictions`: 492/1,359 probabilities differ from saved
   float32 values; maximum absolute difference 3.7252903e-09. All 1,359 classes
   remain correct (1,142 Benign, 217 DoS).
2. `test_held_out_streaming_gate`: 513/1,359 single-window logits differ from
   full-batch logits; maximum absolute difference 9.536743e-07. The test stops
   at that equality assertion, so its later assertions cannot be claimed passed.

Neither failing test was weakened. Production inference was left unchanged.
The failure pattern is consistent with floating-point execution differences;
this task did not change the runtime numerics to force an exact match.

Existing API prediction, replay lifecycle and real occlusion tests passed.
Frontend integration used the research composition on port 8001, which includes
those existing APIs, plus the production frontend on localhost:3000. The default
operational URL remains port 8000; final-phase requests independently use 8001.
Global evidence reports 217 windows and `dsb_spec` first. The first tested FGSM
classification degradation is epsilon 0.5. Both Gaussian and FGSM CSV datasets
match their API outputs.

## Integrity and verification limits

SHA-256 checks confirm the four protected inference files, the requested
`models/transformer_33_strict_best.pt`, the actual runtime checkpoint under
`notebooks/results/results/`, all three protected preprocessing artifacts, and
all eleven final-phase notebook outputs are unchanged. The actual runtime copy
was additionally hashed after implementation and before tests; no edit targeted
either checkpoint at any point.

No browser visual verification was performed. HTML availability, API responses,
TypeScript, lint and production compilation were verified. Git was unavailable
in the shell; the file inventory records edits made during this task rather than
claiming a Git diff against an existing commit.
