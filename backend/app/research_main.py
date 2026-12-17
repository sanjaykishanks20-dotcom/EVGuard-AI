"""Optional composition entrypoint; existing production app factory stays unchanged."""
import asyncio
from contextlib import asynccontextmanager
from app.main import create_app
from app.research.routes import router
from app.research.multiclass_routes import router as multiclass_router
from app.research.multiclass_inference import MulticlassDetector
from app.research.multiclass_verification import verify
from app.research.health import router as health_router
from app.research.final_phase import router as final_phase_router
from app.research.evidence import router as evidence_router


def create_research_app():
    application = create_app()
    application.state.multiclass_detector = None
    application.state.multiclass_verification = None
    production_lifespan = application.router.lifespan_context

    @asynccontextmanager
    async def research_lifespan(app):
        async with production_lifespan(app):
            try:
                detector = await asyncio.to_thread(MulticlassDetector)
                # Fail startup closed if authoritative reproduction no longer passes.
                app.state.multiclass_verification = await asyncio.to_thread(verify, detector)
                app.state.multiclass_detector = detector
                yield
            finally:
                app.state.multiclass_detector = None
                app.state.multiclass_verification = None

    application.router.lifespan_context = research_lifespan
    application.state.explanation_gate = asyncio.Lock()
    application.include_router(router)
    application.include_router(multiclass_router)
    application.include_router(health_router)
    application.include_router(final_phase_router)
    application.include_router(evidence_router)
    return application


app = create_research_app()
