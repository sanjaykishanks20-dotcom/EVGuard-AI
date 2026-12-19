import Link from "next/link";
import research from "@/data/research.json";
import { Metric, Panel } from "../ui";
import { EvidenceExplorer } from "./evidence-explorer";
import { ComparisonChart } from "./charts";
import { decimal, metricPercent, ResearchHeading, Source } from "./shared";

export function ComparativeBenchmarking() {
  const p = research.production;
  const seeds = research.multiseed.filter(row => ["CNN-LSTM", "Transformer"].includes(row.Model));
  const robustness = seeds.map(row => ({ name: row.Model, accuracy: row["Test Accuracy Mean"], accuracyStd: row["Test Accuracy Std"], f1: row["Test F1 Mean"], f1Std: row["Test F1 Std"] }));
  return <>
    <ResearchHeading title="Comparative Benchmarking" description="Supporting research evidence for the proposed Temporal Transformer. No model deployment controls." experimental />
    <p className="notice">Traditional ML, CNN-LSTM and DA-TCN are comparative baselines only. Protocols, feature sets and evaluation units differ; no universal superiority is claimed. <Link href="/model-analytics">Return to Temporal Transformer analysis</Link>.</p>
    <div className="operational-stack">
      <EvidenceExplorer comparative />
      <details className="research-details"><summary>Historical architecture comparisons, complexity and threshold diagnostics</summary><div className="operational-stack">
      <Panel title="Binary comparison · source-specific results" subtitle="Not a controlled architecture-only experiment">
        <p className="research-copy">Baselines use 34 features; production and the strict TCN diagnostic use 33. Logistic Regression evaluates individual observations, while the temporal models evaluate windows. Interpret comparisons with these protocol differences.</p>
        <div className="table-wrap"><table><thead><tr><th>Model / evaluation unit</th><th>Features</th><th>Samples</th><th>Accuracy</th><th>F1</th><th>ROC-AUC</th><th>FPR</th><th>Parameters</th><th>Training seconds (separate trials)</th></tr></thead><tbody>{research.baselines.map(row => <tr key={row.name}><td>{row.name}<small className="table-note">{row.scope}</small></td><td>{row.features}</td><td>{row.samples}</td><td>{metricPercent(row.accuracy)}</td><td>{metricPercent(row.f1)}</td><td>{decimal(row.auc, 6)}</td><td>{metricPercent(row.fpr)}</td><td>{row.parameters.toLocaleString()}</td><td>{decimal(row.training_seconds, 4)}</td></tr>)}</tbody></table></div>
        <p className="notice">Source conflict: final_binary_model_comparison.csv lists Logistic Regression FPR {research.final_comparison.find(row => row.Model === "Logistic Regression")?.FPR}. Its detailed JSON gives {decimal(research.baselines[0].fpr, 9)}, consistent with 1,100 FP / 1,151 Benign observations. This page uses that detailed result and does not overwrite either artifact.</p>
        <details className="research-details"><summary>Sources for each model</summary>{research.baselines.map(row => <Source key={row.name} path={row.source} detail={row.name} />)}</details>
      </Panel>
      <Panel title="Multi-seed robustness" subtitle={`Saved seeds: ${research.seeds.join(", ")}`}>
        <ComparisonChart data={robustness} series={[{ key: "accuracy", label: "Accuracy mean ± SD", error: "accuracyStd" }, { key: "f1", label: "F1 mean ± SD", error: "f1Std" }]} />
        <div className="table-wrap"><table><thead><tr><th>Experimental model</th><th>Parameters</th><th>Accuracy mean ± SD</th><th>F1 mean ± SD</th><th>AUC mean ± SD</th><th>FPR mean ± SD</th></tr></thead><tbody>{seeds.map(row => <tr key={row.Model}><td>{row.Model}</td><td>{row.Parameters}</td>{["Accuracy", "F1", "AUC", "FPR"].map(key => <td key={key}>{decimal(row[`Test ${key} Mean` as keyof typeof row] as number, 6)} ± {decimal(row[`Test ${key} Std` as keyof typeof row] as number, 6)}</td>)}</tr>)}</tbody></table></div>
        <p className="notice">These Transformer runs use the saved 69,249-parameter experimental variant. They are supporting research, not repeated evaluations of the locked 69,185-parameter production checkpoint. Error bars show sample standard deviations and may extend beyond the metric bounds; exact values are in the table.</p>
        <Source path="notebooks/results/multiseed_summary.csv" />
      </Panel>
      <Panel title="Paired-error statistical comparison" subtitle="Saved McNemar result">
        <h3 className="research-highlight">{research.mcnemar.p_value < .001 ? "p < 0.001" : `p = ${research.mcnemar.p_value}`}</h3>
        <p className="research-copy">{research.mcnemar.discordant_pairs} discordant pairs. The paired error asymmetry is statistically significant; this is not a probability that the Transformer is correct. The saved numerical p-value underflows to zero, so it is reported as p &lt; 0.001. Overlapping temporal windows may be dependent, which limits an independence-based interpretation.</p>
        <Source path="notebooks/results/FINAL_mcnemar_cnn_lstm_vs_transformer.csv" />
      </Panel>
      <div className="research-grid"><Panel title="Model complexity" subtitle="Saved parameter counts"><ComparisonChart data={research.baselines} unit="number" series={[{ key: "parameters", label: "Trainable parameters" }]} /></Panel><Panel title="Saved inference timing" subtitle="Amortized ms per window"><ComparisonChart data={research.baselines.filter(row => row.latency_ms !== null)} unit="number" series={[{ key: "latency_ms", label: "ms / window" }]} /></Panel></div>
      <Panel title="Evaluation performance context" subtitle="Recorded benchmark · not current API latency">
        <div className="metrics"><Metric label="Strict latency" value={`${decimal(p.latency_ms_per_window, 6)} ms`} /><Metric label="Strict throughput" value={`${decimal(p.throughput_windows_per_second, 2)} windows/s`} /><Metric label="Total saved inference time" value={`${decimal(p.inference_time_seconds, 6)} s`} /><Metric label="Production device" value="CPU" /></div>
        <p className="research-copy">These saved evaluation timings are amortized across the test workload. They are not measurements of single-window replay, WebSocket delivery, XAI, or the dashboard. TCN and Transformer timings come from separate saved experiments; hardware and batching comparability are not established by these JSON files.</p>
        <Source path={research.production_source} /><Source path="notebooks/results/multiscale_tcn_se_attention_strict_test_results.json" />
        <h3 className="research-subheading">Comparable multi-seed training summary (experimental variants)</h3>
        <div className="table-wrap"><table><thead><tr><th>Model</th><th>Parameters</th><th>Saved training time, mean ± SD (s)</th></tr></thead><tbody>{research.comparable_training.map(row => <tr key={row.Model}><td>{row.Model}</td><td>{row.Parameters}</td><td>{row["Training Time (mean ± std, s)"]}</td></tr>)}</tbody></table></div>
        <Source path="notebooks/results/FINAL_comparable_deployment_complexity.csv" detail="Production Transformer training time is not substituted from this experimental variant." />
      </Panel>
      <Panel title="CNN-LSTM: ranking survives, the operating point fails" subtitle="Binary research diagnostic · threshold remains 0.5">
        <div className="metrics"><Metric label="Saved test ROC-AUC" value={research.baselines[1].auc.toFixed(6)} /><Metric label="Fixed-threshold accuracy" value={metricPercent(research.baselines[1].accuracy)} /><Metric label="False positive rate" value={metricPercent(research.baselines[1].fpr)} /><Metric label="Fixed threshold" value={research.production.threshold} /></div>
        <ComparisonChart data={research.shift.points} series={[{ key: "probability", label: "Mean benign P(DoS)" }]} threshold={research.production.threshold} />
        <p className="research-copy">ROC-AUC evaluates ranking across thresholds. Deployment applies a fixed threshold of 0.5. Scores for both benign and attack windows can move above 0.5 while attacks still rank higher. The saved diagnostic shows a major shift from training-like benign scores to held-out benign scores. This is an operating-point/generalization failure; it does not mean the model forgot the classes.</p>
        <p className="notice">The score-shift chart comes from a separately saved notebook diagnostic, not the CNN-LSTM JSON experiment above. Its held-out benign mean is approximately 0.99812; the JSON run summary is approximately 0.99801. Neither is silently substituted for the other. No test-derived threshold is proposed as a fix: that would leak test information.</p>
        <Source path={research.shift.source} detail={`Saved output, zero-based cell ${research.shift.cell_index}; no notebook execution`} /><Source path={research.baselines[1].source} />
      </Panel>
      </div></details>
      <details className="research-details"><summary>Research source integrity</summary>{research.sources.map(source => <p className="caption source-note" key={source.path}><code>{source.path}</code><br /><code>{source.sha256}</code></p>)}</details>
    </div>
  </>;
}
