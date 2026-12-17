import { z } from "zod";

export const RESEARCH_BASE_URL = (process.env.NEXT_PUBLIC_RESEARCH_API_BASE_URL || "http://127.0.0.1:8001").replace(/\/$/, "");
export const FINAL_PHASE_UNAVAILABLE = "Final-phase research results are temporarily unavailable. Start the EVGuard research API on port 8001.";
const nonnegative = z.number().finite().nonnegative();
const fraction = nonnegative.max(1);
const metrics = z.object({ accuracy: fraction, precision: fraction, recall: fraction, f1: fraction,
  roc_auc: fraction, fpr: fraction, fnr: fraction, fp: nonnegative.int(), fn: nonnegative.int(), changed_predictions: nonnegative.int() });
export const robustnessSchema = z.object({
  gaussian: z.array(metrics.extend({ sigma: nonnegative })).nonempty(),
  fgsm: z.array(metrics.extend({ epsilon: nonnegative })).nonempty(),
  metadata: z.object({ input_space: z.string(), frozen_model: z.literal(true), test_windows: z.number().int().positive(), source: z.string() }),
});
export const igSchema = z.object({
  ranking: z.array(z.object({ feature: z.string(), importance: nonnegative })).length(33),
  metadata: z.object({ method: z.literal("Integrated Gradients"), scope: z.enum(["global", "single research DoS window"]),
    dos_windows: z.number().int().positive(), window_size: z.literal(10), features: z.literal(33),
    baseline: z.string(), output: z.string(), source: z.string(), frozen_model: z.literal(true) }),
  heatmap_path: z.string().regex(/^\/api\/v1\/research\/final-phase\/images\/(local|global)$/),
});
export async function fetchFinalPhase<T>(path: string, schema: z.ZodType<T>, signal?: AbortSignal): Promise<T> {
  try {
    const response = await fetch(`${RESEARCH_BASE_URL}/api/v1/research/final-phase/${path}`, {
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(12000)]) : AbortSignal.timeout(12000), cache: "no-store",
    });
    if (!response.ok) throw new Error("Research API error");
    return schema.parse(await response.json());
  } catch { throw new Error(FINAL_PHASE_UNAVAILABLE); }
}
