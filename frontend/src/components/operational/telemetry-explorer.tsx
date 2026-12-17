"use client";
import { useState } from "react";
import { useMonitor } from "@/hooks/use-monitor";
import { MAX_SELECTED_FEATURES, type Feature, type FeatureSort } from "@/lib/operational";
import { Metric, Panel } from "../ui";
import { PageStatus } from "./page-status";
import { FeatureTable } from "./feature-table";
import { TelemetryChart } from "./telemetry-chart";

export function TelemetryExplorer() {
  const { replay } = useMonitor();
  const [selected, setSelected] = useState<Feature[]>(["cpu-cycles", "instructions"]);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<FeatureSort>("contract");
  const toggle = (name: Feature) => setSelected(current => current.includes(name)
    ? current.filter(feature => feature !== name)
    : current.length < MAX_SELECTED_FEATURES ? [...current, name] : current);
  const history = replay.telemetryHistory;
  const boundaries = history.flatMap((event, index) => index > 0 && history[index - 1].run_id !== event.run_id
    ? [`${history[index - 1].run_id} → ${event.run_id} at source ${event.source_index}`] : []);
  return <>
    <PageStatus title="Telemetry Explorer" description="Inspect the 33 host/kernel/HPC inputs in recorded replay order." />
    <div className="operational-stack">
      <Panel title="Replay context · metadata" subtitle="Separate from model inputs">
        <div className="metrics">
          <Metric label="Current run" value={replay.telemetry?.run_id ?? "—"} />
          <Metric label="Source observation" value={replay.telemetry?.source_index ?? "—"} />
          <Metric label="Raw row ID" value={replay.telemetry?.raw_row_id ?? "—"} />
          <Metric label="Recorded time" value={replay.telemetry?.recorded_time ?? "—"} />
        </div>
        <p className="caption">Metadata is displayed for replay context and is not passed into the 33-feature production model.</p>
        <p className="caption">Recorded time is shown without inferred units. No scenario or attack subtype is supplied by telemetry events.</p>
        <p className="notice">Run boundaries in retained history: {boundaries.length ? boundaries.join("; ") : "None received in the current history"}. Lines never connect across runs.</p>
      </Panel>
      <Panel title="Selected feature values" subtitle="Latest raw observation">
        <div className="selected-values">{selected.map(name => <div key={name}><span className="mono">{name}</span><strong>{replay.telemetry?.features[name] == null ? "—" : String(replay.telemetry.features[name])}</strong><button aria-label={`Remove ${name}`} onClick={() => toggle(name)}>Remove</button></div>)}</div>
        {!selected.length && <p className="caption">Choose features from the searchable table below.</p>}
      </Panel>
      <TelemetryChart history={history} selected={selected} />
      <FeatureTable telemetry={replay.telemetry} selected={selected} toggle={toggle} search={search} setSearch={setSearch} sort={sort} setSort={setSort} />
    </div>
  </>;
}
