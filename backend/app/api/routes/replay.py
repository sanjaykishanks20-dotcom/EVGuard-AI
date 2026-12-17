"""Replay controls delegate to the session service; no ML code in routes."""
from fastapi import APIRouter, Depends, Request
from app.schemas.replay import CreateSession, SessionView, SpeedRequest, SeekRequest, REPLAY_DESCRIPTION
from app.services.replay import ReplayService, ReplayError

router = APIRouter(prefix="/replay", tags=["Dataset Replay"])


def get_replay(request: Request) -> ReplayService:
    service = getattr(request.app.state, "replay_service", None)
    if service is None:
        raise ReplayError(503, "replay_unavailable", "Dataset replay is not initialized.")
    return service


@router.post("/sessions", response_model=SessionView, status_code=201, description=REPLAY_DESCRIPTION)
async def create_session(payload: CreateSession, service: ReplayService = Depends(get_replay)):
    return service.create(payload).view()


@router.get("/sessions/{session_id}", response_model=SessionView)
async def session_status(session_id: str, service: ReplayService = Depends(get_replay)):
    return await service.status(session_id)


@router.post("/sessions/{session_id}/start", response_model=SessionView)
async def start(session_id: str, service: ReplayService = Depends(get_replay)):
    return await service.control(session_id, "start")


@router.post("/sessions/{session_id}/pause", response_model=SessionView)
async def pause(session_id: str, service: ReplayService = Depends(get_replay)):
    return await service.control(session_id, "pause")


@router.post("/sessions/{session_id}/stop", response_model=SessionView)
async def stop(session_id: str, service: ReplayService = Depends(get_replay)):
    return await service.control(session_id, "stop")


@router.post("/sessions/{session_id}/restart", response_model=SessionView)
async def restart(session_id: str, service: ReplayService = Depends(get_replay)):
    return await service.control(session_id, "restart")


@router.post("/sessions/{session_id}/seek", response_model=SessionView)
async def seek(session_id: str, payload: SeekRequest, service: ReplayService = Depends(get_replay)):
    return await service.control(session_id, "seek", payload.source_index)


@router.post("/sessions/{session_id}/speed", response_model=SessionView)
async def speed(session_id: str, payload: SpeedRequest, service: ReplayService = Depends(get_replay)):
    return await service.control(session_id, "speed", payload.observations_per_second)


@router.delete("/sessions/{session_id}", response_model=SessionView)
async def delete(session_id: str, service: ReplayService = Depends(get_replay)):
    return await service.delete(session_id)
