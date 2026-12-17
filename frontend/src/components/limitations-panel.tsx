export function LimitationsPanel() {
  return <details className="limitations-panel">
    <summary>System scope and limitations · EVGuard AI v1</summary>
    <ul className="research-list">
      <li>Current streaming operation uses recorded dataset replay, not a connected physical EVSE. External windows are user-supplied telemetry, not a live connection.</li>
      <li>Production detection is binary Benign vs DoS using 33 host/kernel/HPC features. Perfect results on the defined held-out protocol do not prove universal 100% real-world accuracy.</li>
      <li>The 96-feature four-class model is experimental: strong within-run chronological performance, but poor strict unseen-run performance. It is not production-ready, zero-day detection or unseen-class detection.</li>
      <li>Dataset and domain shift remain open research problems. Probability is a model score, not accuracy or calibrated confidence. External ground truth remains unknown unless independently verified.</li>
      <li>Current XAI is training-median occlusion sensitivity, not causal explanation. Perturbed inputs may be unrealistic and effects are not additive.</li>
      <li>Live Linux EVSE collection through eBPF/perf is proposed future work.</li>
      <li>Broader validation across hardware, charging stations, workloads, protocols and attack environments is required.</li>
    </ul>
  </details>;
}
