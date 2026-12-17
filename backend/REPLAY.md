# Phase 3: recorded dataset replay

**Recorded CICEVSE2024-derived EVSE host telemetry is replayed to demonstrate
the streaming inference pipeline. This is not a live connection to a physical
EV charging station.** Replay statuses and events use `mode: "dataset_replay"`.

## Architecture and run safety

Startup reads `data/cleaned/binary_dos_benign_with_runs.csv` once. Each session
owns its cursor, rolling buffer, state, speed, counters, lock and clock task.
Sessions share the existing prediction service and its startup-loaded detector.
CPU preprocessing/inference runs through `asyncio.to_thread`; the shared prediction
service serializes model access. REST handlers contain no ML or replay logic.

Each advancement emits one observation. Only the exact 33 telemetry fields reach
preprocessing. Targets, Label, Attack, Scenario, run/row IDs and time never enter
the model. Inference uses a genuine single `(1, 10, 33)` window, without artificial
batching, rounding or substitution of saved predictions.

On a run change the buffer clears. Observations 1–9 warm up; observation 10
produces the first prediction, then stride 1 applies. New sessions, restart,
seek and stop clear context. Pause preserves context for resume. Source order is
unchanged; optional run filters retain original CSV ordering.

## Controls

Base: `http://127.0.0.1:8000/api/v1/replay`

| Method/path | Behavior |
| --- | --- |
| POST `/sessions` | Create idle session; `{}` uses defaults |
| GET `/sessions/{id}` | Status, next source index, run, counters, speed and warm-up progress |
| POST `/sessions/{id}/start` | Start/resume idle, paused or stopped; already playing is idempotent |
| POST `/sessions/{id}/pause` | Pause playing session; repeated pause is idempotent |
| POST `/sessions/{id}/stop` | Stop at current cursor and clear context |
| POST `/sessions/{id}/restart` | Reset cursor/counters/buffer; return to idle |
| POST `/sessions/{id}/seek` | `{"source_index": N}`; pause at an original CSV position, reset context/counters |
| POST `/sessions/{id}/speed` | `{"observations_per_second": 10.0}` |
| DELETE `/sessions/{id}` | Stop task, close subscribers and remove session |

Creation accepts `observations_per_second` (default 5) and optional `run_ids`.
Unknown/repeated run IDs are rejected. `source_index` means zero-based original
CSV position, not `raw_row_id`. Seek must target a row in the selected runs.

States: idle, playing, paused, stopped, completed. Completed sessions must restart
or seek before starting. Invalid transitions return 409, unknown sessions 404,
invalid input 422 and resource limits 429. Restart/seek increment `generation`;
event sequence numbers continue increasing across generations.

Speed is bounded to **0.5–100 observations/second**. A `1/speed` delay follows each
row's processing, so actual throughput can be lower. This is demonstration pacing,
not recorded physical timing. Original timestamps are passed through unchanged.

## WebSocket

`ws://127.0.0.1:8000/api/v1/replay/ws/{session_id}`

The first event is a current status snapshot. Following events are ordered.
Controls use REST; the socket only subscribes. Completion/stop leave the connection
available for restart. Unknown sessions receive a sanitized error then close 1008.

**Replay continues without subscribers.** Disconnect/reconnect does not alter the
cursor. Reconnection receives current status and future events only; missed events
are not retained. Connect before starting to see every observation, or explicitly
pause before disconnecting.

Each subscriber has a bounded 512-event queue. Slow consumers receive an explicit
`slow_consumer` error and close 1013 rather than silently dropping events. Sends
time out after five seconds. Disconnects remove subscriptions. Deletion and
shutdown clean up sessions/tasks. Limits: 16 sessions, 8 subscribers/session.
Delete unused sessions; there is no database or persistence.

Run **one Uvicorn worker** because sessions are process-local. Browser WebSocket
origins must be in `EVGUARD_CORS_ORIGINS` (default `http://localhost:3000`). Local
origin-less Python clients are permitted. This local demo has no authentication.

## Event schemas

Every event has `event_type`, `session_id`, `mode`, `generation`, `event_sequence`.
The initial subscription snapshot carries the current sequence number.

| Type | Fields/purpose |
| --- | --- |
| `replay_status` | Session state, dataset description, cursor/next index, run, speed, counters and buffer progress |
| `telemetry` | Original source index, run ID, raw row ID, recorded time/time_numeric, 33 features, buffer_size, required_window_size=10, window_ready |
| `prediction` | Run, ordered window_source_indices, window-end source/raw IDs, recorded time, model prediction/code, full dos_probability, threshold=0.5 |
| `alert` | Same prediction/window fields; only emitted for prediction_code=1 |
| `replay_complete` | Final status/counters after last row and its prediction/alert |
| `error` | Sanitized code/message, without internal paths or stack traces |

Prediction/alert events carry `recorded_ground_truth` and
`recorded_ground_truth_code`, taken from the final observation's recorded target.
These are distinct from model `prediction` and `prediction_code`. No attack subtype
is inferred. Probability is sigmoid output, not calibrated confidence. Recorded
time/row IDs come from the source; UUID, generation, source index and event sequence
are explicitly application metadata.

## Local demonstration

From the workspace root:

```powershell
Push-Location backend
..\.venv\Scripts\python.exe -B -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --ws websockets-sansio
```

In another PowerShell terminal:

```powershell
$base = 'http://127.0.0.1:8000/api/v1/replay/sessions'
$session = Invoke-RestMethod -Method Post -Uri $base -ContentType 'application/json' -Body '{"run_ids":[4,6],"observations_per_second":10.0}'
$session.session_id
```

Connect from a Python console using the project `.venv` before starting replay:

```python
from websockets.sync.client import connect
with connect('ws://127.0.0.1:8000/api/v1/replay/ws/PASTE_SESSION_ID') as ws:
    for message in ws:
        print(message)
```

Then use the PowerShell control terminal:

```powershell
Invoke-RestMethod -Method Post -Uri "$base/$($session.session_id)/start"
Invoke-RestMethod -Method Post -Uri "$base/$($session.session_id)/pause"
Invoke-RestMethod -Method Post -Uri "$base/$($session.session_id)/start"
Invoke-RestMethod -Method Post -Uri "$base/$($session.session_id)/stop"
Invoke-RestMethod -Method Delete -Uri "$base/$($session.session_id)"
```

## Separate verification gates

**Phase 1:** original all-window reproduction still requires max/mean probability
difference **0.0** against saved predictions. This test is unchanged.

**Phase 3:** replay ordering, inputs, logits, labels and classes must be exact.
Replay probabilities must exactly equal independent single-window detector calls.
Against saved full-batch values, the current verified runtime permits at most
**2 float32 ULPs** (representable-float steps), isolated to CPU scalar/vectorized
sigmoid rounding. Larger differences fail. The number of differing probabilities
is reported, not hard-coded. No rounding or runtime-setting changes hide differences.

Run from `backend/`, stopping on any failed gate:

```powershell
..\.venv\Scripts\python.exe -B -m unittest tests.test_artifact_contract tests.test_preprocessing tests.test_inference_verification -v
..\.venv\Scripts\python.exe -B -m unittest tests.test_api -v
..\.venv\Scripts\python.exe -B -m unittest tests.test_replay -v
```

Numerical tests advance the same production per-row method without clock delays.
They still execute preprocessing and genuine single-window inference. WebSocket
tests exercise the actual paced runner. Tests cover metadata exclusion, run
boundaries, controls, session independence, completion, errors and checkpoint reuse.

References: [FastAPI WebSockets](https://fastapi.tiangolo.com/advanced/websockets/),
[Python asyncio tasks](https://docs.python.org/3.11/library/asyncio-task.html).
