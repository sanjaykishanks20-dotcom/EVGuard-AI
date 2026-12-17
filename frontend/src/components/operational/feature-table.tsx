"use client";
import type { Telemetry } from "@/lib/contracts";
import { featureRows, MAX_SELECTED_FEATURES, type Feature, type FeatureSort } from "@/lib/operational";
import { Panel } from "../ui";

interface Props {
  telemetry: Telemetry | null; selected: Feature[]; toggle: (feature: Feature) => void;
  search: string; setSearch: (value: string) => void; sort: FeatureSort; setSort: (value: FeatureSort) => void;
}
export function FeatureTable({ telemetry, selected, toggle, search, setSearch, sort, setSort }: Props) {
  const rows = featureRows(telemetry, search, sort);
  return <Panel title="Production input features" subtitle={`${selected.length} / ${MAX_SELECTED_FEATURES} selected for chart`}>
    <div className="filter-bar">
      <label className="field-label">Search exact feature names<input aria-label="Search features" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search 33 features…" /></label>
      <label className="field-label">Sort<select value={sort} onChange={event => setSort(event.target.value as FeatureSort)}><option value="contract">Model contract order</option><option value="name">Name A–Z</option><option value="ascending">Numeric value ↑</option><option value="descending">Numeric value ↓</option></select></label>
    </div>
    <p className="caption">Select up to four features. Sorting changes this display only; the model feature order is unchanged. Non-numeric values sort last.</p>
    <div className="table-wrap feature-table"><table><thead><tr><th>Chart</th><th>Exact feature name</th><th>Latest raw value</th></tr></thead>
      <tbody>{rows.map(row => <tr key={row.name}>
        <td><input type="checkbox" aria-label={`Chart ${row.name}`} checked={selected.includes(row.name)} disabled={!selected.includes(row.name) && selected.length >= MAX_SELECTED_FEATURES} onChange={() => toggle(row.name)} /></td>
        <td className="mono"><label>{row.name}</label></td><td className="mono">{row.value === null ? "—" : String(row.value)}</td>
      </tr>)}</tbody>
    </table></div>
    {!rows.length && <p className="empty compact">No matching features.</p>}
  </Panel>;
}
