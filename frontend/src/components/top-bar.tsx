"use client";
import { usePathname } from "next/navigation";
import { navigation } from "@/lib/navigation";
import { useMonitor } from "@/hooks/use-monitor";
import { Badge } from "./ui";

export function TopBar() {
  const { backend, socket } = useMonitor();
  const path = usePathname();
  const title = navigation.find(item => item.href === path)?.label
    ?? (path === "/comparative-benchmarking" ? "Comparative Benchmarking" : "EVGuard AI");
  return <header className="topbar">
    <h1>{title}</h1>
    <div className="status-row">
      <Badge>DATASET REPLAY</Badge>
      <Badge tone={backend === "connected" ? "green" : "muted"}>API · {backend}</Badge>
      <Badge tone={socket === "connected" ? "green" : "muted"}>WS · {socket}</Badge>
    </div>
  </header>;
}
