"use client";
import { useMonitor } from "@/hooks/use-monitor";
import { Panel } from "./ui";
const selected = ["cpu-cycles", "instructions", "irq_softirq_exit", "net_netif_rx"];
export function TelemetrySummary() { const { replay: { telemetry } } = useMonitor(); return <Panel title="Host telemetry" subtitle="Latest received observation"><div className="telemetry-list">{selected.map(key => <div key={key}><span className="mono">{key}</span><strong>{telemetry?.features[key] == null ? "—" : String(telemetry.features[key])}</strong></div>)}</div><div className="detail-row"><span>Run {telemetry?.run_id ?? "—"}</span><span>Source {telemetry?.source_index ?? "—"}</span></div><p className="caption">Recorded time: <span className="mono">{telemetry?.recorded_time ?? telemetry?.recorded_time_numeric ?? "Unavailable"}</span></p><p className="caption">Raw recorded event values · no inferred measurement units</p></Panel>; }
