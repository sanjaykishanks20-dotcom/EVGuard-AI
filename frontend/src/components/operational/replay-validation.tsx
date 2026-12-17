"use client";
import { useMonitor } from "@/hooks/use-monitor";
import { Badge, Metric, Panel } from "../ui";
import { replayValidation } from "@/lib/replay-validation";

export function ReplayValidation() {
  const { replay } = useMonitor();
  const { session } = replay;
  const { transition, previous, next, valid } = replayValidation(replay);
  return <Panel title="Replay validation" subtitle="Dataset ground truth · replay-only metadata">
    <div className="metrics"><Metric label="Prediction" value={valid?.prediction ?? "Warming up / unavailable"} /><Metric label="Dataset ground truth" value={valid?.recorded_ground_truth ?? "Awaiting prediction metadata"} /><Metric label="Prediction match" value={valid ? (valid.prediction_code === valid.recorded_ground_truth_code ? "✓ Correct" : "✕ Mismatch") : "Unavailable"} /></div>
    {transition && <div className="notice" role="status"><Badge tone="amber">RUN TRANSITION</Badge><h3>Run {transition.from} → Run {transition.to}</h3><p>Dataset ground truth: {previous?.recorded_ground_truth ?? "Not received"} → {next?.recorded_ground_truth ?? "Awaiting prediction metadata"}</p><p>Temporal buffer reset. First received observation in this run: {transition.buffer} / 10. Current buffer: {session?.buffer_size ?? "Unavailable"} / 10.</p>{transition.buffer > 1 && <p>Earlier warm-up events were not received; no missing values are reconstructed.</p>}</div>}
    <p className="caption">Dataset ground truth is displayed for replay validation and is not used by the 33-feature production model.</p>
    <p className="caption">Transitions use retained telemetry and prediction events only. Ground truth becomes available with a complete prediction window; missing event metadata stays unavailable.</p>
  </Panel>;
}
