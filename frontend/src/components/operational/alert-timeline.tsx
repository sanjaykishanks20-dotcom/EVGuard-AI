"use client";
import { useState } from "react";
import { useMonitor } from "@/hooks/use-monitor";
import { alertSummary, filterAlerts } from "@/lib/operational";
import { Badge, Metric, Panel, percent } from "../ui";
import { PageStatus } from "./page-status";

export function AlertTimeline() {
  const { replay } = useMonitor();
  const [run, setRun] = useState("");
  const [minimum, setMinimum] = useState("0");
  const [scope, setScope] = useState("all");
  const [page, setPage] = useState(0);
  const [expanded, setExpanded] = useState<number | null>(null);
  const minimumValue = Number(minimum);
  const invalid = !minimum.trim() || !Number.isFinite(minimumValue) || minimumValue < 0 || minimumValue > 100;
  const alerts = invalid ? [] : filterAlerts(replay.alerts, run, minimumValue / 100, scope === "latest" ? 30 : null);
  const maxPage = Math.max(0, Math.ceil(alerts.length / 50) - 1);
  const safePage = Math.min(page, maxPage);
  const rows = alerts.slice(safePage * 50, (safePage + 1) * 50);
  const summary = alertSummary(replay.alerts, replay.session?.current_run_id);
  const runs = Array.from(new Set(replay.alerts.map(alert => alert.run_id))).sort((a, b) => a - b);
  const filterChanged = () => { setPage(0); setExpanded(null); };
  return <>
    <PageStatus title="Alert Timeline" description="Inspect actual backend alert events from the current replay session." />
    <div className="operational-stack">
      <Panel title="Received alert summary" subtitle="Current session generation · not affected by filters">
        <div className="metrics">
          <Metric label="Total received alerts" value={replay.session ? replay.alertCount : "—"} />
          <Metric label="Alerts in current run" value={summary.currentRun ?? "—"} detail="Retained events" />
          <Metric label="Maximum DoS probability" value={percent(summary.maximum ?? undefined)} detail="Retained events" />
          <Metric label="Most recent event" value={summary.latest ? `#${summary.latest.event_sequence}` : "—"} />
        </div>
        <p className="caption">Alerts remain after completion. Restart, seek, deletion or a new session clears this generation’s history. Only backend alert events enter this list.</p>
        {replay.alertCount > replay.alerts.length && <p className="notice">History limit reached: showing {replay.alerts.length} of {replay.alertCount} received alerts. Per-run counts and maximum use retained events only.</p>}
      </Panel>
      <Panel title="Attack alert timeline" subtitle="Newest first · 50 rows per page">
        <div className="filter-bar">
          <label className="field-label">Run<select value={run} onChange={event => { setRun(event.target.value); filterChanged(); }}><option value="">All received runs</option>{run && !runs.includes(Number(run)) && <option value={run}>Run {run} · no retained alerts</option>}{runs.map(id => <option key={id} value={id}>Run {id}</option>)}</select></label>
          <label className="field-label">Minimum DoS probability (%)<input type="number" min="0" max="100" step="0.1" value={minimum} onChange={event => { setMinimum(event.target.value); filterChanged(); }} /></label>
          <label className="field-label">History<select value={scope} onChange={event => { setScope(event.target.value); filterChanged(); }}><option value="all">All retained alerts</option><option value="latest">Latest 30 matching alerts</option></select></label>
          <button onClick={() => { setRun(""); setMinimum("0"); setScope("all"); filterChanged(); }}>Reset filters</button>
        </div>
        <p className="caption mono">Session: {replay.session?.session_id ?? "No session"}. Histories are scoped to this session; no cross-session archive is available.</p>
        {invalid && <p role="alert" className="error-text">Minimum probability must be between 0 and 100%.</p>}
        <div className="table-wrap"><table><thead><tr><th>Event</th><th>Run / window end</th><th>Class</th><th>DoS probability</th><th>Recorded time</th><th>Details</th></tr></thead>
          <tbody>{rows.map(alert => <tr key={`${alert.generation}-${alert.event_sequence}`}>
            <td>#{alert.event_sequence}</td><td>{alert.run_id} / {alert.window_end_source_index}</td>
            <td><Badge tone="red">{alert.prediction === "DoS" ? "DoS Detected" : alert.prediction}</Badge></td><td className="mono" title={String(alert.dos_probability)}>{percent(alert.dos_probability)}</td><td>{alert.recorded_time ?? "Unavailable"}</td>
            <td><button aria-expanded={expanded === alert.event_sequence} onClick={() => setExpanded(expanded === alert.event_sequence ? null : alert.event_sequence)}>Inspect #{alert.event_sequence}</button></td>
          </tr>)}</tbody>
        </table></div>
        {!rows.length && <div className="empty compact"><strong>{replay.alerts.length ? "No alerts match these filters." : "No attack alerts received for this replay yet."}</strong></div>}
        {rows.some(alert => alert.event_sequence === expanded) && <div className="alert-detail"><h3>Exact received alert payload</h3><pre>{JSON.stringify(rows.find(alert => alert.event_sequence === expanded), null, 2)}</pre></div>}
        <div className="pagination"><span>{alerts.length} matching alerts · page {safePage + 1} / {maxPage + 1}</span><button disabled={safePage === 0} onClick={() => { setPage(safePage - 1); setExpanded(null); }}>Previous</button><button disabled={safePage >= maxPage} onClick={() => { setPage(safePage + 1); setExpanded(null); }}>Next</button></div>
      </Panel>
    </div>
  </>;
}
