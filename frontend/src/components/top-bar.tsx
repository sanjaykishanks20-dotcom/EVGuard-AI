"use client";
import { useMonitor } from "@/hooks/use-monitor";
import { Badge } from "./ui";
export function TopBar() { const { backend, socket } = useMonitor(); return <header className="topbar"><span>Host-Level EVSE Cybersecurity Monitor</span><div className="status-row"><Badge tone="amber">STREAM: DATASET REPLAY</Badge><Badge tone={backend === "connected" ? "green" : "muted"}>API · {backend}</Badge><Badge tone={socket === "connected" ? "green" : "muted"}>WS · {socket}</Badge></div></header>; }
