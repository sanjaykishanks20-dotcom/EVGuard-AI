import { notFound } from "next/navigation";
import { navigation } from "@/lib/navigation";
import { LiveDetection } from "@/components/operational/live-detection";
import { TelemetryExplorer } from "@/components/operational/telemetry-explorer";
import { AlertTimeline } from "@/components/operational/alert-timeline";
import { ExplainableAI } from "@/components/research/explainable-ai";
import { ModelAnalytics } from "@/components/research/model-analytics";
import { ComparativeBenchmarking } from "@/components/research/comparative-benchmarking";
import { ResearchFindings } from "@/components/research/research-findings";
import { SystemArchitecture } from "@/components/research/system-architecture";
export function generateStaticParams() { return [...navigation.slice(1).map(item => ({ section: item.href.slice(1) })), { section: "comparative-benchmarking" }]; }
export default async function Section({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  if (section === "live-detection") return <LiveDetection />;
  if (section === "telemetry-explorer") return <TelemetryExplorer />;
  if (section === "alert-timeline") return <AlertTimeline />;
  if (section === "explainable-ai") return <ExplainableAI />;
  if (section === "model-analytics") return <ModelAnalytics />;
  if (section === "comparative-benchmarking") return <ComparativeBenchmarking />;
  if (section === "research-findings") return <ResearchFindings />;
  if (section === "system-architecture") return <SystemArchitecture />;
  notFound();
}
