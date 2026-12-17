# Phase 7 — EVGuard AI v1 release verification

Date: 2026-09-28

## A. Summary

**Phase 7 complete. EVGuard AI v1 application baseline frozen.**

This is the local research/demo application baseline. Automated integration and
numerical checks passed; it is not a claim of field deployment or browser visual
acceptance. Production remains Transformer-Based Host-Level DoS Detection,
binary Benign vs DoS. Multiclass remains experimental and within-run only.

Targeted changes:

- Added research readiness without inference or model reload.
- Fixed research validation messages that incorrectly described 33 binary
  features, and removed misleading dataset-replay labeling from research errors.
- Added explicit 503 handling for an uninitialized research detector.
- Added actionable frontend network/timeout/unreadable-response/contract errors
  without echoing raw backend response contents.
- Added retry for an unavailable research feature contract and prevented late
  file-read results updating an unmounted input component.
- Added a shared seven-point limitations panel and small wrapping/focus/layout
  improvements while retaining the dark design identity.
- Added readiness, failure isolation, cleanup and event-loop responsiveness tests,
  plus a reproducible demonstration/recovery guide.

The supplied attachment began with per-class recall and jumped to section 24;
sections 1–23 were not present. A clarification was requested, and work proceeded
against the supplied requirements and complete listed success criteria. No
requirements were invented for the absent sections.

## B. Exact files created

```text
backend/app/research/health.py
backend/tests/test_release.py
frontend/src/components/limitations-panel.tsx
frontend/tests/release.test.ts
frontend/DEMO_GUIDE.md
frontend/PHASE7_ARTIFACT_HASHES.json
frontend/PHASE7_VERIFICATION.md
```

Additional ignored local verification evidence:

```text
frontend/verification/phase7-baseline.json
frontend/verification/phase7-backend.log
frontend/verification/phase7-frontend.log
```

Normal ignored Next.js/TypeScript build outputs were generated. No new notebook,
checkpoint, dataset, prediction file or model experiment was created.

## C. Exact existing files modified

```text
backend/API.md
backend/RESEARCH.md
backend/app/research_main.py
backend/app/api/errors.py
backend/app/research/multiclass_routes.py
frontend/src/app/globals.css
frontend/src/components/app-shell.tsx
frontend/src/components/operational/external-window.tsx
frontend/src/lib/api.ts
frontend/README.md
```

## D. Exact files deleted

None.

## E. Packages installed

None. Existing package manifests, lockfile and ML pins remain unchanged.
No authentication framework, browser automation package or Docker tooling added.

## F. Backend test results

**57/57 passed**, including all **51 existing tests** and **six new release
tests**. Full run completed in **186.788 seconds**.

```powershell
# backend/
..\.venv\Scripts\python.exe -B -u -m unittest tests.test_artifact_contract tests.test_preprocessing tests.test_inference_verification tests.test_api tests.test_replay tests.test_research tests.test_external_inference tests.test_release -v
```

New tests verify:

1. Research health is explicit and does not invoke inference/reload models.
2. Unavailable research returns 503 while production health remains accessible.
3. Errors identify the correct 33/96-feature or explanation contract and sanitize
   unknown field names, payloads and paths.
4. Repeated replay session/subscriber creation and deletion releases registrations.
5. Research work runs outside the async event loop: health responds while the
   real prediction worker is deliberately held, before it is released.
6. A deliberately failed reproduction check prevents optional research startup
   and cleans detector state. No expected numerical output was changed.

All original artifact, preprocessing, strict binary, API, replay, streaming,
genuine XAI, source-generation and external multiclass tests passed unchanged.

## G. Frontend test results

**10/10 passed**, including all **seven existing tests** and **three new release
tests**. Final sequential run completed in **41.425 seconds**.

```powershell
# frontend/, with real research backend and production frontend running
node --test --test-concurrency=1 tests/external.test.ts tests/integration.test.ts tests/release.test.ts
```

New tests cover sanitized/actionable transport failures, real research readiness
and contract-specific errors, and all eight server-rendered pages containing the
complete final limitations panel. Negative transport tests deliberately simulate
network/timeout/malformed responses; no synthetic telemetry or predictions are
used for successful model demonstrations.

Real transport evidence retained: Run 6 produced 67 observations, 58 predictions,
58 DoS classifications and 58 alerts. The two-run test processed 1,218
observations, retained 300 telemetry and 300 prediction events, observed 58
alerts and a run transition at source index 2302. Existing single-socket,
reconnection, XAI and session-reset checks passed.

## H. TypeScript

Passed standalone **after** the final build, as well as within the build.
Command: `npm run typecheck`. Build and standalone checking were sequential to
avoid racing generated `.next/types` files.

## I. Lint

Passed with no lint errors or warnings. Command: `npm run lint`.

## J. Production build

Passed. Command: `npm run build`. All eight dashboard routes and the not-found
route built successfully. The built application was started using `npm run start`
for the integration checks.

The initial sandboxed build and Node test runner were blocked by `spawn EPERM`
when creating child workers. Both passed with the permitted worker execution.
This was an environment restriction, not a hidden numerical/test-output change.

## K. End-to-end API/integration result

**Passed at API/WebSocket/frontend transport and server-rendered HTML level.**

| Required workflow | Evidence |
| --- | --- |
| Production health | Existing real health/model integration checks |
| Research health | New backend and frontend release checks |
| Create session and connect WebSocket | Existing real transport checks |
| Telemetry and warm-up | Actual observations 1–9; prediction at observation 10 |
| Predictions and applicable alerts | Actual backend events; never inferred frontend alerts |
| Pause/resume/seek | Existing lifecycle/integration checks |
| Run transition | Actual Run 4→6 metadata, reset and new-run warm-up checks |
| Completion | Actual completed replay and counts |
| External binary | Real 10×33 CSV window, exact detector/API equality |
| External multiclass | Real 10×96 window and authoritative known probabilities |
| Clean reset | Actual deletion, cleared histories/gap and fresh idle session |
| XAI | Actual paused/completed-window training-median occlusion |

## L. Browser acceptance result

**Browser visual acceptance was not performed.**

The computer-use inventory returned `apps: []` and `browsers: []`. No actual
browser was available. Desktop/tablet/mobile rendering, charts, keyboard and
button interaction, native CSV picker/downloads, hydration, browser navigation
and visual disconnection behavior remain unverified. No transport/HTML result
is presented as browser acceptance. The manual checklist in DEMO_GUIDE.md covers
approximately 1440/900/390-pixel widths.

## M. Protected artifact hash result

**199 protected files remain byte-for-byte unchanged.** Exact relative paths and
SHA-256 values are preserved in [PHASE7_ARTIFACT_HASHES.json](PHASE7_ARTIFACT_HASHES.json).

This includes data, deployment artifacts, notebooks, checkpoints/results,
scientific reports/figures/source artifacts, all production inference modules,
and the existing research model/preprocessing/inference/verification/occlusion
implementations. Neither production nor research ML code was altered.

The broader pre-edit manifest covered **298 existing files**: **288 unchanged**,
the **10 planned modifications** listed above, **zero missing**. Existing tests,
model configuration, package manifests and lockfile were not modified.

Locked production inference SHA-256 values (identical before/after):

```text
backend/app/inference/model.py
DC37D13B81CA6E2A337486414A5477E1FFB2D41E9CAD2DF173ADE8D16E3DAABD
backend/app/inference/preprocessing.py
C00F6DD987AA66A48B1AF2F07693CC64BC6959EF7EF1CF33E1E6544103A0B91A
backend/app/inference/artifacts.py
2B64CF9DFE406C41ACE00E8AC1FA0137A90C543CA52F346C175CA0E30852711C
backend/app/inference/detector.py
198C5AF36FF6AEF328ABD628A9EB1E1A5505137A5329E2C95576FBCAFC6F0AA6
```

The manifest is integrity evidence, not an OS write lock or a claim of a Git tag.

## N. Binary numerical regression

- Original batch: **1,359/1,359** classes correct; **1,142 Benign / 217 DoS**.
- Maximum and mean probability difference against saved predictions: **0.0**.
- Mean P(DoS): Benign **0.0017351119313389063**; DoS **0.9992201924324036**.
- Streaming: exact input, logit, label, order and independent single-window equality.
- Streaming versus original saved batch: 118 differing probabilities; maximum
  **2.3283064365386963e-10**, mean **1.2678048715020207e-11**, maximum **2 ULPs**.

All results retain the existing accepted numerical behavior. The threshold is
0.5, with ten observations, stride one and the exact 33-feature order. No
expected outputs, tolerances, statistics, splits or artifacts were adjusted.

## O. Multiclass numerical regression

All **916** authoritative windows were reconstructed and checked in original
batch-size-64 and individual-window modes:

- **916/916 predicted classes reproduced exactly** in both modes.
- Original-batch maximum probability difference: **0.0**.
- Single-window maximum difference: **2.384185791015625e-07**.
- Existing absolute tolerance **1e-6**, relative tolerance 0: unchanged.

The saved within-run checkpoint and statistics under
`notebooks/results/multiclass_80_20/` were reused unchanged. No strict failed
multiclass checkpoint was substituted. Recorded source windows served only to
verify inference; no statistic was fitted from them.

## P. Known warnings

- Starlette reports a deprecation warning for the existing httpx TestClient.
- Node reports the existing typeless-package/module reparsing warning.
- Async test debug logs can report long CPU work durations; all assertions passed.
- npm advertised an update; no update was installed.
- Sandbox worker restrictions required permitted build/test execution as noted.

## Q. Known limitations and resource safety

The shared application limitations panel states:

1. Recorded replay is not a connected physical EVSE; external input is also not
   proof of a live connection.
2. Perfect binary metrics apply to the defined held-out protocol, not universal
   100% field accuracy.
3. Experimental multiclass is strong within-run but poor under strict unseen-run
   evaluation; it does not establish zero-day or unseen-class detection.
4. Dataset/domain shift remains open. Probability is not accuracy or calibrated
   confidence; external ground truth is unknown unless independently verified.
5. Occlusion sensitivity is not causal explanation; effects are not additive.
6. eBPF/perf EVSE collection is proposed future work.
7. Broader hardware/station/workload/protocol/attack-environment validation is needed.

Other retained limits: local, unauthenticated, single backend worker; no physical
collector; no persistent upload/alert archive; CSV UI limit 1 MiB; replay history
contains only received events. Timeout does not prove a backend mutation failed.
Optional external-window XAI remains deferred; genuine replay XAI is preserved.

Resource bounds remain unchanged: 300 telemetry events, 300 predictions, 10,000
alerts in frontend state; charts consume bounded histories; at most 16 sessions,
eight subscribers/session and 512 queued events/subscriber. Slow subscribers are
disconnected explicitly. Deletion/shutdown clear registrations and tasks. Models
load once per process at startup; inference is offloaded from async routes.
Cleanup tests are not a long-duration memory profiling or capacity benchmark.

## R. Startup commands

From the project root, terminal 1:

```powershell
Set-Location backend
..\.venv\Scripts\python.exe -B -m uvicorn app.research_main:app --host 127.0.0.1 --port 8000 --ws websockets-sansio
```

Terminal 2:

```powershell
Set-Location frontend
npm run build
npm run start
```

Open **http://localhost:3000** after backend startup completes. Readiness:
`GET /api/v1/health` and `GET /api/v1/research/health` on port 8000.
Full walkthrough and failure recovery: [DEMO_GUIDE.md](DEMO_GUIDE.md).

## S. Final release status

**Phase 7 complete. EVGuard AI v1 application baseline frozen.**

All supplied automated success criteria passed. Browser visual acceptance remains
explicitly unperformed. Temporary test servers are stopped after verification.
No retraining, Colab migration, new architecture experiments, domain adaptation,
new multiclass research, Docker/cloud deployment, eBPF implementation or physical
EVSE integration was started. Further work requires a separate task.
