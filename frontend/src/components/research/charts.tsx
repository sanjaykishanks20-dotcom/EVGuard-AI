"use client";
import { Bar, BarChart, CartesianGrid, ErrorBar, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

type Row = Record<string, string | number | null>;
const colors = ["var(--blue)", "var(--teal)", "var(--amber)", "var(--red)"];
export function ComparisonChart({ data, series, unit = "fraction", threshold }: {
  data: Row[]; series: { key: string; label: string; error?: string }[]; unit?: "fraction" | "number"; threshold?: number;
}) {
  return <div className="research-chart"><ResponsiveContainer width="100%" height="100%">
    <BarChart data={data} margin={{ left: 38, right: 20, top: 16, bottom: 8 }}>
      <CartesianGrid stroke="var(--line)" vertical={false} strokeDasharray="3 5" />
      <XAxis dataKey="name" stroke="var(--muted)" fontSize={12} interval={0} angle={-36} textAnchor="end" height={115} />
      <YAxis stroke="var(--muted)" fontSize={12} domain={unit === "fraction" ? [0, 1] : undefined} tickFormatter={value => unit === "fraction" ? `${(value * 100).toFixed(0)}%` : Number(value).toLocaleString()} />
      <Tooltip contentStyle={{ background: "var(--panel)", border: "1px solid var(--line)" }} formatter={value => unit === "fraction" ? `${(Number(value) * 100).toFixed(4)}%` : Number(value).toLocaleString(undefined, { maximumFractionDigits: 6 })} />
      <Legend wrapperStyle={{ fontSize: 12 }} />
      {threshold !== undefined && <ReferenceLine y={threshold} stroke="var(--amber)" strokeDasharray="5 4" label={{ value: "Threshold 0.5", fill: "var(--amber)", fontSize: 10 }} />}
      {series.map((item, i) => <Bar key={item.key} dataKey={item.key} name={item.label} fill={colors[i % colors.length]} isAnimationActive={false} radius={[3, 3, 0, 0]}>{item.error && <ErrorBar dataKey={item.error} width={5} stroke="var(--text)" />}</Bar>)}
    </BarChart>
  </ResponsiveContainer></div>;
}
export function CurveChart({ points, xLabel, yLabel }: { points: { x: number; y: number }[]; xLabel: string; yLabel: string }) {
  return <div className="research-chart"><ResponsiveContainer width="100%" height="100%"><LineChart data={points} margin={{ left: 15, right: 20, top: 20, bottom: 30 }}>
    <CartesianGrid stroke="var(--line)" strokeDasharray="3 5" />
    <XAxis dataKey="x" type="number" domain={[0, 1]} stroke="var(--muted)" fontSize={12} label={{ value: xLabel, position: "insideBottom", offset: -15, fill: "var(--muted)" }} />
    <YAxis dataKey="y" type="number" domain={[0, 1]} stroke="var(--muted)" fontSize={12} label={{ value: yLabel, angle: -90, position: "insideLeft", fill: "var(--muted)" }} />
    <Tooltip contentStyle={{ background: "var(--panel)", border: "1px solid var(--line)" }} />
    <Line dataKey="y" name={yLabel} type="linear" dot={false} stroke="var(--blue)" strokeWidth={2} isAnimationActive={false} />
  </LineChart></ResponsiveContainer></div>;
}
export function AttributionChart({ data }: { data: { name: string; delta: number }[] }) {
  return <div className="research-chart attribution-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={data} layout="vertical" margin={{ left: 15, right: 30, top: 10, bottom: 10 }}>
    <XAxis type="number" stroke="var(--muted)" fontSize={12} tickFormatter={value => `${(value * 100).toFixed(2)} pp`} />
    <YAxis type="category" dataKey="name" width={170} stroke="var(--muted)" fontSize={12} />
    <ReferenceLine x={0} stroke="var(--amber)" /><Tooltip contentStyle={{ background: "var(--panel)", border: "1px solid var(--line)" }} formatter={value => [`${(Number(value) * 100).toFixed(6)} percentage points`, "Original minus occluded P(DoS)"]} />
    <Bar dataKey="delta" fill="var(--blue)" isAnimationActive={false} />
  </BarChart></ResponsiveContainer></div>;
}
