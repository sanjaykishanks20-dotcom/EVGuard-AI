from fastapi import APIRouter
from app.schemas.health import HealthResponse

router = APIRouter()


@router.get("/health", response_model=HealthResponse, tags=["Health"])
def health():
    """Process liveness only. Does not run inference; use /model for readiness."""
    return HealthResponse()
