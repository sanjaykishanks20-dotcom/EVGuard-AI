import type { Metadata } from "next";
import { MonitorProvider } from "@/hooks/use-monitor";
import { AppShell } from "@/components/app-shell";
import "@fontsource-variable/inter";
import "./globals.css";
export const metadata: Metadata = { title: "EVGuard AI | Command Center", description: "Host-Level EVSE Cybersecurity Monitor — Dataset Replay" };
export default function RootLayout({ children }: { children: React.ReactNode }) { return <html lang="en"><body><MonitorProvider><AppShell>{children}</AppShell></MonitorProvider></body></html>; }
