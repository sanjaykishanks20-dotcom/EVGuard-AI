import Link from "next/link";
import research from "@/data/research.json";
import { Badge, Metric, Panel } from "../ui";
import { EvidenceExplorer } from "./evidence-explorer";
import { CurveChart } from "./charts";
import { decimal, Matrix, metricPercent, ResearchHeading, Source } from "./shared";

export function ModelAnalytics() {
  const p = research.production;
  return <>
    <ResearchHeading title="Temporal Transformer · Model Analytics" description="The proposed 33-feature EVSE cybersecurity model: operational detection, held-out evidence and generalization limits." />
    <div className="operational-stack">
      <Panel title="Proposed 33-feature Temporal Transformer" subtitle="Primary operational model · Benign vs DoS">
        <Badge tone="green">FROZEN OPERATIONAL MODEL</Badge>
        <p className="research-copy">{p.features} ordered host/kernel/HPC features · {p.window_size} observations per window · {p.parameters.toLocaleString()} parameters · threshold {p.threshold}. Recorded replay and external binary windows use this same production inference pipeline.</p>
        <div className="research-metrics"><Metric label="Held-out accuracy" value={metricPercent(p.accuracy)} /><Metric label="Held-out F1" value={metricPercent(p.f1)} /><Metric label="False positive rate" value={metricPercent(p.fpr)} /><Metric label="False negative rate" value={metricPercent(p.fnr)} /></div>
        <p className="notice">Perfect performance on the defined run-held-out binary test split. This result applies only to this specific evaluation. Benign-run reversal exposes severe failure; no tested temporal representation solves bidirectional generalization. Independent physical EVSE validation remains pending.</p>
        <Source path={research.production_source} />
        <details className="research-details"><summary>Model contract, confusion matrix and evaluation details</summary>
          <p className="research-copy">Linear 33 → 64 → sinusoidal positional encoding → two Transformer encoder layers (four heads, feedforward 128, GELU, dropout 0.3) → temporal mean pooling → dropout → Linear 64 → 1 → sigmoid. Window stride: {p.stride}.</p>
          <div className="table-wrap"><table><caption>Saved strict evaluation · {p.tn + p.fp + p.fn + p.tp} windows</caption><thead><tr><th>Precision</th><th>Recall</th><th>ROC-AUC</th><th>PR-AUC</th><th>Amortized latency</th><th>Throughput</th></tr></thead><tbody><tr><td>{metricPercent(p.precision)}</td><td>{metricPercent(p.recall)}</td><td>{metricPercent(p.roc_auc)}</td><td>{metricPercent(p.pr_auc)}</td><td>{decimal(p.latency_ms_per_window, 6)} ms/window</td><td>{decimal(p.throughput_windows_per_second, 2)} windows/s</td></tr></tbody></table></div>
          <p className="caption">Saved timing is not current API, replay or XAI latency. Total saved inference time: {decimal(p.inference_time_seconds, 6)} s. Production device: CPU.</p>
          <Matrix values={research.binary_matrix} labels={["Benign", "DoS"]} /><Source path="backend/app/inference/model.py" />
        </details>
      </Panel>
      <EvidenceExplorer />
      <Panel title="Explainability and adversarial robustness" subtitle="Original operational checkpoint only">
        <p className="research-copy"><Link className="button" href="/explainable-ai">Operational occlusion & Integrated Gradients</Link> <Link className="button" href="/research-findings">Gaussian & FGSM robustness</Link></p>
        <p className="notice">Attributions indicate model influence, not physical causation. Standardized-input stress tests do not demonstrate physically realizable attacks or detection of adversarial examples.</p>
      </Panel>
      <details className="research-details"><summary>Saved operational ROC and precision–recall curves</summary><div className="research-grid"><Panel title="Temporal Transformer ROC"><CurveChart points={research.curves.roc} xLabel="False positive rate" yLabel="True positive rate" /></Panel><Panel title="Temporal Transformer precision–recall"><CurveChart points={research.curves.pr} xLabel="Recall" yLabel="Precision" /></Panel></div><Source path={research.curves.source} detail="Reconstructed from saved labels and probabilities; no threshold selection." /></details>
      <p className="caption">Supporting evidence: <Link href="/comparative-benchmarking">Comparative Benchmarking</Link> contains traditional ML and alternative-architecture comparisons. These models are not operational choices.</p>
      <details className="research-details"><summary>Research source integrity</summary>{research.sources.map(source => <p className="caption source-note" key={source.path}><code>{source.path}</code><br /><code>{source.sha256}</code></p>)}</details>
    </div>
  </>;
}
