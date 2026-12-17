"use client";
import { useState } from "react";
import { DetectionCard } from "../detection-card";
import { PredictionChart } from "../prediction-chart";
import { ReplayControls } from "../replay-controls";
import { ReplayProgress } from "../replay-progress";
import { PageStatus } from "./page-status";
import { PredictionTable } from "./prediction-table";
import { SeekControl } from "./seek-control";
import { ExternalWindow } from "./external-window";
import { ReplayValidation } from "./replay-validation";

export function LiveDetection() {
  const [mode, setMode] = useState(0);
  const modes = ["Dataset Replay", "External Binary Window", "Experimental Multiclass Window"];
  return <>
    <div className="input-modes" role="group" aria-label="Live Detection input mode">{modes.map((label, index) => <button key={label} aria-pressed={mode === index} className={mode === index ? "primary" : ""} onClick={() => setMode(index)}>{label}</button>)}</div>
    {mode === 0 ? <>
    <PageStatus title="Live Detection" description="Follow recorded observations through the temporal detection pipeline." />
    <DetectionCard />
    <ReplayValidation />
    <div className="dashboard-grid">
      <div className="main-column"><PredictionChart /><ReplayProgress /><PredictionTable /></div>
      <div className="side-column"><ReplayControls /><SeekControl /></div>
    </div>
    </> : <><div className="page-heading"><div><p className="eyebrow">EXTERNAL TELEMETRY / {mode === 1 ? "PRODUCTION BINARY" : "EXPERIMENTAL RESEARCH"}</p><h1>Live Detection</h1><p>{modes[mode]}. Any existing dataset replay continues independently; use Dataset Replay controls to pause it.</p></div></div><ExternalWindow key={mode} experimental={mode === 2} /></>}
  </>;
}
