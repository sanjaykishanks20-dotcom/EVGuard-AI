"""Readiness without inference, private paths or research performance claims."""
from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse

router = APIRouter(prefix="/api/v1/research", tags=["Research readiness"])


@router.get("/health")
async def health(request: Request):
    state = request.app.state
    explanation_ready = getattr(state, "detector", None) is not None and getattr(state, "explanation_gate", None) is not None
    verification = getattr(state, "multiclass_verification", None)
    multiclass_ready = getattr(state, "multiclass_detector", None) is not None and bool(verification and verification.get("classes_exact"))
    ready = explanation_ready and multiclass_ready
    return JSONResponse(status_code=200 if ready else 503, content={
        "status": "ready" if ready else "unavailable", "service": "EVGuard AI research",
        "occlusion_ready": explanation_ready, "multiclass_ready": multiclass_ready,
        "multiclass_experimental": True, "production_detector": "binary_benign_vs_dos",
    })
