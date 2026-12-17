"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { navigation } from "@/lib/navigation";
export function Sidebar() { const path = usePathname(); return <aside className="sidebar"><Link href="/" className="brand"><span className="brand-mark">E</span><span>EVGuard <b>AI</b><small>SECURITY OPERATIONS</small></span></Link><p className="nav-label">WORKSPACE</p><nav aria-label="Main navigation">{navigation.map((item, index) => <Link key={item.href} href={item.href} aria-current={path === item.href ? "page" : undefined}><span className="nav-icon">{String(index + 1).padStart(2, "0")}</span>{item.label}</Link>)}</nav><div className="sidebar-foot"><span className="tiny-dot" /> RESEARCH DEMONSTRATION<p>Recorded host telemetry.<br />A clearly defined detection scope.</p><small>BENIGN ↔ DoS</small></div></aside>; }
