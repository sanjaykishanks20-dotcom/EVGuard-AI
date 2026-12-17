import { z } from "zod";
import { RESEARCH_BASE_URL } from "./final-phase.ts";

const fraction = z.number().finite().min(0).max(1).nullable();
export const metricsSchema = z.object({ accuracy: fraction, balanced_accuracy: fraction, f1: fraction, roc_auc: fraction, fpr: fraction, fnr: fraction, recall: fraction, precision: fraction });
const descriptor = z.object({ id: z.string(), category: z.string(), title: z.string(), expected_path: z.string(), status: z.enum(["available", "unavailable"]), source: z.string().optional(), sha256: z.string().optional(), message: z.string().optional() });
export const catalogSchema = z.object({ artifacts: z.array(descriptor.extend({ row_count: z.number().int() })), offline_only: z.literal(true), published_metrics_available: z.boolean(), notes: z.array(z.string()) });
export const evidenceRowSchema = z.object({ id: z.number(), label: z.string(), model: z.string().nullable(), protocol: z.string().nullable(), representation: z.string().nullable(), training: z.string().nullable(), seed: z.union([z.number(), z.string()]).nullable(), subtype: z.string().nullable(), benign_run: z.union([z.string(), z.number()]).nullable(), metrics: metricsSchema, counts: z.record(z.string(), z.number().nullable()), confusion_matrix: z.array(z.array(z.number().int().nonnegative())).nullable(), derived: z.array(z.string()), raw: z.record(z.string(), z.unknown()) });
export const evidenceSchema = descriptor.extend({ rows: z.array(evidenceRowSchema), metadata: z.object({
  train_observations: z.number().int().positive(), test_observations: z.number().int().positive(),
  majority_baseline_accuracy: z.number().min(0).max(1), provenance: z.string(), split: z.string(),
}).optional() });
export const datasetsSchema = z.object({ datasets: z.array(z.object({ dataset: z.string(), status: z.string(), rows: z.number().optional(), labels: z.record(z.string(), z.number()).optional(), acquisition_runs: z.number().nullable().optional(), source: z.string().optional(), columns: z.array(z.string()).optional() })) });
export type EvidenceRow = z.infer<typeof evidenceRowSchema>;
export type Evidence = z.infer<typeof evidenceSchema>;
export const RESEARCH_UNAVAILABLE = "Offline research results are unavailable. Start the research API on port 8001, then retry. Operational detection remains independent.";
export async function fetchEvidence<T>(path: string, schema: z.ZodType<T>, signal?: AbortSignal): Promise<T> {
  try {
    const timeout = AbortSignal.timeout(15000);
    const response = await fetch(`${RESEARCH_BASE_URL}/api/v1/research/evidence${path}`, { cache: "no-store", signal: signal ? AbortSignal.any([signal, timeout]) : timeout });
    if (!response.ok) throw new Error("Research request failed");
    return schema.parse(await response.json());
  } catch { throw new Error(RESEARCH_UNAVAILABLE); }
}
export function filterEvidence(rows: EvidenceRow[], filters: Record<string, string>): EvidenceRow[] {
  return rows.filter(row => Object.entries(filters).every(([key, value]) => value === "All" || String(row[key as keyof EvidenceRow]) === value));
}
