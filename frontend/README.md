# EVGuard AI — Operational and research dashboard (Phases 4–6.5)

Next.js application shell, Command Center, Live Detection, Telemetry Explorer and Alert Timeline for **Transformer-Based Host-Level DoS Detection**. The default operational mode is **DATASET REPLAY**, using recorded CICEVSE2024 host telemetry. Live Detection also accepts external binary windows and separately labeled experimental multiclass windows. No physical EVSE connection is claimed. All runtime telemetry, probabilities, classifications, alerts and model metadata come from the existing backend.

## Start locally (PowerShell)

Terminal 1, from the project root:

```powershell
Set-Location backend
..\.venv\Scripts\python.exe -B -m uvicorn app.research_main:app --host 127.0.0.1 --port 8000 --ws websockets-sansio
```

Terminal 2, from the project root:

```powershell
Set-Location frontend
npm ci
npm run dev
```

Open **http://localhost:3000**. The backend's existing origin allowlist permits this exact origin. Using `127.0.0.1:3000` instead requires a separately configured backend origin. Use one backend worker because replay sessions are in memory.

`NEXT_PUBLIC_API_BASE_URL` defaults to `http://127.0.0.1:8000`. For another backend, copy `.env.example` to `.env.local` and set it before building; public Next.js environment variables are embedded at build time. WebSocket URLs derive from the same base URL (HTTP → WS, HTTPS → WSS).

Verified toolchain: Node 25.2.1, npm 11.6.2. Integration tests use Node's built-in TypeScript support and WebSocket client; use this version when reproducing them.

## Workflow

1. Choose requested speed (0.5–100 observations/sec). Optionally supply comma-separated run IDs available in the backend dataset; leave blank for all runs.
2. Create a session and wait for **WS · connected**.
3. Start. Observations 1–9 warm the buffer; the first prediction appears at observation 10. Run boundaries reset warm-up.
4. Pause / Resume, Stop, Restart, Apply speed and Delete session use the existing REST contracts. Restart resets to idle, requiring Start again. Stop clears the buffer and retains the cursor.
5. Reconnect replaces the existing socket. The backend sends current status and future events, without backfilling missed predictions or alerts.

The tab remembers its session ID in sessionStorage. Backend sessions continue while a page is disconnected; a backend restart discards sessions. Delete the session to release it. Navigation retains the provider and socket. Reload restores an existing session when available.

## Data semantics

- `NORMAL` represents the backend's `Benign` classification; `DoS DETECTED` represents `DoS`.
- No valid window means **No prediction yet**. Unavailable runtime values use a dash.
- Prediction chart: latest 300 received predictions; source observation index on X, probability on Y; breaks across runs or missing source indices.
- Shared telemetry and prediction histories each retain the latest 300 received events. Telemetry stores all 33 raw inputs per event (at most 9,900 feature values), providing useful recent detail with bounded chart work.
- Alert Timeline retains the latest 10,000 actual backend `alert` events; this allows complete history for the current recorded demonstration while bounding longer sessions. Truncation is disclosed; per-run summary and maximum are explicitly based on retained events. Command Center still displays only the latest 30 alerts. Prediction events never create frontend alerts.
- Benign, DoS and alert counters count events received in this tab for the current generation. Backend prediction total and cursor are reconciled through REST. Gaps are clearly flagged; local counts may be partial.
- Event sequence and generation deduplicate events and reject stale updates. Restart and seek reset current values, histories and counters. Completion retains them. Session deletion/new session clears them. Reconnection preserves received histories, without filling missing data.
- Raw telemetry uses exact backend fields. Recorded time is displayed as its recorded numeric value, without inventing clock units.
- No invented latency, throughput or accuracy metrics. Reported replay speed is a backend setting, not measured throughput.
- Explicit errors cover backend unavailability, invalid REST transitions, malformed events, missing sessions and interrupted WebSockets.

## Structure

```text
src/app/                  Root layout, Command Center, placeholder routes, styles
src/components/           Shell, status, detection, replay controls/progress,
                          chart, telemetry, alerts and model summary
src/hooks/use-monitor.tsx Connection lifecycle and shared React context
src/lib/api.ts            Validated REST transport
src/lib/replay-client.ts  Existing replay endpoints
src/lib/contracts.ts      Runtime Zod schemas and TypeScript types
src/lib/socket.ts         WebSocket parsing, reconnect and cleanup
src/lib/replay-state.ts   Generation/sequence-aware bounded event state
tests/integration.test.ts Real backend integration and frontend HTTP routes
```

Explainable AI, Model Analytics, Research Findings and System Architecture are implemented in Phase 6. No inference implementation lives in the frontend.

## Phase 5 pages

**Live Detection** reuses the shared detection status, probability trend, replay controls and progress. It adds a recent 50-window prediction table with explicit **Dataset ground truth**, and seek by original source index. Seek resets histories and warm-up and pauses; use Resume to collect a new ten-observation window. Invalid indices produce backend errors. Model probabilities never appear during the first nine observations of a run/reset.

**Telemetry Explorer** provides a searchable table of all 33 exact production features, sorting by name/current numeric value/contract order, up to four selected chart features, and latest raw values. Charts use a shared raw-value axis with no normalization or imputation. Numeric strings are converted only for plotting; missing or non-numeric values remain gaps. Straight lines join adjacent recorded observations only; gaps and run boundaries break them. Run transitions in retained history are listed explicitly. Replay metadata is separated from model inputs. Feature selection and filtering are local display choices and never change the model contract.

**Alert Timeline** shows only backend alerts, newest first. Filters select an observed run, minimum probability, and all retained/latest 30 matching alerts. Results are paginated at 50 rows; optional inspection shows the received payload. Summaries show total received alerts, retained current-run alerts, retained maximum probability and most recent event. No cross-session archive or unavailable-field filters are implied. Histories persist through completion until restart/seek/new session/deletion.

All pages consume the single root-layout `MonitorProvider`. Client-side sidebar links preserve the provider, session and socket; none of the operational page components creates a socket. A full browser reload is different: it restores session ID and current status, but cannot recover previous event histories. Backend/WebSocket failures and reception gaps are visible on each operational page.

Operational components live in `src/components/operational/`; `src/lib/operational.ts` contains display-only chart, sorting and alert-filter helpers. No new dependencies were needed for Phase 5.

## Verification

For Phase 6, use the optional `app.research_main:app` entrypoint above. It composes the unchanged application factory with an isolated `/api/v1/research/explain` route and retains the original model-loading lifespan. `app.main:app` remains available for operational-only use; XAI requests will be unavailable with that entrypoint. No existing backend source file was changed.

```powershell
npm run typecheck
npm run lint
npm run build
npm run start
# In another terminal, with both backend and production frontend running:
npm run test:integration
```

The integration test creates and deletes its own real run-6 replay session. It checks health/model contracts, all nine warm-up observations, first prediction at ten, actual alerts, pause/resume, speed, stop/restart, explicit disconnect/reconnect, automatic reconnection after a real socket closure, a single active socket, deduplication, completion, deletion and all application routes. It does not mock operational events. Browser rendering verification requires an available browser.

Existing backend regressions remain unchanged:

```powershell
Set-Location ../backend
..\.venv\Scripts\python.exe -B -m unittest tests.test_artifact_contract tests.test_preprocessing tests.test_inference_verification tests.test_api tests.test_replay -v
..\.venv\Scripts\python.exe -B -m unittest tests.test_research -v
```

## Phase 6 research pages

**Explainable AI:** pause replay (or wait for completion), retain a valid current prediction, then choose **Explain this window**. The backend checks the session, generation and ten source indices against its current buffer. Warm-up, stale identities and invalid windows are rejected. The frontend verifies the response identifies the same window and has exactly the original replay probability. Attributions for a changed window are hidden. Only one explanation calculation runs at a time; subsequent requests receive an explicit busy error.

The method is genuine **training-median occlusion**, not SHAP or Integrated Gradients. Each feature is replaced across all ten observations, and each observation is separately replaced across all 33 features. Baseline values come from saved training medians through the unchanged preprocessing. Because preprocessing is feature-wise, replacement in transformed space is equivalent to raw-median replacement; the tests independently verify this equivalence. Every inference call uses `(1, 10, 33)` to preserve single-window numerical behavior. The service neither trains nor changes weights, gradients, threshold, eval mode or preprocessing artifacts. It repeats the original prediction before returning. Deltas are original P(DoS) minus occluded P(DoS), do not add up to total responsibility, and are not causal proof. The all-median baseline is not presumed benign.

Method reference: [Captum's perturbation/occlusion definition](https://captum.ai/docs/attribution_algorithms). The implementation uses existing PyTorch and preprocessing dependencies directly; Captum was not installed.

**Model Analytics:** source-specific saved binary metrics, confusion matrix, ROC/PR reconstructed from saved production predictions, experimental multi-seed results, McNemar evidence, complexity, and recorded timing context. All metrics have source paths. Conflicting Logistic Regression FPR and the 69,249-parameter experimental Transformer are explicitly disclosed rather than silently merged with production.

**Research Findings:** experimental multiclass protocol comparison, class recalls, confusion matrices, within-run detailed results, run diversity, and the CNN-LSTM operating-point diagnostic. Within-run chronological 60/20/20 is described as the 80/20 benchmark (training + validation / final test), not unseen-run performance. The saved notebook score-shift diagnostic is separately identified from the CNN-LSTM JSON experiment.

**System Architecture:** actual replay/software flow, a separately labeled proposed live EVSE path, scope, and the complementary roles of host monitoring and network IDS. No collector or physical station connection is implied.

### Regenerate/check research assets

From the project root, using the existing Python environment:

```powershell
.\.venv\Scripts\python.exe -B frontend/scripts/generate_research.py
.\.venv\Scripts\python.exe -B frontend/scripts/generate_research.py --check
```

The generator only reads source CSV/JSON/notebook outputs and writes `frontend/src/data/research.json`. It does not execute notebook cells, train models, tune thresholds or overwrite results. It preserves exact saved numbers; UI rounding is display-only. ROC/PR coordinates are derived from saved predictions, run counts from the cleaned metadata, and notebook diagnostics from saved text. Source hashes are embedded. Rebuild Next.js after regenerating this static asset. No new packages were installed.

See `PHASE6_VERIFICATION.md` for the exact source mapping, files, test results and limitations. The optional publication-figure notebook was deferred to keep this phase focused on dashboard completion; no notebook was created or modified.

The browser automation service was unavailable during this implementation. HTTP, frontend state and real WebSocket integration checks cannot substitute for a visual/browser interaction smoke test. Perform a browser review before accepting visual polish and responsive behavior.


## Phase 6.5 — three Live Detection input modes

1. **Dataset Replay** (default): the existing production stream and controls. The root monitor/socket remain shared when changing pages or modes. Changing to external input does not pause an existing replay; return to Dataset Replay to pause it.
2. **External Binary Window**: supply a continuous, compatible **10 × 33** CSV window. This reuses `POST /api/v1/predict`; only Benign/NORMAL or DoS DETECTED can be returned. Saved training medians, negative clamp, log1p, scaler, weights and threshold 0.5 are unchanged.
3. **Experimental Multiclass Window**: supply a **10 × 96** CSV window using the research contract loaded from `GET /api/v1/research/multiclass/contract`. Prediction uses `POST /api/v1/research/multiclass/predict` and the frozen 73,412-parameter within-run model. Its four known classes are Benign, DoS, Reconnaissance and Cryptojacking. This is not production-ready, zero-day detection or unseen-class detection. A novel attack family can be incorrectly assigned to a known class.

### CSV format and validation

Download the template from the selected mode. It contains the complete exact header and ten empty rows, with no fabricated data. Replace every empty cell with real telemetry. CSV file upload and pasted CSV are supported; maximum UTF-8 file/text size is **1 MiB**. A UTF-8 BOM, LF/CRLF and correctly quoted cells are accepted.

Format (schematic; angle-bracket placeholders must be replaced, and `...` is not a valid header):

```text
irq_softirq_exit,kmem_kmem_cache_alloc,net_netif_rx,...,br_mis_pred
<observation 1 value>,<observation 1 value>,<observation 1 value>,...,<value>
... nine more ordered observations ...
```

Use the downloaded template for the full 33- or 96-feature header. No ground truth is needed. Column order is normalized only by exact case-sensitive feature names; row order is preserved. Duplicate, missing and unknown columns are rejected. Remove metadata such as target, run_id, timestamps and labels explicitly. A 96-feature research file is rejected in binary mode and a 33-feature binary file is rejected in research mode.

The upload UI deliberately rejects empty, invalid, non-finite and float32-overflowing numeric values before making a request. It does not silently impute uploaded cells. Direct APIs retain saved-median handling for present null/non-numeric values; missing keys still fail. Research inputs outside the log1p domain after the **saved training shift** fail server validation; no new shift is calculated from the uploaded window. Shape compatibility does not establish compatibility of collector semantics or sampling conditions.

Uploads are parsed in memory, never executed and never persisted. Only observations are sent; no model/pickle upload, filesystem path or user reference label enters an inference request. Switching external mode discards that mode's local input/result. Changing input hides the previous result and prevents a stale in-flight result from being attached to the new window.

### Results and limitations

Binary results show probability, threshold, NORMAL/DoS classification and **Ground truth: UNKNOWN**. An optional user-supplied reference label is displayed separately and remains unverified. Model probability is not proof of the actual real-world state or calibrated confidence.

Experimental results show all four softmax probabilities and prominent within-run/not-production/not-zero-day/not-unseen-class warnings. Context metrics come from the existing generated research asset: within-run accuracy 98.47%, macro F1 95.71%; strict held-out-run accuracy 8.36%, macro F1 26.38%. These are separate protocols, not universal deployment performance.

### Clean demo and replay clarity

**Start Clean Demo** confirms deletion if a session exists, deletes that session, clears received telemetry/predictions/alerts and reception-gap state, and creates a fresh **idle**, all-run session at **5 observations/sec**. Wait for WS connected and press **Start**. It does not auto-start. A failed deletion leaves the existing session in place; a failed new creation shows an error after clearing the deleted session. A missing old session can be replaced safely.

Replay validation shows prediction, recorded ground truth and match only for a valid received prediction. A run-transition card derives previous/new run IDs from retained telemetry and labels from received prediction metadata. The new run's ground truth remains “Awaiting prediction metadata” during warm-up. First received buffer size is displayed exactly (normally **1/10**, not an invented 0/10). Transitions are bounded by the existing 300-event telemetry history and can age out; missing transitions/labels are not reconstructed. Ground truth never enters model input.

Counters explain ten-observation windows and nine warm-up observations per run. Current observations without a prediction are derived from backend emitted-observation minus emitted-prediction counts; this includes resets after Stop/seek. No final window count is hardcoded or extrapolated from incomplete history. Reconnection warnings explain that the backend continues while disconnected and received history is partial; the model did not necessarily fail.

### Research startup and XAI

Use the `app.research_main:app` command above. Startup loads the separate research model once and verifies all saved batch predictions plus representative single windows before serving requests. Missing/inconsistent artifacts or failed reproduction abort this optional entrypoint. The original production-only `app.main:app` remains unchanged and available independently.

Existing genuine replay training-median occlusion is retained and tested. External-window XAI and multiclass XAI are optional and **not implemented** in this phase. No fabricated explanations are shown. See [backend research API](../backend/RESEARCH.md).

Additional checks, with the backend and built frontend running:

```powershell
node --test --test-concurrency=1 tests/external.test.ts tests/integration.test.ts
# From backend/:
..\.venv\Scripts\python.exe -B -m unittest tests.test_external_inference -v
```

Run TypeScript after the build finishes, since Next.js regenerates `.next/types` during build. Full results and file manifest: [PHASE6_5_VERIFICATION.md](PHASE6_5_VERIFICATION.md). Phase 7, Docker and final deployment have not started.


## Phase 7 / EVGuard AI v1 application baseline

Use [DEMO_GUIDE.md](DEMO_GUIDE.md) for local startup, readiness checks, the
professor demonstration sequence, failure recovery and the remaining manual
browser checklist. Final evidence and exact change manifest are in
[PHASE7_VERIFICATION.md](PHASE7_VERIFICATION.md).

The optional research entrypoint now exposes `GET /api/v1/research/health`.
Research validation errors describe the 96-feature contract or replay-explanation
identity as appropriate; production validation stays at 33 features. Errors no
longer mislabel external research input as dataset replay. Frontend transport
failures provide actionable messages without echoing unreadable response bodies.
An unavailable multiclass contract can be retried within the page.

Every page includes an expandable **System scope and limitations** panel. Small
wrapping/focus/layout fixes retain the existing dark visual identity. No model,
preprocessing, threshold, feature, split, prediction or dataset changes were made.
Browser visual acceptance was not performed; API/integration checks are reported
separately. External binary and multiclass XAI remain deferred; genuine replay
occlusion is preserved.

Release check additions:

```powershell
# frontend/, with backend and production frontend running:
node --test --test-concurrency=1 tests/external.test.ts tests/integration.test.ts tests/release.test.ts
# backend/:
..\.venv\Scripts\python.exe -B -m unittest tests.test_release -v
```
