# Phase 2: FastAPI foundation

The four verified inference implementation files are unchanged. Lifespan creates
one detector per application process; routes reuse it. Startup failure aborts
the application. Phase 3 adds recorded replay and WebSockets; see [REPLAY.md](REPLAY.md).
The original production entrypoint remains unchanged. The frontend and optional research services are documented in [RESEARCH.md](RESEARCH.md); no physical live EVSE service is implemented. Use one Uvicorn
worker for one model instance and shared in-memory replay sessions.

## Run locally

From the workspace root in PowerShell:

```powershell
Push-Location backend
..\.venv\Scripts\python.exe -B -m uvicorn app.main:app --host 127.0.0.1 --port 8000
# Stop with Ctrl+C, then Pop-Location.
```

Swagger UI: http://127.0.0.1:8000/docs

| Endpoint | Purpose |
| --- | --- |
| GET /api/v1/health | Lightweight liveness, mode `inference-ready`; no inference |
| GET /api/v1/model | Loaded binary model metadata/readiness; no internal paths |
| POST /api/v1/predict | One complete raw host telemetry window |

Request body: `{"observations": [10 observation objects]}`. Each object must
contain exactly the 33 required feature keys displayed in OpenAPI, including
case-sensitive hyphenated aliases. Extra fields (including target and run_id)
are rejected. The caller is responsible for continuous source ordering.

Values may be numbers, numeric strings, non-numeric strings or null. Present
unparseable/missing values use saved training medians. Missing keys are errors.
Booleans, objects, arrays and unrecoverable non-finite values are rejected.
Preprocessing and inference delegate to Phase 1; no scaler or median is fitted.

Responses contain `prediction`, `prediction_code`, `dos_probability`,
`threshold` (0.5), and `window_size` (10). Probability is the full float32 sigmoid
output serialized as a JSON number, not a calibrated confidence score. A
single-window call need not be bit-identical to a differently batched evaluation;
the unchanged Phase 1 gate verifies the original all-test-windows batch exactly.

Errors use `{"error": {"code": "...", "message": "...", "issues": []}}`:
422 for schema/unusable telemetry, 503 for unavailable detector, 500 for unexpected
failure. HTTP responses omit exception strings, raw input values and internal paths.
Details of unexpected failures remain in server logs.

CORS defaults to `http://localhost:3000` only. Extend via the comma-separated
`EVGUARD_CORS_ORIGINS` environment variable; wildcard origins are rejected.
Credentials are disabled; allowed methods are GET/POST/DELETE. CORS is not authentication.

## Verification order

From `backend/`:

```powershell
..\.venv\Scripts\python.exe -B -m unittest tests.test_artifact_contract tests.test_preprocessing tests.test_inference_verification -v
# Continue only if the exact gate passes with max=0.0 and mean=0.0.
..\.venv\Scripts\python.exe -B -m unittest tests.test_api -v
```

API tests use real held-out windows, lifespan initialization, median recovery,
error sanitization, model reuse, CORS and OpenAPI. No fabricated telemetry is used
for positive prediction tests. Tests deliberately inject failures for error cases.

Dependencies: FastAPI, Pydantic and Uvicorn; httpx is a test extra. The existing
ML pins remain unchanged. API lifespan and testing follow the official
[FastAPI lifespan](https://fastapi.tiangolo.com/advanced/events/) and
[testing](https://fastapi.tiangolo.com/tutorial/testing/) documentation; request
models use [Pydantic strict schemas](https://docs.pydantic.dev/latest/concepts/models/).

Phase 6.5 external binary CSV input reuses this existing `/api/v1/predict` endpoint without changes. The optional research entrypoint adds isolated multiclass contract/prediction routes; see [RESEARCH.md](RESEARCH.md).

Phase 7 adds read-only `GET /api/v1/research/health` in the research entrypoint. See [RESEARCH.md](RESEARCH.md) for readiness semantics and corrected research validation errors. Production inference routes and contracts remain unchanged.
