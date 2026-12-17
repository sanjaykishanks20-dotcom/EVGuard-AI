"use client";
import { createContext, useCallback, useContext, useEffect, useReducer, useRef, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { healthSchema, modelSchema, type ModelInfo, type SocketState } from "@/lib/contracts";
import { replayClient, type Control } from "@/lib/replay-client";
import { connectReplay } from "@/lib/socket";
import { initialReplay, replayReducer } from "@/lib/replay-state";
import { startCleanDemo } from "@/lib/clean-demo";

function useMonitorState() {
  const [replay, dispatch] = useReducer(replayReducer, initialReplay);
  const [backend, setBackend] = useState<"checking" | "connected" | "unavailable">("checking");
  const [model, setModel] = useState<ModelInfo | null>(null);
  const [socket, setSocket] = useState<SocketState>("idle");
  const [busy, setBusy] = useState(false);
  const [reconnectVersion, setReconnectVersion] = useState(0);
  const busyRef = useRef(false);
  const stopSocket = useRef<(() => void) | null>(null);
  const restored = useRef(false);
  const id = replay.session?.session_id;

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    async function check() {
      try {
        await api("/api/v1/health", healthSchema);
        if (cancelled) return;
        setBackend("connected");
        try { const info = await api("/api/v1/model", modelSchema); if (!cancelled) setModel(info); }
        catch { if (!cancelled) setModel(null); }
        if (cancelled) return;
        if (!restored.current) {
          restored.current = true;
          const stored = sessionStorage.getItem("evguard-session");
          if (stored) {
            try { const session = await replayClient.status(stored); if (!cancelled) dispatch({ type: "session", session }); }
            catch (error) { if (error instanceof ApiError && error.status === 404) sessionStorage.removeItem("evguard-session"); }
          }
        }
      } catch { if (!cancelled) { setBackend("unavailable"); setModel(null); } }
      finally { if (!cancelled) timer = setTimeout(check, 5000); }
    }
    void check();
    return () => { cancelled = true; clearTimeout(timer); };
  }, []);

  useEffect(() => {
    if (!id) return;
    let active = true;
    stopSocket.current = connectReplay(id, event => {
      if (active) dispatch({ type: "event", event });
    }, status => {
      if (!active) return;
      setSocket(status);
      if (status === "reconnecting" || status === "disconnected") dispatch({ type: "gap" });
    }, message => { if (active) { dispatch({ type: "error", message }); dispatch({ type: "gap" }); } });
    return () => { active = false; stopSocket.current?.(); stopSocket.current = null; };
  }, [id, reconnectVersion]);

  // REST reconciles cursor/totals after dropped connections; it never invents
  // missing predictions, alerts, telemetry or received-class counts.
  useEffect(() => {
    if (!id) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      try { const session = await replayClient.status(id!); if (active) dispatch({ type: "session", session }); }
      catch (error) {
        if (active && error instanceof ApiError && error.status === 404) {
          sessionStorage.removeItem("evguard-session"); dispatch({ type: "clear" });
          dispatch({ type: "error", message: "Replay session no longer exists. Create a new session." }); setSocket("idle");
          return;
        }
      }
      if (active) timer = setTimeout(refresh, 2000);
    }
    timer = setTimeout(refresh, 2000);
    return () => { active = false; clearTimeout(timer); };
  }, [id]);

  const run = useCallback(async (operation: () => Promise<void>) => {
    if (busyRef.current) return;
    busyRef.current = true; setBusy(true); dispatch({ type: "error", message: null });
    try { await operation(); }
    catch (error) { dispatch({ type: "error", message: error instanceof Error ? error.message : "Request failed. Please try again." }); }
    finally { busyRef.current = false; setBusy(false); }
  }, []);
  const create = (speed: number, runs?: number[]) => run(async () => {
    const session = await replayClient.create(speed, runs);
    sessionStorage.setItem("evguard-session", session.session_id);
    dispatch({ type: "session", session });
  });
  const control = (action: Control) => run(async () => {
    if (!id) return;
    dispatch({ type: "session", session: await replayClient.control(id, action) });
  });
  const speed = (value: number) => run(async () => {
    if (id) dispatch({ type: "session", session: await replayClient.speed(id, value) });
  });
  const remove = () => run(async () => {
    if (!id) return;
    await replayClient.delete(id);
    stopSocket.current?.(); sessionStorage.removeItem("evguard-session");
    dispatch({ type: "clear" }); setSocket("idle");
  });
  const seek = (sourceIndex: number) => run(async () => {
    if (id) dispatch({ type: "session", session: await replayClient.seek(id, sourceIndex) });
  });
  const cleanDemo = () => run(async () => {
    const session = await startCleanDemo(id, () => {
      stopSocket.current?.(); sessionStorage.removeItem("evguard-session");
      dispatch({ type: "clear" }); setSocket("idle");
    });
    sessionStorage.setItem("evguard-session", session.session_id);
    dispatch({ type: "session", session });
  });
  return { replay, backend, model, socket, busy, create, control, speed, remove, seek, cleanDemo,
    reconnect: () => { dispatch({ type: "gap" }); setReconnectVersion(value => value + 1); },
    dismissError: () => dispatch({ type: "error", message: null }) };
}
type Monitor = ReturnType<typeof useMonitorState>;
const MonitorContext = createContext<Monitor | null>(null);
export function MonitorProvider({ children }: { children: React.ReactNode }) {
  const value = useMonitorState();
  return <MonitorContext.Provider value={value}>{children}</MonitorContext.Provider>;
}
export function useMonitor(): Monitor {
  const context = useContext(MonitorContext);
  if (!context) throw new Error("MonitorProvider is required");
  return context;
}
