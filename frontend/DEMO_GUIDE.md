# EVGuard AI v1 — local demonstration guide

## Prepare

Use the existing project `.venv` and installed frontend dependencies. No package
upgrade, model fitting or notebook execution is needed. Close old demo servers
before starting another instance. Use one backend worker: sessions are in memory.

Terminal 1, project root:

```powershell
Set-Location backend
..\.venv\Scripts\python.exe -B -m uvicorn app.research_main:app --host 127.0.0.1 --port 8000 --ws websockets-sansio
```

Wait for **Application startup complete**. Research startup verifies saved
predictions; it can take time. Never bypass a failed reproduction gate.

Terminal 2, project root:

```powershell
Set-Location frontend
npm run build
npm run start
```

Open **http://localhost:3000**. This exact origin is allowed by the default CORS
policy. `127.0.0.1:3000` is a different origin. API default is
`http://127.0.0.1:8000`; any change to `NEXT_PUBLIC_API_BASE_URL` requires rebuilding.
Stop both terminals with Ctrl+C after the demonstration.

Readiness checks:

```powershell
Invoke-RestMethod http://127.0.0.1:8000/api/v1/health
Invoke-RestMethod http://127.0.0.1:8000/api/v1/research/health
```

Production health reports the binary service. Research health reports readiness
for occlusion and verified experimental multiclass. It performs no inference and
does not claim research generalization. The older production-only `app.main:app`
does not include research routes.

## Suggested demonstration sequence

1. **Command Center:** explain that this is Transformer-Based Host-Level DoS
   Detection, using recorded CICEVSE2024 host/kernel/HPC telemetry. No physical
   charging station is connected.
2. **Start Clean Demo:** confirm replacement if asked. This deletes the current
   session, clears received histories/gaps and creates a new idle all-run session
   at 5 observations/sec. Wait for WS connected and press Start.
3. For a shorter, explicit Benign→DoS transition demo, delete that session and
   create one with run IDs **4,6**. A higher requested replay speed shortens the
   demonstration; requested speed is not measured model throughput.
4. **Live Detection / Dataset Replay:** show nine warm-up observations, then the
   first ten-observation prediction. Pause/resume preserves the buffer. A run
   transition resets it. A seek resets histories and pauses; Resume warms a new
   window. Recorded ground truth is metadata, never an input feature.
5. **Telemetry Explorer / Alert Timeline:** select real received features and
   inspect actual backend alerts. Empty alert history means no alerts received;
   it is not proof that the underlying system is benign.
6. **Explainable AI:** pause after a valid prediction, then explain the window.
   These are actual training-median occlusion sensitivities. They are not SHAP,
   causal proof, additive responsibility percentages or a calibrated confidence.
7. **External Binary Window:** download the exact 33-feature template; fill it
   with ten continuous observations of compatible real telemetry. Remove
   metadata explicitly. Check validation, run inference and show threshold 0.5.
   Ground truth is UNKNOWN. If demonstrating a known labeled dataset window,
   identify it honestly as a recorded validation example, not newly collected
   telemetry; any user reference label remains separate.
8. **Experimental Multiclass Window:** use its distinct 96-feature template and
   real compatible observations. Show all four probabilities and the warnings.
   Within-run accuracy 98.47% is not strict unseen-run performance. Novel classes
   are outside this supervised output space and may be assigned a known label.
9. **Model Analytics / Research Findings:** explain protocol-specific results,
   cross-run/domain shift, and the separation of production binary vs experimental
   multiclass. Do not characterize binary test accuracy as universal field accuracy.
10. **System Architecture:** distinguish current replay and external input paths
    from proposed future Linux/eBPF/perf collection. Expand the final limitations
    panel available on every page.
11. End with completion or delete the session. Stop both servers when finished.

Never fill templates with random values for a claimed attack demonstration.
External input must match the feature semantics and sampling assumptions, not
merely the CSV header. The original recorded datasets and saved predictions are
read-only evidence. No dashboard output validates a novel attack family.

## Failure and recovery

| Symptom | Action and meaning |
| --- | --- |
| Backend unavailable | Check the backend terminal/startup completion, port and configured URL. Retained UI values are last known data. |
| Research unavailable / 404 | Run `app.research_main:app`, then use **Retry research connection**. Production-only startup has no research endpoints. |
| Startup numerical mismatch | Stop; investigate artifacts/runtime. Never edit expected predictions or loosen tolerances to pass. |
| CSV invalid | Correct the listed row/column errors. Exactly ten rows, exact named features, numeric finite cells, no extra metadata; maximum 1 MiB. |
| Research log1p-domain rejection | Values are incompatible with the saved training shift. Do not refit preprocessing from the new input. |
| Request timed out | The backend may have completed a mutation. Inspect current session state before retrying; no automatic mutation retry is performed. |
| Reception gap | Replay can continue while disconnected. History contains received events only; the model did not necessarily fail. Start Clean Demo before a formal presentation. |
| No prediction during warm-up | Expected until ten observations are buffered. Run changes, Stop and seek require a new warm-up. |
| XAI stale/playing window | Pause a complete current window and request again. Never attach an old explanation to a new prediction. |
| Resource limit | Delete unused sessions. Limits: 16 sessions, eight subscribers per session, 512 queued events per subscriber. |

## Release checks

Backend (from `backend/`):

```powershell
..\.venv\Scripts\python.exe -B -m unittest tests.test_artifact_contract tests.test_preprocessing tests.test_inference_verification tests.test_api tests.test_replay tests.test_research tests.test_external_inference tests.test_release -v
```

Frontend (backend and built frontend running for integration):

```powershell
node --test --test-concurrency=1 tests/external.test.ts tests/integration.test.ts tests/release.test.ts
npm run lint
npm run build
npm run typecheck
```

Run TypeScript after build completes because Next.js regenerates `.next/types`.
Sequential test files avoid competing paced replays sharing the CPU. See
[PHASE7_VERIFICATION.md](PHASE7_VERIFICATION.md) for evidence and browser status.

## Manual browser acceptance remaining

Browser visual acceptance was not performed in the release environment (the
automation inventory contained no browsers). A human should still check:

- Desktop (~1440 px), tablet (~900 px), mobile (~390 px): navigation, text wrapping,
  tables, cards, charts and accessible keyboard focus.
- Real Start/Pause/Resume/Seek/Clean Demo controls, both CSV upload modes, template
  downloads, optional reference labels and all four research probabilities.
- Backend disconnection/reconnection, research retry, stale-data warnings, and
  session preservation during client-side navigation.

API/WebSocket/HTML tests are not a substitute for those browser interactions.
No cloud deployment, authentication rollout, live collector or hardware connection
is part of this local v1 baseline. Broader field validation is still required.
