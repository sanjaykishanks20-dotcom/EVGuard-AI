"use client";
import { useMonitor } from "@/hooks/use-monitor";
import { Badge } from "../ui";

export function PageStatus({ title, description }: { title: string; description: string }) {
  const { replay, backend, socket, dismissError } = useMonitor();
  return <>
    <div className="page-heading">
      <div><p className="eyebrow">OPERATIONS / DATASET REPLAY</p><span className="sr-only">{title}</span><p>{description}</p></div>
      <Badge tone="amber">DATASET REPLAY</Badge>
    </div>
    {backend === "unavailable" && <div role="alert" className="error-banner">Backend unavailable. Any retained events are last known data.</div>}
    {replay.error && <div role="alert" className="error-banner">{replay.error}<button onClick={dismissError}>Dismiss</button></div>}
    {replay.session && <div className="operational-status">
      <Badge tone={replay.session.status === "playing" ? "green" : "muted"}>{replay.session.status}</Badge>
      <span>Run {replay.session.current_run_id ?? "—"}</span>
      <span>Cursor {replay.session.cursor} / {replay.session.total_observations}</span>
      <span>{replay.session.observations_per_second} obs / sec requested</span>
      <span className="mono">Session {replay.session.session_id}</span>
    </div>}
    {replay.session && socket !== "connected" && <p className="notice">Stream {socket}. Retained events may be stale; replay can continue without this page.</p>}
    {replay.incomplete && <p className="notice">Reception gap detected. Histories and class counts contain only received events; missing events are not backfilled. Backend replay continues while disconnected; the model did not necessarily fail. Use Start Clean Demo in replay controls to begin a fresh demonstration.</p>}
  </>;
}
