import { Sidebar } from "./sidebar";
import { TopBar } from "./top-bar";
import { LimitationsPanel } from "./limitations-panel";
export function AppShell({ children }: { children: React.ReactNode }) { return <div className="app-shell"><Sidebar /><div className="workspace"><TopBar /><main>{children}<LimitationsPanel /></main><footer>EVGuard AI v1 <span>Transformer-Based Host-Level DoS Detection · Recorded CICEVSE2024 telemetry</span></footer></div></div>; }
