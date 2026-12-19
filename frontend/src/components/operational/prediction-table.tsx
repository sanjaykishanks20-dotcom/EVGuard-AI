"use client";
import { useMonitor } from "@/hooks/use-monitor";
import { Badge, Panel, percent } from "../ui";

export function PredictionTable() {
  const { replay } = useMonitor();
  const predictions = replay.history.slice(-50).reverse();
  return <Panel title="Recent predictions" subtitle="Latest 50 received windows">
    <div className="table-wrap"><table>
      <thead><tr><th>Event</th><th>Run</th><th>Source window</th><th>DoS probability</th><th>Prediction</th><th>Dataset ground truth</th></tr></thead>
      <tbody>{predictions.map(event => <tr key={`${event.generation}-${event.event_sequence}`}>
        <td>#{event.event_sequence}</td><td>{event.run_id}</td>
        <td>{event.window_source_indices[0]}–{event.window_end_source_index}</td>
        <td className="mono" title={String(event.dos_probability)}>{percent(event.dos_probability)}</td>
        <td><Badge tone={event.prediction_code ? "red" : "green"}>{event.prediction_code ? "DoS Detected" : "Benign"}</Badge></td>
        <td>{event.recorded_ground_truth}</td>
      </tr>)}</tbody>
    </table></div>
    {!predictions.length && <div className="empty compact"><strong>No prediction yet</strong><p>Waiting for temporal window. Observations 1–9 warm up the detector.</p></div>}
    <p className="caption">Dataset ground truth is the recorded target at the window end, supplied by the backend. It is separate from the model prediction.</p>
  </Panel>;
}
