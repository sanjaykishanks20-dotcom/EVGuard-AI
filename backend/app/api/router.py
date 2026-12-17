from fastapi import APIRouter
from app.api.routes import health, model, predictions, replay

router = APIRouter(prefix="/api/v1")
router.include_router(health.router)
router.include_router(model.router)
router.include_router(predictions.router)
router.include_router(replay.router)
