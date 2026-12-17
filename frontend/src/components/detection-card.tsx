"use client";
import { useMonitor } from "@/hooks/use-monitor";
import { Badge, percent } from "./ui";
export function DetectionCard() {
 const { replay: { session, prediction, telemetry }, socket, model } = useMonitor();
 const valid = session?.window_ready && prediction;
 const attack = valid && prediction.prediction_code === 1;
 return <section className={`detection panel ${attack ? "attack" : ""}`}><div className="panel-heading"><h2>Current detection</h2><Badge tone={attack ? "red" : valid ? "green" : "amber"}>{valid ? "WINDOW READY" : "AWAITING WINDOW"}</Badge></div><div className="detection-body"><div><p className="eyebrow">TRANSFORMER-BASED HOST-LEVEL DoS DETECTION</p><h3>{valid ? attack ? "DoS DETECTED" : "NORMAL" : session?.buffer_size ? "Warming up" : "Waiting for replay"}</h3><p className="subtle">{valid ? `Backend classification: ${prediction.prediction} · ${socket === "connected" ? "Latest received prediction" : "Last known prediction · disconnected"}` : "No prediction yet. First prediction requires 10 observations."}</p></div><div className="probability"><strong>{percent(valid ? prediction.dos_probability : undefined)}</strong><span>DoS probability</span></div></div><div className="buffer" aria-label="Temporal window buffer">{Array.from({ length: model?.window_size ?? 10 }, (_, i) => <i key={i} className={i < (session?.buffer_size ?? 0) ? "filled" : ""} />)}</div><div className="detail-row"><span>{session ? `Temporal buffer: ${session.buffer_size} / ${session.required_window_size} observations` : "9 warm-up observations → prediction at observation 10"}</span><span>Threshold <b>{model?.threshold ?? "—"}</b></span><span>Run <b>{session?.current_run_id ?? "—"}</b></span><span>Source index <b>{telemetry?.source_index ?? "—"}</b></span></div></section>;
}
