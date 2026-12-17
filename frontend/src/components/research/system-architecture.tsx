import { Panel } from "../ui";
import { ResearchHeading, Source } from "./shared";

function Flow({ steps }: { steps: string[] }) {
  return <ol className="architecture-flow">{steps.map((step, i) => <li key={step}><span>{String(i + 1).padStart(2, "0")}</span>{step}</li>)}</ol>;
}
export function SystemArchitecture() {
  return <><ResearchHeading title="System Architecture" description="Implemented dataset replay, proposed live ingestion, and the detector’s threat model." />
    <div className="operational-stack">
      <Panel title="CURRENT IMPLEMENTATION — DATASET REPLAY" subtitle="Implemented software · recorded telemetry">
        <Flow steps={["CICEVSE2024 recorded host telemetry", "Dataset Replay Engine: original row order", "Run-aware rolling buffer: ten raw observations", "Exact 33-feature preprocessing of the buffered observations", "Tensor: one 10 × 33 temporal window", "Temporal Transformer → sigmoid → threshold 0.5", "FastAPI replay/prediction service", "WebSocket: telemetry, predictions and alerts", "EVGuard AI dashboard"]} />
        <p className="research-copy">The implementation buffers raw rows and preprocesses the complete window for inference. Run changes, stop, restart and seek clear context. Nine observations warm up; the tenth enables prediction. Metadata remains outside the 33-feature model input.</p>
        <p className="caption">Preprocessing: exact feature order → numeric coercion → saved training medians → clamp negatives to zero → log1p → saved training-only StandardScaler.</p>
        <Source path="backend/app/services/replay.py" /><Source path="deployment_artifacts/model_config.json" />
      </Panel>
      <Panel title="CURRENT IMPLEMENTATION — EXTERNAL BINARY INPUT" subtitle="Same frozen production detector"><Flow steps={["External 10 × 33 telemetry window", "CSV contract validation: exact named features, finite values, row order", "POST /api/v1/predict", "Saved production preprocessing", "Production Transformer → sigmoid → threshold 0.5", "Benign or DoS prediction; ground truth unknown"]} /></Panel>
      <Panel title="EXPERIMENTAL RESEARCH BRANCH" subtitle="Within-run benchmark model · not production-ready"><Flow steps={["External 10 × 96 research window", "Separate exact research feature validation", "Saved research medians → saved shifts → log1p → saved scaler", "Frozen 73,412-parameter research Transformer", "Softmax → one of four known classes"]} /><p className="notice">Poor strict unseen-run generalization. Not zero-day detection or unseen-class detection. Research inference is isolated from production replay and binary alerts.</p></Panel>
      <Panel title="PROPOSED FUTURE LIVE DEPLOYMENT" subtitle="Conceptual only · collector and hardware connection do not exist here">
        <Flow steps={["Linux EVSE", "Proposed eBPF / perf / kernel telemetry collector", "Proposed backend ingestion and schema validation", "Same 33-feature preprocessing contract", "Run/source-aware rolling window", "Transformer-based host-level DoS detection", "Alerts and monitoring dashboard"]} />
        <p className="notice">This is a future architecture, not currently connected hardware. A real collector must reproduce the required counters, semantics, order and sampling conditions; field validation is required before transferring the saved test claims.</p>
      </Panel>
      <div className="research-grid"><Panel title="Threat model · in scope"><p className="research-copy">Host-level DoS/resource-exhaustion behavior observable in the validated kernel/system/HPC telemetry. Operational output is Benign or DoS.</p></Panel><Panel title="Threat model · out of scope"><ul className="research-list"><li>OCPP semantic attacks without a host signal</li><li>Coordinated multi-station DDoS inference</li><li>Unknown attack classes</li><li>Universal zero-day detection</li></ul></Panel></div>
      <Panel title="Complementing network intrusion detection"><p className="research-copy">A network IDS inspects traffic. EVGuard AI inspects host/kernel behavior: interrupts, memory, network-interface events, CPU/cache and branch activity. These are different observation points that can complement one another. EVGuard AI does not replace network protocol analysis or validate detection of every charging-system attack.</p></Panel>
      <Panel title="Research services stay separate"><p className="research-copy">Saved research assets are generated from read-only artifacts. The optional research entrypoint adds training-median occlusion through a separate route. It snapshots a valid paused/completed replay window and calls the unchanged detector. Production thresholds, weights and preprocessing remain fixed.</p><Source path="backend/app/research_main.py" /></Panel>
    </div>
  </>;
}
