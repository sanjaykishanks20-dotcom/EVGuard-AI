import { parseEvent, type ReplayEvent, type SocketState } from "./contracts.ts";
import { websocketUrl } from "./config.ts";

export function connectReplay(id: string, onEvent: (event: ReplayEvent) => void,
  onState: (state: SocketState) => void, onError: (message: string) => void) {
  let socket: WebSocket | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  let attempt = 0;
  let terminal = false;
  function open() {
    if (stopped) return;
    onState(attempt ? "reconnecting" : "connecting");
    try { socket = new WebSocket(websocketUrl(id)); }
    catch { onError("Cannot open replay connection. Check the backend URL."); onState("disconnected"); return; }
    const current = socket;
    current.onopen = () => { if (!stopped && current === socket) { attempt = 0; onState("connected"); } };
    current.onmessage = message => {
      if (stopped || current !== socket) return;
      try {
        const event = parseEvent(String(message.data));
        if (event.event_type === "error" && ["session_not_found", "subscriber_limit", "replay_unavailable"].includes(event.code)) terminal = true;
        onEvent(event);
      } catch { onError("Malformed replay event ignored. The displayed stream may be incomplete."); }
    };
    current.onerror = () => { if (!stopped) onError("Replay connection interrupted. Checking for reconnection…"); };
    current.onclose = close => {
      if (stopped || current !== socket) return;
      if (terminal || close.code === 1008 || close.code === 1000) { onState("disconnected"); return; }
      onState("reconnecting");
      timer = setTimeout(open, Math.min(1000 * 2 ** attempt++, 10000));
    };
  }
  open();
  return () => { stopped = true; clearTimeout(timer); if (socket) { socket.onclose = null; socket.onmessage = null; socket.onerror = null; socket.close(); socket = null; } };
}
