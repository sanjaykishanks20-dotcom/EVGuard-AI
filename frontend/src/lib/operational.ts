import { FEATURES, type Alert, type Telemetry } from "./contracts.ts";

export type Feature = typeof FEATURES[number];
export const MAX_SELECTED_FEATURES = 4;
export type FeatureSort = "contract" | "name" | "ascending" | "descending";

// Display conversion only. Missing/non-numeric values remain gaps; this is not
// model preprocessing, imputation, scaling or a substitute for inference.
export function numericTelemetry(value: number | string | null | undefined): number | null {
  if (value == null || (typeof value === "string" && !value.trim())) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export function featureRows(telemetry: Telemetry | null, search: string, sort: FeatureSort) {
  const rows = FEATURES.filter(name => name.toLowerCase().includes(search.toLowerCase()))
    .map(name => ({ name, value: telemetry?.features[name] ?? null }));
  if (sort === "name") rows.sort((a, b) => a.name.localeCompare(b.name));
  if (sort === "ascending" || sort === "descending") rows.sort((a, b) => {
    const av = numericTelemetry(a.value), bv = numericTelemetry(b.value);
    if (av === null) return bv === null ? 0 : 1;
    if (bv === null) return -1;
    return sort === "ascending" ? av - bv : bv - av;
  });
  return rows;
}

export function telemetryPoints(history: Telemetry[], selected: readonly Feature[]) {
  return history.flatMap((event, index) => {
    const previous = history[index - 1];
    const point = { index: event.source_index, run: event.run_id,
      ...Object.fromEntries(selected.map(name => [name, numericTelemetry(event.features[name])])) };
    const boundary = previous && (previous.run_id !== event.run_id || previous.source_index + 1 !== event.source_index);
    return boundary ? [{ index: event.source_index, run: event.run_id,
      ...Object.fromEntries(selected.map(name => [name, null])) }, point] : [point];
  });
}

export function filterAlerts(alerts: Alert[], run: string, minimum: number, limit: number | null) {
  const filtered = alerts.filter(alert => (!run || String(alert.run_id) === run) && alert.dos_probability >= minimum);
  return limit === null ? filtered : filtered.slice(0, limit);
}

export function alertSummary(alerts: Alert[], currentRun: number | null | undefined) {
  return {
    currentRun: currentRun == null ? null : alerts.filter(alert => alert.run_id === currentRun).length,
    maximum: alerts.length ? alerts.reduce((max, alert) => Math.max(max, alert.dos_probability), 0) : null,
    latest: alerts[0] ?? null,
  };
}
