import research from "@/data/research.json";
import { Badge, Metric, Panel } from "../ui";
import { ComparisonChart } from "./charts";
import { FinalPhaseRobustness } from "./final-phase";
import { FinalResearchFindings } from "./evidence-explorer";
import { Matrix, metricPercent, ResearchHeading, Source } from "./shared";

export function ResearchFindings() {
  const within = research.within.metrics, strict = research.strict.metrics;
  const protocols = [{ name: "Within-run", accuracy: within.accuracy, f1: within.macro_f1 }, { name: "Strict held-out runs", accuracy: strict.accuracy, f1: strict.macro_f1 }];
  const recalls = research.within.per_class.map((row, i) => ({ name: row.class_name, within: row.recall, strict: research.strict.per_class[i].recall }));
  return <>
    <ResearchHeading title="Research Findings" description="Temporal Transformer robustness, cross-run generalization and experimental findings." experimental />
    <div className="operational-stack">
      <FinalResearchFindings />
      <FinalPhaseRobustness />
      <Panel title="Two separate inference capabilities"><div className="research-grid"><div><Badge tone="green">PRODUCTION BINARY</Badge><p className="research-copy">Benign vs DoS · 33 features · strict run-held-out validated. Recorded replay and external 10 × 33 windows use the same frozen production pipeline.</p></div><div><Badge tone="amber">EXPERIMENTAL MULTICLASS</Badge><p className="research-copy">Four known classes · 96 features · external 10 × 96 windows. Strong within-run benchmark, poor strict unseen-run generalization. Not production-ready; not zero-day or unseen-class detection.</p></div></div></Panel>
      <details className="research-details"><summary>Experimental multiclass Transformer · protocol and run-diversity evidence</summary><div className="operational-stack">
      <Panel title="Evaluation protocol matters" subtitle="Same multiclass Transformer architecture · different evaluation protocols">
        <div className="research-grid"><div><Badge tone="amber">WITHIN-RUN BENCHMARK</Badge><h3 className="research-highlight">{metricPercent(within.accuracy)} accuracy</h3><p className="research-copy">Not unseen-run deployment performance. Within-run chronological 80/20 benchmark: each run is divided into 60% training, 20% validation and final 20% test. Training + validation constitute the first 80%.</p><Metric label="Macro F1" value={metricPercent(within.macro_f1)} /><Source path={research.within.source} /></div><div><Badge tone="red">STRICT RUN-HELD-OUT</Badge><h3 className="research-highlight">{metricPercent(strict.accuracy)} accuracy</h3><p className="research-copy">Unseen acquisition runs. Entire held-out runs evaluate cross-run generalization. This experimental model is not production-ready.</p><Metric label="Macro F1" value={metricPercent(strict.macro_f1)} /><Source path={research.strict.source} /></div></div>
        <ComparisonChart data={protocols} series={[{ key: "accuracy", label: "Accuracy" }, { key: "f1", label: "Macro F1" }]} />
        <p className="notice">Both models use {within.num_features} features, {within.window_size}-observation windows and {within.parameters.toLocaleString()} parameters. Test sizes differ: {within.test_windows} within-run versus {strict.test_samples} strict held-out windows. Do not interpret these as a paired test.</p>
      </Panel>
      <Panel title="Per-class recall across protocols" subtitle="Experimental multiclass only"><ComparisonChart data={recalls} series={[{ key: "within", label: "Within-run recall" }, { key: "strict", label: "Strict held-out recall" }]} /><Source path="notebooks/results/transformer_4class_per_class_metrics.csv" /><Source path="notebooks/results/multiclass_80_20/FINAL_multiclass_80_20_per_class.csv" /></Panel>
      <div className="research-grid"><Panel title="Within-run confusion matrix"><Matrix values={research.within.matrix} labels={research.strict.metrics.classes} /><Source path="notebooks/results/multiclass_80_20/FINAL_multiclass_80_20_confusion_matrix.csv" /></Panel><Panel title="Strict held-out confusion matrix"><Matrix values={research.strict.metrics.confusion_matrix} labels={research.strict.metrics.classes} /><Source path={research.strict.source} /></Panel></div>
      <Panel title="Within-run detailed results" subtitle="Experimental benchmark">
        <div className="research-metrics"><Metric label="Macro precision" value={metricPercent(within.macro_precision)} /><Metric label="Macro recall" value={metricPercent(within.macro_recall)} /><Metric label="Weighted F1" value={metricPercent(within.weighted_f1)} /><Metric label="Macro ROC-AUC" value={within.macro_roc_auc.toFixed(6)} /></div>
        <div className="table-wrap"><table><thead><tr><th>Class</th><th>Precision</th><th>Recall</th><th>F1</th><th>Support</th></tr></thead><tbody>{research.within.per_class.map(row => <tr key={row.class_id}><td>{row.class_name}</td><td>{metricPercent(row.precision)}</td><td>{metricPercent(row.recall)}</td><td>{metricPercent(row.f1)}</td><td>{row.support}</td></tr>)}</tbody></table></div><Source path={research.within.source} /><Source path="notebooks/results/multiclass_80_20/FINAL_multiclass_80_20_per_class.csv" />
      </Panel>
      <Panel title="Acquisition-run diversity" subtitle={`${research.dataset.rows.toLocaleString()} rows · ${research.dataset.runs} class-pure runs`}>
        <ComparisonChart data={research.diversity} unit="number" series={[{ key: "runs", label: "Distinct runs" }]} />
        <p className="research-copy">Every run contains one class. Benign and Cryptojacking each have only two acquisition runs. Many rows from those runs do not provide many independent environments: a within-run split can preserve run-specific conditions, while a held-out run can have a very different distribution. These observations support a cross-run generalization limitation, not a causal diagnosis of its source.</p><Source path={research.dataset.source} detail="Run counts derived without fitting a model." />
      </Panel>
      </div></details>
      <Panel title="Main research conclusion" subtitle="Scope of the evidence"><p className="research-highlight">Strong within-run performance does not guarantee generalization to entirely unseen acquisition runs.</p><p className="research-copy">The classes are learnable under the within-run protocol. Cross-run domain shift remains the major unresolved multiclass challenge. Multiclass is experimental; the production detector remains binary Benign vs DoS.</p><p className="notice">No zero-day/open-set detection claim. No unseen attack-class claim. No physical live EVSE deployment claim.</p></Panel>
    </div>
  </>;
}
