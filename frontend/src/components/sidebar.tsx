"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { navigation } from "@/lib/navigation";

const paths = {
  grid: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  pulse: "M2 12h5l3-9 4 18 3-9h5",
  chart: "M3 3v18h18M7 16v-6m6 6V5m6 11v-3",
  bell: "M5 10a7 7 0 0 1 14 0v4l2 3H3l2-3zM10 20q2 3 4 0",
  spark: "M10 4q0 8 8 8-8 0-8 8 0-8-8-8 8 0 8-8zM19 2v6m-3-3h6",
  layers: "M12 2 2 7l10 5 10-5zM2 12l10 5 10-5M2 17l10 5 10-5",
  book: "M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14",
  network: "M9 2h6v6H9zM2 16h6v6H2zM16 16h6v6h-6zM12 8v4M5 16v-4h14v4",
  shield: "M12 2 3 6v5q0 7 9 11 9-4 9-11V6zM8 12l3 3 5-6",
};

function Icon({ name }: { name: keyof typeof paths }) {
  return <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>;
}

export function Sidebar() {
  const path = usePathname();
  return <aside className="sidebar">
    <Link href="/" className="brand"><span className="brand-mark"><Icon name="shield" /></span><span>EVGuard <b>AI</b></span></Link>
    <p className="nav-label">Workspace</p>
    <nav aria-label="Main navigation">
      {navigation.map(item => <Link key={item.href} href={item.href} aria-current={path === item.href ? "page" : undefined}>
        <Icon name={item.icon} />{item.label}
      </Link>)}
    </nav>
    <div className="sidebar-foot"><strong>Research demonstration</strong><p>Recorded EVSE host telemetry</p>Benign / DoS detection</div>
  </aside>;
}
