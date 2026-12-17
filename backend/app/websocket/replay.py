"""Subscribe to an existing replay, with bounded sends and disconnect cleanup."""
import asyncio
from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from app.core.api_config import cors_origins
from app.schemas.replay import ReplayErrorEvent
from app.services.replay import ReplayError

router = APIRouter()


@router.websocket("/api/v1/replay/ws/{session_id}")
async def replay_socket(websocket: WebSocket, session_id: str):
    origin = websocket.headers.get("origin")
    if origin is not None and origin not in cors_origins():
        await websocket.close(code=1008)
        return
    await websocket.accept()
    service = getattr(websocket.app.state, "replay_service", None)
    try:
        if service is None:
            raise ReplayError(503, "replay_unavailable", "Dataset replay is not initialized.")
        queue = await service.subscribe(session_id)
    except ReplayError as exc:
        await websocket.send_json(ReplayErrorEvent(session_id="unknown", generation=0,
            event_sequence=0, code=exc.code, message=exc.message).model_dump())
        await websocket.close(code=1008)
        return

    async def send_events():
        while True:
            event = await queue.get()
            if event is None:
                await websocket.close(code=1000)
                return
            await asyncio.wait_for(websocket.send_json(event), timeout=5)
            if event.get("code") == "slow_consumer":
                await websocket.close(code=1013)
                return

    async def receive_disconnect():
        # This endpoint is subscription-only. Controls use REST.
        while True:
            message = await websocket.receive()
            if message["type"] == "websocket.disconnect":
                return

    tasks = [asyncio.create_task(send_events()), asyncio.create_task(receive_disconnect())]
    try:
        done, _ = await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
        for task in done:
            await task
    except (WebSocketDisconnect, OSError, asyncio.TimeoutError):
        pass
    finally:
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
        service.connections.unsubscribe(session_id, queue)
