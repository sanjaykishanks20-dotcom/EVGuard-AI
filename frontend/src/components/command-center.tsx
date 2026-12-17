"use client";
import Link from "next/link";
import { useMonitor } from "@/hooks/use-monitor";
import { DetectionCard } from "./detection-card";
import { ReplayControls } from "./replay-controls";
import { ReplayProgress } from "./replay-progress";
import { TelemetrySummary } from "./telemetry-summary";
import { PredictionChart } from "./prediction-chart";
import { RecentAlerts } from "./recent-alerts";
import { ModelSummary } from "./model-summary";
export function CommandCenter() { const monitor = useMonitor(); return <><div className="page-heading"><div><p className="eyebrow">OPERATIONS / OVERVIEW</p><h1>Command Center</h1><p>33-feature Temporal Transformer ? host-level EVSE DoS detection.</p></div><span className="page-tag">RECORDED DATA DEMONSTRATION</span></div>{monitor.backend === "unavailable" && <div className="error-banner" role="alert">Backend unavailable. Check the API service and configured URL. Displayed observations are last known data.</div>}{monitor.replay.error && <div className="error-banner" role="alert">{monitor.replay.error}<button onClick={monitor.dismissError}>Dismiss</button></div>}<p className="caption"><Link href="/live-detection">Test external telemetry → Live Detection</Link></p><DetectionCard /><div className="dashboard-grid"><div className="main-column"><PredictionChart /><ReplayProgress /><RecentAlerts /></div><div className="side-column"><ReplayControls /><TelemetrySummary /><ModelSummary /></div></div></>; }
