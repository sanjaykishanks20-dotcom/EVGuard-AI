import type { EvidenceRow } from "./research-evidence.ts";

// Presentation only; every source artifact and metric remains accessible.
export const transformerArtifactIds = new Set([
  "seeds", "grouped-fixed", "grouped-fresh", "reversal", "ablation", "protocols",
  "subtypes", "feature-transformer", "cicev2025-internal", "temporal-final",
  "temporal-summary", "temporal-improved", "temporal-window",
]);
export function presentationRows(rows: EvidenceRow[], comparative: boolean): EvidenceRow[] {
  return comparative ? rows : rows.filter(row => row.model === null || row.model.includes("Transformer"));
}
