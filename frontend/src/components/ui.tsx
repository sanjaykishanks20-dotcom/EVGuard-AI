import type { ReactNode } from "react";
export function Badge({ children, tone = "muted" }: { children: ReactNode; tone?: string }) { return <span className={`badge ${tone}`}><i />{children}</span>; }
export function Panel({ title, subtitle, children, className = "" }: { title: string; subtitle?: string; children: ReactNode; className?: string }) { return <section className={`panel ${className}`}><div className="panel-heading"><h2>{title}</h2>{subtitle && <span>{subtitle}</span>}</div>{children}</section>; }
export function Metric({ label, value, detail }: { label: string; value: ReactNode; detail?: string }) { return <div className="metric"><span>{label}</span><strong>{value}</strong>{detail && <small>{detail}</small>}</div>; }
export const percent = (value: number | undefined) => value === undefined ? "—" : `${(value * 100).toFixed(3)}%`;
