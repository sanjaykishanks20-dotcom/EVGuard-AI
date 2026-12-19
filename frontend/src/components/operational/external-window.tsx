"use client";
import { useEffect, useRef, useState } from "react";
import research from "@/data/research.json";
import { FEATURES } from "@/lib/contracts";
import { inputTemplate, MAX_CSV_BYTES, validateCsv } from "@/lib/external-input";
import { predictBinary, predictMulticlass, researchContract, type BinaryResult, type MulticlassResult } from "@/lib/external-inference";
import { Badge, Metric, Panel } from "../ui";

export function ExternalWindow({ experimental }: { experimental: boolean }) {
  const [features, setFeatures] = useState<readonly string[]>(experimental ? [] : FEATURES);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reference, setReference] = useState("Unknown");
  const [result, setResult] = useState<BinaryResult | MulticlassResult | null>(null);
  const [contractAttempt, setContractAttempt] = useState(0);
  const version = useRef(0);
  const running = useRef(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    let active = true;
    if (experimental) researchContract().then(value => { if (active) setFeatures(value.features); })
      .catch(error => { if (active) setError(error instanceof Error ? error.message : "Research contract unavailable"); });
    return () => { active = false; mounted.current = false; };
  }, [experimental, contractAttempt]);
  const check = features.length ? validateCsv(text, features) : null;
  const update = (value: string) => { version.current++; setText(value); setResult(null); setError(null); };
  async function upload(file?: File) {
    if (!file) return;
    update(""); const current = version.current;
    if (file.size > MAX_CSV_BYTES) { setError("CSV exceeds the 1 MiB limit."); return; }
    try { const contents = await file.text(); if (mounted.current && current === version.current) update(contents); }
    catch { if (mounted.current && current === version.current) setError("Unable to read this telemetry file."); }
  }
  async function predict() {
    if (!check?.valid || running.current) return;
    running.current = true; setBusy(true); setResult(null); setError(null);
    const current = version.current;
    try {
      const value = experimental ? await predictMulticlass(check) : await predictBinary(check);
      if (mounted.current && version.current === current) setResult(value);
    } catch (error) { if (mounted.current && version.current === current) setError(error instanceof Error ? error.message : "Inference failed"); }
    finally { running.current = false; if (mounted.current) setBusy(false); }
  }
  function download() {
    const url = URL.createObjectURL(new Blob([inputTemplate(features)], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a"); link.href = url; link.download = `evguard-${features.length}-feature-template.csv`; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const binary = result && "dos_probability" in result ? result : null;
  const multiclass = result && "probabilities" in result ? result : null;
  return <div className="operational-stack">
    <Panel title={experimental ? "EXPERIMENTAL MULTICLASS" : "PRODUCTION BINARY EXTERNAL INFERENCE"} subtitle={`External 10 × ${experimental ? 96 : 33} telemetry window`}>
      {experimental ? <>
        <div className="buttons"><Badge tone="amber">EXPERIMENTAL</Badge><Badge tone="amber">WITHIN-RUN BENCHMARK MODEL</Badge><Badge tone="red">NOT PRODUCTION-READY</Badge><Badge tone="red">NOT ZERO-DAY DETECTION</Badge><Badge tone="red">NOT UNSEEN-CLASS DETECTION</Badge></div>
        <p className="notice">This model performed strongly under the within-run chronological 80/20 benchmark but did not generalize reliably to completely unseen acquisition runs. This output is for research demonstration only.</p>
        <p className="research-copy">This classifier can choose only among the four classes it was trained on. A novel/unseen attack family may be incorrectly assigned to one of these known classes.</p>
        <div className="research-grid"><Metric label="Within-run accuracy / macro F1" value={`${(research.within.metrics.accuracy * 100).toFixed(2)}% / ${(research.within.metrics.macro_f1 * 100).toFixed(2)}%`} detail="Saved within-run result artifact" /><Metric label="Strict held-out accuracy / macro F1" value={`${(research.strict.metrics.accuracy * 100).toFixed(2)}% / ${(research.strict.metrics.macro_f1 * 100).toFixed(2)}%`} detail="Saved strict research result artifact" /></div>
      </> : <><Badge tone="green">FROZEN PRODUCTION MODEL · BINARY ONLY</Badge><p className="research-copy">Transformer-Based Host-Level DoS Detection. Exact saved preprocessing, 33 features, 10 ordered observations and threshold 0.5. Outputs only Benign or DoS.</p></>}
      <p className="caption">Provide a continuous observation window from one source with compatible counter definitions and sampling. CSV column order is normalized by exact names; observation order is preserved. This upload does not establish a live EVSE connection.</p>
    </Panel>
    <Panel title="Supply telemetry" subtitle="Local CSV validation · maximum 1 MiB · no upload storage">
      <div className="buttons"><label className="field-label">CSV file<input type="file" accept=".csv,text/csv" onChange={event => void upload(event.target.files?.[0])} /></label><button disabled={!features.length} onClick={download}>Download input template</button></div>
      <p className="caption">The template contains exact headers and ten empty rows. Fill every cell with real telemetry. This UI rejects blank/non-numeric/non-finite values and all unknown columns, including labels and run IDs. It never silently imputes uploaded cells. The backend retains its saved-median contract.</p>
      <label className="field-label">Or paste CSV<textarea className="csv-input mono" aria-label="Paste telemetry CSV" value={text} onChange={event => update(event.target.value)} placeholder="Paste a header and exactly ten observation rows" /></label>
      {!!text && check && <div aria-live="polite"><div className="metrics"><Metric label="Rows" value={`${check.rows} / 10`} /><Metric label="Required features" value={`${check.found} / ${features.length}`} /><Metric label="Unknown columns" value={check.unknown.length} /><Metric label="Missing columns" value={check.missing.length} /></div>
        <p className="notice">Input contract: {check.valid ? "VALID · Numeric conversion passed · No imputation" : "INVALID"}</p>
        {!!check.errors.length && <ul className="research-list error-text">{check.errors.map((message, i) => <li key={i}>{message}</li>)}</ul>}
      </div>}
      {!experimental && <label className="field-label">User-supplied reference label (optional, never model input)<select value={reference} onChange={event => setReference(event.target.value)}><option>Unknown</option><option>Benign</option><option>DoS</option></select></label>}
      <button className="primary" disabled={!check?.valid || busy} onClick={() => void predict()}>{busy ? "Running frozen model…" : experimental ? "Run experimental known-class prediction" : "Run production binary inference"}</button>
      {error && <p role="alert" className="error-banner">{error}</p>}
      {!features.length && <div className="notice"><p>The verified research feature contract is unavailable. Start the research backend, then retry.</p><button onClick={() => { setError(null); setContractAttempt(value => value + 1); }}>Retry research connection</button></div>}
    </Panel>
    {binary && <Panel title="PRODUCTION BINARY INFERENCE" subtitle="External 10 × 33 telemetry window"><div className="metrics"><Metric label="Classification" value={<Badge tone={binary.prediction === "Benign" ? "green" : "red"}>{binary.prediction === "Benign" ? "Benign" : "DoS Detected"}</Badge>} /><Metric label="DoS probability" value={`${(binary.dos_probability * 100).toFixed(4)}%`} /><Metric label="Threshold" value="50%" /><Metric label="Ground truth" value="UNKNOWN" /></div><p className="caption">User-supplied reference label: {reference}. This declaration is not verified ground truth and never enters the request.</p><p className="notice">Ground truth is unknown for arbitrary external telemetry unless an independent verified label is supplied. The displayed result is the model prediction, not proof of the true real-world state.</p></Panel>}
    {multiclass && <Panel title="EXPERIMENTAL · KNOWN-CLASS PREDICTION" subtitle="Research only · not production"><Badge tone="amber">{multiclass.prediction}</Badge><div className="research-metrics">{Object.entries(multiclass.probabilities).map(([name, value]) => <Metric key={name} label={name} value={`${(value * 100).toFixed(4)}%`} />)}</div><p className="notice">Ground truth: UNKNOWN. Softmax probabilities are model scores, not calibrated confidence or evidence of zero-day detection. Poor unseen-run generalization remains unresolved.</p></Panel>}
  </div>;
}
