"use client";
import { useEffect, useState } from "react";
import type { z } from "zod";
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { fetchFinalPhase, igSchema, robustnessSchema, RESEARCH_BASE_URL } from "@/lib/final-phase";
import { Metric, Panel } from "../ui";
import { metricPercent, Source } from "./shared";

function useEvidence<T>(path: string, schema: z.ZodType<T>) {
  const [state, setState] = useState<{ path: string; data?: T; error?: string }>({ path });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    fetchFinalPhase(path, schema, controller.signal).then(data => {
      if (!controller.signal.aborted) setState({ path, data });
    }).catch((error: Error) => { if (!controller.signal.aborted) setState({ path, error: error.message }); });
    return () => controller.abort();
  }, [path, schema, attempt]);
  return { ...(state.path === path ? state : {}), retry: () => { setState({ path }); setAttempt(n => n + 1); } };
}
function Status({ error, retry }: { error?: string; retry: () => void }) {
  return error ? <div role="alert" className="error-banner">{error}<div className="buttons"><button onClick={retry}>Retry research results</button></div></div>
    : <p role="status" className="notice">Loading final-phase research results…</p>;
}
const tooltipStyle = { background: "var(--panel)", border: "1px solid var(--line)" };

function Heatmap({ path, scope }: { path: string; scope: string }) {
  const [failed, setFailed] = useState(false);
  return failed ? <p role="alert" className="notice">Temporal heatmap unavailable. Check the research API and saved image artifact.</p>
    : <a href={`${RESEARCH_BASE_URL}${path}`} target="_blank" rel="noreferrer" aria-label={`Open full-size ${scope} temporal attribution heatmap`}>
      {/* Saved research figure: preserve its original axes and legend. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="final-phase-heatmap" src={`${RESEARCH_BASE_URL}${path}`} alt={`${scope} Integrated Gradients temporal attribution across 10 observations and 33 features; open for full-size labels`} onError={() => setFailed(true)} />
    </a>;
}

export function IntegratedGradients() {
  const [scope, setScope] = useState<"local" | "global">("local");
  const { data, error, retry } = useEvidence(`xai/${scope}`, igSchema);
  return <Panel title="Integrated Gradients — Research Analysis" subtitle="Saved held-out evidence · frozen binary Transformer">
    <div className="buttons research-actions" role="group" aria-label="Research explanation scope">
      <button aria-pressed={scope === "local"} className={scope === "local" ? "primary" : ""} onClick={() => setScope("local")}>Local Explanation</button>
      <button aria-pressed={scope === "global"} className={scope === "global" ? "primary" : ""} onClick={() => setScope("global")}>Global DoS Explanation</button>
    </div>
    {!data ? <Status error={error} retry={retry} /> : <>
      <p className="notice">{scope === "local" ? "Research sample — this explanation represents one held-out DoS window and is not necessarily the currently active replay window."
        : `Integrated Gradients was aggregated across all ${data.metadata.dos_windows} held-out DoS windows. Absolute attribution was averaged across windows and temporal positions.`}</p>
      <div className="research-metrics"><Metric label="Held-out DoS windows" value={data.metadata.dos_windows} /><Metric label="Observations / window" value={data.metadata.window_size} /><Metric label="Host/HPC features" value={data.metadata.features} /></div>
      <p className="research-copy">Method: {data.metadata.method}. Input: {data.metadata.window_size} observations × {data.metadata.features} features. Output explained: {data.metadata.output}. Baseline: {data.metadata.baseline}.</p>
      <h3 className="research-subheading">Top 10 {scope === "global" ? "global DoS" : "local"} feature attributions</h3>
      <div className="table-wrap"><div className="final-phase-attribution"><ResponsiveContainer width="100%" height="100%"><BarChart data={data.ranking.slice(0, 10)} layout="vertical" margin={{ left: 5, right: 30, top: 10, bottom: 30 }}>
        <CartesianGrid stroke="var(--line)" horizontal={false} />
        <XAxis type="number" stroke="var(--muted)" fontSize={12} label={{ value: "Mean absolute attribution (DoS logit)", position: "insideBottom", offset: -18, fill: "var(--muted)" }} />
        <YAxis type="category" dataKey="feature" width={200} interval={0} stroke="var(--muted)" fontSize={12} label={{ value: "Feature", angle: -90, position: "insideLeft", fill: "var(--muted)" }} />
        <Tooltip contentStyle={tooltipStyle} formatter={value => Number(value).toFixed(6)} /><Legend verticalAlign="top" />
        <Bar dataKey="importance" name="Mean absolute IG attribution" fill="var(--blue)" isAnimationActive={false} />
      </BarChart></ResponsiveContainer></div></div>
      <h3 className="research-subheading">Temporal attribution heatmap</h3>
      <Heatmap key={scope} path={data.heatmap_path} scope={scope} />
      <Source path={data.metadata.source} />
    </>}
    <p className="research-copy">These attributions describe only the original frozen 33-feature checkpoint, not the newly experimented models. Local XAI answers: Why this prediction? Global XAI answers: What features does the model consistently rely on across held-out DoS windows?</p>
    <p className="notice">Attribution indicates influence on the model prediction. It does not prove that a feature physically causes a DoS attack.</p>
  </Panel>;
}

type Robustness = z.infer<typeof robustnessSchema>;
function RobustnessChart({ data, metric }: { data: Robustness; metric: "accuracy" | "f1" | "errors" }) {
  const errors = metric === "errors";
  const magnitudes = [...new Set([...data.gaussian.map(row => row.sigma), ...data.fgsm.map(row => row.epsilon)])].sort((a, b) => a - b);
  const points = errors ? data.fgsm.map(row => ({ magnitude: row.epsilon, first: row.fpr, second: row.fnr })) : magnitudes.map(magnitude => ({ magnitude,
    first: data.gaussian.find(row => row.sigma === magnitude)?.[metric], second: data.fgsm.find(row => row.epsilon === magnitude)?.[metric] }));
  return <div className="research-chart"><ResponsiveContainer width="100%" height="100%"><LineChart data={points} margin={{ left: 25, right: 20, top: 15, bottom: 35 }}>
    <CartesianGrid stroke="var(--line)" strokeDasharray="3 5" />
    <XAxis dataKey="magnitude" type="number" domain={[0, "dataMax"]} stroke="var(--muted)" fontSize={12} label={{ value: errors ? "FGSM ε" : "Magnitude (Gaussian σ / FGSM ε)", position: "insideBottom", offset: -20, fill: "var(--muted)" }} />
    <YAxis domain={[0, 1]} stroke="var(--muted)" fontSize={12} tickFormatter={v => `${Math.round(v * 100)}%`} label={{ value: errors ? "Error rate" : metric === "f1" ? "F1" : "Accuracy", angle: -90, position: "insideLeft", offset: -15, fill: "var(--muted)" }} />
    <Tooltip contentStyle={tooltipStyle} formatter={value => metricPercent(Number(value))} labelFormatter={value => `Magnitude: ${value}`} /><Legend verticalAlign="top" />
    <Line dataKey="first" name={errors ? "FPR" : "Gaussian σ"} stroke="var(--blue)" connectNulls isAnimationActive={false} />
    <Line dataKey="second" name={errors ? "FNR" : "FGSM ε"} stroke="var(--red)" isAnimationActive={false} />
  </LineChart></ResponsiveContainer></div>;
}

export function FinalPhaseRobustness() {
  const { data, error, retry } = useEvidence("robustness", robustnessSchema);
  const clean = data?.fgsm.find(row => row.epsilon === 0);
  const firstError = data?.fgsm.find(row => row.fp + row.fn > 0);
  const stable = data?.fgsm.filter(row => (!firstError || row.epsilon < firstError.epsilon) && row.fp + row.fn === 0).at(-1);
  return <>
    <Panel title="Adversarial & Perturbation Robustness" subtitle="Final phase · frozen production binary Transformer">
      <p className="research-copy">Evaluation of the original frozen 33-feature Transformer under controlled perturbations in standardized model-input space. These results do not evaluate the newly experimented models.</p>
      {!data ? <Status error={error} retry={retry} /> : <>
        <div className="research-grid">
          {clean && <Metric label="Clean baseline accuracy" value={metricPercent(clean.accuracy)} detail={`Test windows: ${data.metadata.test_windows.toLocaleString()}`} />}
          <Metric label="Gaussian perturbation" value={data.gaussian.every(row => row.changed_predictions === 0) ? "No prediction changes" : "Prediction changes observed"} detail={`Tested σ values up to ${Math.max(...data.gaussian.map(row => row.sigma))}`} />
          {stable && <Metric label={`FGSM ε ≤ ${stable.epsilon.toFixed(2)}`} value="No classification errors" detail="At tested levels only" />}
          {data.fgsm.filter(row => row.epsilon === 0.5 || row.epsilon === 1).map(row => <div key={row.epsilon}>
            <h3 className="research-subheading">FGSM ε = {row.epsilon.toFixed(2)}</h3>
            <Metric label="Accuracy" value={metricPercent(row.accuracy)} />
            <p className="research-copy">F1: {metricPercent(row.f1)} · ROC-AUC: {metricPercent(row.roc_auc)}<br />FPR: {metricPercent(row.fpr)} · FNR: {metricPercent(row.fnr)}<br />Changed predictions: {row.changed_predictions.toLocaleString()}</p>
          </div>)}
        </div>
        {firstError && <p className="notice">First tested FGSM degradation occurs at ε = {firstError.epsilon}.</p>}
        <h3 className="research-subheading">Accuracy vs perturbation magnitude</h3><RobustnessChart data={data} metric="accuracy" />
        <h3 className="research-subheading">F1 vs perturbation magnitude</h3><RobustnessChart data={data} metric="f1" />
        <p className="notice">Gaussian σ and FGSM ε represent different perturbation mechanisms and should not be interpreted as directly equivalent physical magnitudes. Markers represent tested levels; lines only connect those observations.</p>
        <h3 className="research-subheading">FGSM error rates</h3><RobustnessChart data={data} metric="errors" />
        <Source path={`${data.metadata.source}/gaussian_robustness_results.csv`} /><Source path={`${data.metadata.source}/fgsm_robustness_results.csv`} />
      </>}
      <details className="research-details" open><summary>Methodology and limitations</summary><ul className="research-copy">
        <li>Perturbations were applied after preprocessing in standardized input space.</li>
        <li>These are controlled robustness stress tests; they do not demonstrate that the same numerical changes can be produced physically on an EVSE.</li>
        <li>FGSM is a white-box model-aware perturbation. This experiment evaluates adversarial robustness; EVGuard is NOT claiming to detect adversarial examples themselves.</li>
        <li>The Transformer remained frozen throughout these experiments.</li>
      </ul></details>
    </Panel>
    <Panel title="Paper-Inspired Final Phase">
      <p className="research-copy">Explainability was inspired by explainable deep-learning work for EV charging cyberattack detection that used SHAP. Reference approach: SHAP. EVGuard implementation: Integrated Gradients.</p>
      <p className="research-copy">Integrated Gradients was selected for the EVGuard Temporal Transformer because each model input is a differentiable 10 × 33 temporal tensor. It preserves both feature-level and timestep-level attribution.</p>
      <p className="research-copy">Robustness was inspired by EV charging adversarial cybersecurity research using perturbed inputs. Our implementation: Gaussian perturbation + white-box FGSM evaluation of the existing frozen Transformer.</p>
    </Panel>
  </>;
}
