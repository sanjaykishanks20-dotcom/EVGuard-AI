# Final-phase saved research evidence

From `backend/`, run the existing research composition with your project Python environment:

```powershell
python -m uvicorn app.research_main:app --host 127.0.0.1 --port 8001
```

The dashboard's final-phase client defaults to port 8001. Override it using
`NEXT_PUBLIC_RESEARCH_API_BASE_URL` before building the frontend if needed.
The existing `NEXT_PUBLIC_API_BASE_URL` continues to control operational calls.
Operational occlusion still requires the existing research composition serving
the same replay session; final-phase artifacts do not depend on a replay session.

Read-only routes:

- `GET /api/v1/research/final-phase/robustness`
- `GET /api/v1/research/final-phase/xai/local`
- `GET /api/v1/research/final-phase/xai/global`
- `GET /api/v1/research/final-phase/images/local`
- `GET /api/v1/research/final-phase/images/global`

CSV data is read from `notebooks/results/final_phase/` on each request. Images
are served through a fixed allowlist. Missing or invalid evidence returns 503;
there is no fabricated fallback. These routes never execute a model or notebook.
The research entrypoint retains its existing model verification at startup.

Explainable AI preserves operational training-median occlusion and adds local
and global Integrated Gradients research controls. Local evidence explicitly
represents one saved held-out DoS window, not the selected replay window.
Research Findings adds Gaussian/FGSM summaries, three charts, methodological
limits, and the paper-inspired adaptation description.

All metric values and rankings come from CSVs. Experiment metadata (1,359 test
windows, 217 global DoS windows, 10 observations, 33 features, zero standardized
baseline) is declared once in the backend because it is not encoded in the CSVs.

Verification:

```powershell
# backend/
python -m unittest discover -s tests -v
# frontend/, with research API and production frontend server running
$env:NEXT_PUBLIC_API_BASE_URL='http://127.0.0.1:8001'
npm test
npm run typecheck
npm run lint
npm run build
```

The existing frontend release tests require `http://localhost:3000` and existing
research/operational APIs on the same configured test base URL. This test setting
does not change the production URL default. Installed Starlette versions that
require `httpx2` need that test-only dependency in the Python environment.
