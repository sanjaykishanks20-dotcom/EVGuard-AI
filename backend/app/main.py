"""FastAPI foundation around the locked Phase 1 inference implementation."""
from contextlib import asynccontextmanager
import asyncio
import logging
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.core.api_config import cors_origins
from app.inference.detector import Detector
from app.services.predictions import PredictionService
from app.api.router import router
from app.api.errors import install_error_handlers
from app.services.replay import ReplayDataset, ReplayService
from app.websocket.replay import router as websocket_router

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        detector = Detector()
    except Exception as exc:
        logger.exception("Detector startup failed")
        raise RuntimeError("EVGuard detector initialization failed; application startup aborted") from exc
    app.state.detector = detector
    app.state.prediction_service = PredictionService(detector)
    try:
        dataset = await asyncio.to_thread(ReplayDataset.load)
        app.state.replay_service = ReplayService(dataset, app.state.prediction_service)
        yield
    finally:
        if getattr(app.state, "replay_service", None) is not None:
            await app.state.replay_service.shutdown()
        app.state.replay_service = None
        app.state.prediction_service = None
        app.state.detector = None


def create_app() -> FastAPI:
    application = FastAPI(
        title="EVGuard AI", version="0.3.0", lifespan=lifespan,
        description="Transformer-Based Host-Level DoS Detection. Binary Benign-vs-DoS classification from 10 ordered host/kernel/HPC observations, using 33 required features and threshold 0.5. Recorded CICEVSE2024-derived EVSE host telemetry is replayed to demonstrate the streaming inference pipeline. This is not a live connection to a physical EV charging station.",
    )
    application.state.detector = None
    application.state.prediction_service = None
    application.state.replay_service = None
    application.add_middleware(CORSMiddleware, allow_origins=cors_origins(),
                               allow_credentials=False, allow_methods=["GET", "POST", "DELETE"],
                               allow_headers=["Content-Type"])
    install_error_handlers(application)
    application.include_router(router)
    application.include_router(websocket_router)
    return application


app = create_app()
