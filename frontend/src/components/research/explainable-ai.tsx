"use client";
import { useEffect, useRef, useState } from "react";
import { useMonitor } from "@/hooks/use-monitor";
import { explainPrediction, explanationKey, type Explanation } from "@/lib/explanation";
import { Badge, Metric, Panel, percent } from "../ui";
import { PageStatus } from "../operational/page-status";
import { AttributionChart } from "./charts";
import { IntegratedGradients } from "./final-phase";

export function ExplainableAI() {
  const { replay, backend, busy: controlBusy, control } = useMonitor();
  const { session, prediction } = replay;
  const [result, setResult] = useState<Explanation | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const valid = session?.window_ready && prediction && prediction.generation === session.generation;
  const paused = session?.status === "paused" || session?.status === "completed";
  const currentKey = session && prediction ? explanationKey(session, prediction.window_source_indices) : null;
  const matching = result && currentKey === explanationKey(result, result.source_indices) && valid ? result : null;

  async function explain() {
    if (!session || !prediction || !valid || !paused || busy) return;
    setBusy(true); setError(null); setResult(null);
    try { const explanation = await explainPrediction(session, prediction); if (mounted.current) setResult(explanation); }
    catch (error) { if (mounted.current) setError(error instanceof Error ? error.message : "Explanation failed"); }
    finally { if (mounted.current) setBusy(false); }
  }
  const features = matching ? [...matching.features].sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta)).slice(0, 10) : [];
  return <>
    <PageStatus title="Explainable AI" description="Genuine occlusion sensitivity for the production binary Transformer." />
    <div className="operational-stack">
      <Panel title="Operational Explanation — Current replay prediction" subtitle="Training-median occlusion · on demand">
        {!valid ? <div className="empty compact"><strong>No valid 10-observation window available for explanation.</strong><p>Collect a complete window in Live Detection first.</p></div> : <>
          <div className="metrics"><Metric label="Prediction" value={prediction.prediction} /><Metric label="DoS probability" value={percent(prediction.dos_probability)} /><Metric label="Run" value={prediction.run_id} /><Metric label="Source window" value={`${prediction.window_source_indices[0]}–${prediction.window_end_source_index}`} /></div>
          <p className="caption">Threshold {prediction.threshold}. Explanations are tied to this session, generation and exact source window. No attribution is shown for a different window.</p>
          <div className="buttons research-actions">{session?.status === "playing" && <button disabled={controlBusy || backend !== "connected"} onClick={() => void control("pause")}>Pause for explanation</button>}<button className="primary" disabled={!paused || busy || backend !== "connected"} onClick={() => void explain()}>{busy ? "Computing occlusion…" : "Explain this window"}</button></div>
          {!paused && <p className="caption">Pause the replay to hold a stable window, or explain its final window after completion.</p>}
        </>}
        {error && <p role="alert" className="error-banner">{error}. If the research endpoint is unavailable, start the optional research entrypoint documented in README.</p>}
        {result && !matching && <p className="notice">The replay window changed. Previous attributions are hidden; request a new explanation.</p>}
      </Panel>
      {matching && <>
        <Panel title="Top feature sensitivities" subtitle="Top 10 by absolute probability difference">
          <Badge tone="green">Original prediction verified unchanged</Badge>
          <AttributionChart data={features.map(item => ({ name: item.feature, delta: item.delta }))} />
          <p className="research-copy">Positive: replacing the feature lowers P(DoS), so the original feature supports the score relative to the chosen baseline. Negative: replacement raises P(DoS). These are separate sensitivity experiments, not additive contributions.</p>
          <div className="table-wrap"><table><thead><tr><th>Feature</th><th>Original minus occluded P(DoS)</th><th>Occluded P(DoS)</th></tr></thead><tbody>{features.map(item => <tr key={item.feature}><td className="mono">{item.feature}</td><td>{(item.delta * 100).toFixed(6)} percentage points</td><td>{percent(item.occluded_probability)}</td></tr>)}</tbody></table></div>
        </Panel>
        <Panel title="Temporal sensitivity" subtitle="Replace all 33 features at one observation">
          <AttributionChart data={matching.timesteps.map(item => ({ name: `Observation ${item.observation} · source ${matching.source_indices[item.observation - 1]}`, delta: item.delta }))} />
          <p className="caption">All-training-median window P(DoS): {percent(matching.baseline_probability)}. This reference is not assumed to be benign.</p>
        </Panel>
      </>}
      <Panel title="Method and limits" subtitle="Training-median occlusion · not SHAP or Integrated Gradients">
        <p className="research-copy">For each feature, replace its ten raw values with that feature’s saved training median, apply the unchanged preprocessing contract, and run genuine single-window inference. Repeat for each timestep by replacing all its features. Report original P(DoS) minus perturbed P(DoS). The implementation uses the equivalent saved-median values in preprocessed space and keeps every model call at batch size one.</p>
        <p className="research-copy">This operational section uses occlusion, which measures sensitivity to an explicit perturbation baseline. The research section below shows saved Integrated Gradients evidence. Model weights, threshold, feature order and production preprocessing remain unchanged.</p>
        <p className="notice">Attribution is not causal proof. Median replacement may create unrealistic combinations, correlated inputs can share information, and saturated probabilities can produce small effects. Signed changes are not calibrated confidence or percentages of total responsibility.</p>
      </Panel>
      <IntegratedGradients />
    </div>
  </>;
}
