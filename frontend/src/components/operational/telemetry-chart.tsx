"use client";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Telemetry } from "@/lib/contracts";
import { telemetryPoints, type Feature } from "@/lib/operational";
import { Panel } from "../ui";

const colors = ["#48dbc0", "#8aaeff", "#e4bd77", "#e88eae"];
export function TelemetryChart({ history, selected }: { history: Telemetry[]; selected: Feature[] }) {
  const data = telemetryPoints(history, selected);
  return <Panel title="Telemetry over replay order" subtitle="Latest 300 received observations">
    <p className="caption">Raw numeric values · shared axis · no normalization or imputation. Numeric strings are plotted as numbers. Missing/non-numeric values, missing observations and run changes break the lines.</p>
    <div className="chart telemetry-chart">
      {history.length && selected.length ? <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 25, right: 20, bottom: 15, left: 15 }}>
          <CartesianGrid stroke="#22303d" strokeDasharray="3 5" vertical={false} />
          <XAxis dataKey="index" stroke="#80939f" fontSize={11} minTickGap={40} label={{ value: "Replay source observation index", position: "insideBottom", offset: -10, fill: "#80939f", fontSize: 11 }} />
          <YAxis stroke="#80939f" fontSize={10} width={70} tickFormatter={n => Number(n).toLocaleString(undefined, { notation: "compact" })} />
          <Tooltip contentStyle={{ background: "#14232e", border: "1px solid #304451", borderRadius: 8 }} labelFormatter={(label, payload) => `Source ${label} · Run ${payload?.[0]?.payload?.run ?? "—"}`} />
          <Legend verticalAlign="top" wrapperStyle={{ fontSize: 10, paddingBottom: 15 }} />
          {selected.map((name, i) => <Line key={name} dataKey={name} type="linear" stroke={colors[i]} dot={data.length === 1} strokeWidth={1.5} isAnimationActive={false} connectNulls={false} />)}
        </LineChart>
      </ResponsiveContainer> : <div className="empty"><strong>{selected.length ? "Waiting for replay" : "Select features to chart"}</strong><p>Only received host telemetry is plotted.</p></div>}
    </div>
  </Panel>;
}
