import { Badge } from "../ui";

export function ResearchHeading({ title, description, experimental = false }: { title: string; description: string; experimental?: boolean }) {
  return <div className="page-heading"><div><p className="eyebrow">RESEARCH & INTELLIGENCE</p><span className="sr-only">{title}</span><p>{description}</p></div><Badge tone="amber">{experimental ? "EXPERIMENTAL / NOT PRODUCTION DETECTOR" : "DATASET REPLAY FRAMEWORK"}</Badge></div>;
}
export function Source({ path, detail }: { path: string; detail?: string }) {
  return <p className="caption source-note">Source: <code>{path}</code>{detail && <> · {detail}</>}</p>;
}
export function Matrix({ values, labels }: { values: number[][]; labels: string[] }) {
  const maximum = Math.max(...values.flat());
  return <div className="table-wrap"><table className="confusion-matrix"><caption>Rows = actual class · columns = predicted class</caption><thead><tr><th>Actual / predicted</th>{labels.map(label => <th key={label}>{label}</th>)}</tr></thead><tbody>{values.map((row, i) => <tr key={labels[i]}><th>{labels[i]}</th>{row.map((value, j) => <td key={j} style={{ background: `rgba(37,99,235,${0.04 + (maximum ? value / maximum : 0) * .3})` }}>{value.toLocaleString()}</td>)}</tr>)}</tbody></table></div>;
}
export const metricPercent = (value: number) => `${(value * 100).toFixed(2)}%`;
export const decimal = (value: number | null | undefined, places = 4) => value == null ? "Unavailable" : value.toLocaleString(undefined, { maximumFractionDigits: places });
