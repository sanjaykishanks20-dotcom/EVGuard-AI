"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import type { z } from "zod";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { catalogSchema, datasetsSchema, evidenceSchema, fetchEvidence, filterEvidence, type Evidence, type EvidenceRow } from "@/lib/research-evidence";
import { Badge, Metric, Panel } from "../ui";
import { Matrix, metricPercent, Source } from "./shared";
import { presentationRows, transformerArtifactIds } from "@/lib/research-presentation";

const SECTIONS = [
  ["benchmark", "Model Benchmarking"], ["rigor", "Cross-run evaluation"], ["protocols", "Evaluation Protocols"],
  ["papers", "Paper Benchmarking"], ["subtypes", "Unseen Subtypes"], ["cross", "Cross-Dataset"],
  ["improvement", "Relative features"], ["archive", "Notebook 09 Evidence"],
] as const;
const NOTES: Record<string, string> = {
  benchmark: "Our offline experiments: switch Original, Fold 1 and Fold 2 below. The grouped Transformer uses fresh 33-feature selection per split; it is not a replacement for the frozen operational detector. Compare ROC-AUC (ranking) with balanced accuracy and FPR at the fixed decision threshold.",
  rigor: "Five training seeds assess training stability on one split, not independent environments. Compare fixed versus freshly selected features, alternative grouped splits, controlled benign-run reversal, temporal mean ablation and removal of the top five features. Only two independent benign acquisitions constrain these claims.",
  protocols: "Random and chronological within-run experiments use non-overlapping windows; original and reversed strict experiments use overlapping windows. Test sizes and dependence differ, so these are not paired, directly interchangeable estimates. Within-run performance is not unseen-run generalization.",
  papers: "All values below are our experimental results, including the misleadingly named published_ml_baselines.csv. Published numeric results are unavailable in the supplied artifacts and are not invented. Centralized DA-TCN is an adapted centralized architecture reimplementation, not a reproduction of the full federated framework. These experiments do not establish universal superiority over published models.",
  subtypes: "Fourteen experiments cover seven excluded DoS subtypes and both benign-run directions. Attack recall measures recognition of the held-out subtype; balanced accuracy and FPR expose benign classification failures. This constrained subtype holdout is not unrestricted zero-day detection.",
  cross: "CICEVSE2024 evaluates Benign versus DoS in this project; CICEV2025 binary attack labels cover a broader attack scope, so attack labels are not equivalent DoS definitions. CICEV2025 lacks verified temporal and acquisition-run identifiers in the processed CSV. The Feature Transformer is a row-level feature-token model, not the deployed Temporal Transformer. CICEV2023 was audited but excluded from training because measurement semantics remain unresolved. Direct transfer remains unsuccessful; high accuracy with 100% FPR is not successful generalization.",
  improvement: "These six representations are retrospective experiments on previously examined runs. Relative 6 improves the reversed direction but fails in the original direction. No representation achieved satisfactory generalization in both directions. Mean and worst-direction balanced accuracy must be considered together. The original 33-feature detector remains the operational demonstration baseline.",
  archive: "Notebook 09 consolidates historical experiments with different feature sets, tasks, checkpoints and protocols. Do not treat them as a controlled architecture-only comparison or merge their metrics with the newer benchmarks. Original source columns remain available below.",
};

function useResearch<T>(path: string, schema: z.ZodType<T>) {
  const [state, setState] = useState<{ data?: T; error?: string }>({});
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    fetchEvidence(path, schema, controller.signal).then(data => { if (!controller.signal.aborted) setState({ data }); })
      .catch((error: Error) => { if (!controller.signal.aborted) setState({ error: error.message }); });
    return () => controller.abort();
  }, [path, schema, attempt]);
  return { ...state, retry: () => { setState({}); setAttempt(n => n + 1); } };
}
function LoadState({ error, retry }: { error?: string; retry: () => void }) {
  return error ? <div role="alert" className="error-banner"><p>{error}</p><button onClick={retry}>Retry offline research</button></div> : <p role="status" className="notice">Loading saved research evidence…</p>;
}
const pretty = (text: string) => text.replaceAll("_", " ");
const format = (value: number | null | undefined) => value == null ? "Not saved" : metricPercent(value);
const rawText = (value: unknown): string => value == null || value === "" ? "Not saved" : typeof value === "object" ? JSON.stringify(value) : String(value);
const METRIC_COLUMNS = [["accuracy", "Accuracy"], ["balanced_accuracy", "Balanced acc."], ["f1", "F1"], ["roc_auc", "ROC-AUC"], ["fpr", "FPR"], ["fnr", "FNR"]] as const;

function EvidenceChart({ rows }: { rows: EvidenceRow[] }) {
  const values = rows.map(row => ({ name: `${row.label}${row.benign_run != null ? ` · benign ${row.benign_run}` : ""}${row.protocol ? ` · ${pretty(row.protocol)}` : ""}${row.training ? ` · ${row.training}` : ""}`, ...row.metrics }));
  return <><h3 className="research-subheading">Ranking versus classification · visible rows</h3><div className="table-wrap"><div className="evidence-chart" style={{ height: Math.max(240, rows.length * 86 + 90) }}><ResponsiveContainer width="100%" height="100%"><BarChart layout="vertical" data={values} margin={{ left: 10, right: 20, top: 10, bottom: 30 }}>
    <CartesianGrid stroke="var(--line)" horizontal={false} /><XAxis type="number" domain={[0, 1]} tickFormatter={value => `${Math.round(value * 100)}%`} stroke="var(--muted)" label={{ value: "Metric value · higher is better", position: "insideBottom", offset: -20, fill: "var(--muted)" }} />
    <YAxis type="category" dataKey="name" width={285} interval={0} fontSize={12} stroke="var(--muted)" />
    <Tooltip contentStyle={{ background: "var(--panel)", border: "1px solid var(--line)" }} formatter={value => format(Number(value))} /><Legend verticalAlign="top" />
    <Bar dataKey="balanced_accuracy" name="Balanced accuracy" fill="var(--blue)" isAnimationActive={false} /><Bar dataKey="roc_auc" name="ROC-AUC" fill="var(--teal)" isAnimationActive={false} />
  </BarChart></ResponsiveContainer></div></div></>;
}

function DatasetContext() {
  const { data, error, retry } = useResearch("/datasets", datasetsSchema);
  if (!data) return <LoadState error={error} retry={retry} />;
  return <div className="research-grid">{data.datasets.map(dataset => <div key={dataset.dataset}><h3>{dataset.dataset} · harmonized research subset</h3>
    {dataset.status !== "available" ? <p className="notice">Dataset metadata unavailable.</p> : <><p className="research-copy">{dataset.rows?.toLocaleString()} observations · labels: {Object.entries(dataset.labels ?? {}).map(([key, count]) => `${key === "0" ? "Benign" : key === "1" ? "Attack" : key}: ${count.toLocaleString()}`).join(" / ")}<br />Verified run identifiers: {dataset.acquisition_runs ?? "not available"}. {dataset.columns?.filter(name => !["label", "dataset", "run_id"].includes(name)).length} saved raw/relative feature columns.</p><Source path={dataset.source ?? "Unavailable"} /></>}
  </div>)}</div>;
}

function RepresentationSummary({ data }: { data: Evidence }) {
  return <><h3 className="research-subheading">Balanced accuracy across both directions</h3><div className="table-wrap"><table><thead><tr>{["Representation", "Original", "Reversed", "Mean", "Worst direction"].map(label => <th key={label}>{label}</th>)}</tr></thead><tbody>{data.rows.map(row => <tr key={row.id}><th>{row.label}</th>{["Original", "Benign_Reversed", "Mean", "Worst Direction"].map(key => <td key={key}>{row.raw[key] == null || row.raw[key] === "" ? "Not saved" : format(Number(row.raw[key]))}</td>)}</tr>)}</tbody></table></div></>;
}

function InternalEvaluationSummary({ data, comparative = false }: { data: Evidence; comparative?: boolean }) {
  const relative = data.rows.find(row => row.model === "Feature Transformer" && row.representation === "Relative features");
  const raw = data.rows.find(row => row.model === "Feature Transformer" && row.representation === "Raw counters");
  const accuracyWinner = data.rows.filter(row => row.metrics.accuracy != null).reduce<EvidenceRow | undefined>((best, row) => !best || row.metrics.accuracy! > best.metrics.accuracy! ? row : best, undefined);
  const balancedWinner = data.rows.filter(row => row.metrics.balanced_accuracy != null).reduce<EvidenceRow | undefined>((best, row) => !best || row.metrics.balanced_accuracy! > best.metrics.balanced_accuracy! ? row : best, undefined);
  return <div>
    <h3 className="research-subheading">CICEV2025 internal evaluation</h3>
    {data.metadata && <><div className="research-metrics"><Metric label="Training observations" value={data.metadata.train_observations.toLocaleString()} /><Metric label="Testing observations" value={data.metadata.test_observations.toLocaleString()} /><Metric label="Majority-class baseline accuracy" value={format(data.metadata.majority_baseline_accuracy)} /></div>
      <p className="notice">{data.metadata.split}. This is not strict acquisition-run-held-out evaluation. The Feature Transformer is a row-level feature-token model, distinct from the deployed Temporal Transformer.</p>
      <p className="caption">Protocol metadata provenance: {data.metadata.provenance}.</p></>}
    {relative && raw && <p className="research-copy">The relative-feature Feature Transformer achieves {format(relative.metrics.accuracy)} accuracy and {format(relative.metrics.balanced_accuracy)} balanced accuracy. Compared with raw features, its missed-attack rate falls from {format(raw.metrics.fnr)} to {format(relative.metrics.fnr)}, while its false-positive rate rises from {format(raw.metrics.fpr)} to {format(relative.metrics.fpr)}. This trade-off is specific to the Feature Transformer, not all tested models.</p>}
    {comparative && accuracyWinner && balancedWinner && <p className="research-copy">Highest accuracy among the six tested configurations: {accuracyWinner.label} ({format(accuracyWinner.metrics.accuracy)}). Highest balanced accuracy: {balancedWinner.label} ({format(balancedWinner.metrics.balanced_accuracy)}).</p>}
    {!comparative && <p className="caption">This view focuses on the experimental Feature Transformer; it is not the best-accuracy configuration across all models. Full rankings and supporting models are available in <Link href="/comparative-benchmarking">Comparative Benchmarking</Link>.</p>}
    <p className="research-copy">Direct cross-dataset transfer remains unsuccessful. Combined training improves selected held-out configurations but does not universally resolve generalization. CICEV2023 was investigated for compatibility and was not used for model training.</p>
  </div>;
}

function InternalEvaluationFindings() {
  const { data, error, retry } = useResearch("/cicev2025-internal", evidenceSchema);
  if (!data) return <LoadState error={error} retry={retry} />;
  return data.status === "available" ? <><InternalEvaluationSummary data={data} /><Source path={data.source ?? data.expected_path} /></> : <p role="alert" className="notice">CICEV2025 internal results unavailable; no metric summary is substituted.</p>;
}

function EvidenceView({ id, comparative = false }: { id: string; comparative?: boolean }) {
  const { data, error, retry } = useResearch(`/${id}`, evidenceSchema);
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  if (!data) return <LoadState error={error} retry={retry} />;
  if (data.status !== "available") return <div role="alert" className="notice">{data.message} Expected: <code>{data.expected_path}</code><div className="buttons"><button onClick={retry}>Retry artifact</button></div></div>;
  const scopedRows = presentationRows(data.rows, comparative);
  const rows = filterEvidence(scopedRows, filters);
  const visible = rows.slice(page * 8, page * 8 + 8);
  const details = visible.find(row => row.id === selected);
  const summary = id === "temporal-summary";
  const metricRows = visible.some(row => Object.values(row.metrics).some(value => value !== null));
  return <div className="evidence-results">
    {id === "cicev2025-internal" && <InternalEvaluationSummary data={data} comparative={comparative} />}
    <div className="filter-bar">{(["protocol", "representation", "training", "model", "benign_run"] as const).map(key => {
      const options = [...new Set(scopedRows.map(row => row[key]).filter(value => value != null).map(String))];
      if (options.length < 2 || summary) return null;
      return <label className="field-label" key={key}>{key === "benign_run" ? "Test benign run" : pretty(key)}<select aria-label={`Filter ${pretty(key)}`} value={filters[key] ?? "All"} onChange={event => { setFilters({ ...filters, [key]: event.target.value }); setPage(0); setSelected(null); }}><option value="All">All</option>{options.map(value => <option key={value} value={value}>{pretty(value)}</option>)}</select></label>;
    })}</div>
    <p className="caption">{rows.length} of {scopedRows.length} {comparative ? "saved" : "Transformer"} experiments in this view{scopedRows.length !== data.rows.length ? ` (${data.rows.length} total rows preserved in the artifact)` : ""}. Metrics are fractions displayed as percentages. “Not saved” is not zero.</p>
    {summary ? <RepresentationSummary data={data} /> : <>
      {metricRows && <EvidenceChart rows={visible} />}
      {metricRows ? <div className="table-wrap"><table className="evidence-table"><caption>Saved metrics · select Details for provenance and actual saved counts</caption><thead><tr><th>Experiment / protocol</th>{METRIC_COLUMNS.map(([key, label]) => <th key={key}>{label}</th>)}{id === "subtypes" && <th>Attack recall</th>}<th>Evidence</th></tr></thead><tbody>{visible.map(row => <tr key={row.id}><th>{row.label}<small>{[row.protocol && pretty(row.protocol), row.training, row.benign_run != null ? `Test benign run ${row.benign_run}` : null].filter(Boolean).join(" · ")}</small></th>{METRIC_COLUMNS.map(([key]) => <td key={key}>{format(row.metrics[key])}</td>)}{id === "subtypes" && <td>{format(row.metrics.recall)}</td>}<td><button aria-expanded={selected === row.id} onClick={() => setSelected(selected === row.id ? null : row.id)}>Details</button></td></tr>)}</tbody></table></div>
        : <RawTable rows={visible} />}
      {rows.length === 0 && <p className="notice">No saved experiments match these filters.</p>}
      <div className="pagination"><span>Showing {rows.length ? page * 8 + 1 : 0}–{Math.min((page + 1) * 8, rows.length)} of {rows.length}</span><button disabled={page === 0} onClick={() => { setPage(page - 1); setSelected(null); }}>Previous</button><button disabled={(page + 1) * 8 >= rows.length} onClick={() => { setPage(page + 1); setSelected(null); }}>Next</button></div>
      {details && <div className="alert-detail"><h3>{details.label} · saved evidence</h3>{details.confusion_matrix ? <Matrix values={details.confusion_matrix} labels={["Benign", "Attack"]} /> : <p className="caption">Complete confusion counts were not saved for this row. No matrix is inferred from rounded rates.</p>}
        {details.derived.map(note => <p key={note} className="caption">Derived metric: {note}</p>)}<dl className="evidence-details">{Object.entries(details.raw).map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{rawText(value)}</dd></div>)}</dl></div>}
    </>}
    {data.rows.some(row => row.derived.length) && <p className="caption">Where balanced accuracy is absent, the API derives it as (2 − FPR − FNR) / 2 from saved rates.</p>}
    <Source path={data.source ?? data.expected_path} /><details className="research-details"><summary>Artifact integrity</summary><p className="caption source-note">SHA-256: <code>{data.sha256}</code></p></details>
  </div>;
}
function RawTable({ rows }: { rows: EvidenceRow[] }) {
  const columns = [...new Set(rows.flatMap(row => Object.keys(row.raw)))];
  return <div className="table-wrap"><table><caption>Original saved columns · source-specific units and definitions</caption><thead><tr>{columns.map(column => <th key={column}>{column}</th>)}</tr></thead><tbody>{rows.map(row => <tr key={row.id}>{columns.map(column => <td key={column}>{rawText(row.raw[column])}</td>)}</tr>)}</tbody></table></div>;
}

export function EvidenceExplorer({ comparative = false }: { comparative?: boolean }) {
  const { data, error, retry } = useResearch("", catalogSchema);
  const [category, setCategory] = useState(comparative ? "benchmark" : "rigor");
  const [artifactId, setArtifactId] = useState(comparative ? "benchmarks" : "reversal");
  const choices = data?.artifacts.filter(item => item.category === category && (comparative || transformerArtifactIds.has(item.id))) ?? [];
  const selected = choices.find(item => item.id === artifactId) ?? choices[0];
  const sections = comparative ? SECTIONS : SECTIONS.filter(([key]) => ["rigor", "protocols", "subtypes", "cross", "improvement"].includes(key));
  return <Panel title={comparative ? "Comparative research evidence" : "Temporal Transformer research"} subtitle="Offline experiments · source-backed evidence">
    <Badge tone="amber">Operational model remains frozen · no experimental deployment</Badge>
    <div className="evidence-tabs" role="group" aria-label="Research modules">{sections.map(([key, title]) => <button key={key} aria-pressed={category === key} className={category === key ? "primary" : ""} onClick={() => setCategory(key)}>{title}</button>)}</div>
    <p className="notice">{NOTES[category]}</p>
    {category === "cross" && <DatasetContext />}
    {!comparative && category === "cross" && <p className="notice">Default view: experimental row-level Feature Transformer, separate from the operational 33-feature Temporal Transformer. <Link href="/comparative-benchmarking">Open traditional ML comparisons in Comparative Benchmarking</Link>.</p>}
    {!data ? <LoadState error={error} retry={retry} /> : <>
      <label className="field-label">Saved experiment<select aria-label="Saved experiment" value={selected?.id ?? ""} onChange={event => setArtifactId(event.target.value)}>{choices.map(item => <option key={item.id} value={item.id}>{item.title}{item.status === "unavailable" ? " — unavailable" : comparative ? ` (${item.row_count})` : ""}</option>)}</select></label>
      {selected && <EvidenceView key={selected.id} id={selected.id} comparative={comparative} />}
      <details className="research-details"><summary>Artifact availability · {data.artifacts.filter(item => item.status === "available").length}/{data.artifacts.length}</summary>{data.artifacts.filter(item => item.status !== "available").length === 0 ? <p className="caption">All registered research artifacts are available.</p> : data.artifacts.filter(item => item.status !== "available").map(item => <p key={item.id} className="notice">{item.expected_path}: {item.message}</p>)}<p className="caption">Published-paper numeric results are not supplied; all benchmark numbers shown here are our experiments.</p></details>
    </>}
    <p className="research-copy">Explainability and robustness for the original checkpoint remain in Explainable AI and Research Findings. Those attributions and stress tests do not describe the experimental models above.</p>
  </Panel>;
}

export function FinalResearchFindings() {
  return <Panel title="Final research findings" subtitle="Evidence and limits of generalization">
    <ul className="research-list">
      <li>The original Transformer achieved perfect performance on a specific held-out split; five training seeds reproduced that split result.</li>
      <li>Reversing benign acquisition runs caused severe classification failure. Several architectures retained high ROC-AUC but failed at the fixed decision threshold.</li>
      <li>Relative feature engineering substantially improved one direction but failed in the other. No tested representation solved bidirectional generalization.</li>
      <li>Direct cross-dataset transfer remains unsuccessful. Limited independent benign acquisitions constrain generalization claims; independent physical deployment validation remains pending.</li>
      <li>The original 33-feature model remains the operational demonstration baseline. All representation improvements are retrospective experiments on previously examined runs.</li>
    </ul><InternalEvaluationFindings /><p className="transformer-links"><Link className="button" href="/model-analytics">Explore all research experiments</Link></p>
  </Panel>;
}
