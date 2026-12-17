"use client";
import { Bar, BarChart, CartesianGrid, ErrorBar, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

type Row = Record<string, string | number | null>;
const colors = ["#48dbc0", "#8aaeff", "#e4bd77", "#ee8ca1"];
export function ComparisonChart({ data, series, unit = "fraction", threshold }: {
  data: Row[]; series: { key: string; label: string; error?: string }[]; unit?: "fraction" | "number"; threshold?: number;
}) {
  return <div className="research-chart"><ResponsiveContainer width="100%" height="100%">
    <BarChart data={data} margin={{ left: 5, right: 20, top: 20, bottom: 35 }}>
      <CartesianGrid stroke="#263944" vertical={false} strokeDasharray="3 5" />
      <XAxis dataKey="name" stroke="#93a9b8" fontSize={10} interval={0} angle={-16} textAnchor="end" height={65} />
      <YAxis stroke="#93a9b8" fontSize={10} domain={unit === "fraction" ? [0, 1] : undefined} tickFormatter={value => unit === "fraction" ? `${(value * 100).toFixed(0)}%` : Number(value).toLocaleString()} />
      <Tooltip contentStyle={{ background: "#14232e", border: "1px solid #304451" }} formatter={value => unit === "fraction" ? `${(Number(value) * 100).toFixed(4)}%` : Number(value).toLocaleString(undefined, { maximumFractionDigits: 6 })} />
      <Legend wrapperStyle={{ fontSize: 11 }} />
      {threshold !== undefined && <ReferenceLine y={threshold} stroke="#e4bd77" strokeDasharray="5 4" label={{ value: "Threshold 0.5", fill: "#e4bd77", fontSize: 10 }} />}
      {series.map((item, i) => <Bar key={item.key} dataKey={item.key} name={item.label} fill={colors[i % colors.length]} isAnimationActive={false} radius={[3, 3, 0, 0]}>{item.error && <ErrorBar dataKey={item.error} width={5} stroke="#e1edf4" />}</Bar>)}
    </BarChart>
  </ResponsiveContainer></div>;
}
export function CurveChart({ points, xLabel, yLabel }: { points: { x: number; y: number }[]; xLabel: string; yLabel: string }) {
  return <div className="research-chart"><ResponsiveContainer width="100%" height="100%"><LineChart data={points} margin={{ left: 15, right: 20, top: 20, bottom: 30 }}>
    <CartesianGrid stroke="#263944" strokeDasharray="3 5" />
    <XAxis dataKey="x" type="number" domain={[0, 1]} stroke="#93a9b8" fontSize={10} label={{ value: xLabel, position: "insideBottom", offset: -15, fill: "#93a9b8" }} />
    <YAxis dataKey="y" type="number" domain={[0, 1]} stroke="#93a9b8" fontSize={10} label={{ value: yLabel, angle: -90, position: "insideLeft", fill: "#93a9b8" }} />
    <Tooltip contentStyle={{ background: "#14232e", border: "1px solid #304451" }} />
    <Line dataKey="y" name={yLabel} type="linear" dot={false} stroke="#48dbc0" strokeWidth={2} isAnimationActive={false} />
  </LineChart></ResponsiveContainer></div>;
}
export function AttributionChart({ data }: { data: { name: string; delta: number }[] }) {
  return <div className="research-chart attribution-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={data} layout="vertical" margin={{ left: 15, right: 30, top: 10, bottom: 10 }}>
    <XAxis type="number" stroke="#93a9b8" fontSize={10} tickFormatter={value => `${(value * 100).toFixed(2)} pp`} />
    <YAxis type="category" dataKey="name" width={170} stroke="#93a9b8" fontSize={10} />
    <ReferenceLine x={0} stroke="#e4bd77" /><Tooltip contentStyle={{ background: "#14232e", border: "1px solid #304451" }} formatter={value => [`${(Number(value) * 100).toFixed(6)} percentage points`, "Original minus occluded P(DoS)"]} />
    <Bar dataKey="delta" fill="#48dbc0" isAnimationActive={false} />
  </BarChart></ResponsiveContainer></div>;
}
