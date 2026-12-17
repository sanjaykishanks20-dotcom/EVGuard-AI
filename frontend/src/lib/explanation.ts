import { z } from "zod";
import { api } from "./api.ts";
import { FEATURES, type Prediction, type Session } from "./contracts.ts";

const probability = z.number().finite().min(0).max(1);
const sensitivity = z.object({ occluded_probability: probability, delta: z.number().finite().min(-1).max(1) });
export const explanationSchema = z.object({
  method: z.literal("training_median_occlusion"), dos_probability: probability,
  prediction: z.enum(["Benign", "DoS"]), threshold: z.literal(.5), baseline_probability: probability,
  baseline: z.string(), delta_definition: z.string(), prediction_unchanged: z.literal(true),
  session_id: z.string(), generation: z.number().int().nonnegative(), run_id: z.number().int(),
  source_indices: z.array(z.number().int().nonnegative()).length(10),
  features: z.array(sensitivity.extend({ feature: z.string() })).length(33)
    .refine(items => items.every((item, i) => item.feature === FEATURES[i])),
  timesteps: z.array(sensitivity.extend({ observation: z.number().int().min(1).max(10) })).length(10),
});
export type Explanation = z.infer<typeof explanationSchema>;
export function explanationKey(session: Pick<Session, "session_id" | "generation">, indices: number[]) {
  return `${session.session_id}:${session.generation}:${indices.join(",")}`;
}
export async function explainPrediction(session: Session, prediction: Prediction) {
  const result = await api("/api/v1/research/explain", explanationSchema, "POST", {
    session_id: session.session_id, generation: session.generation, source_indices: prediction.window_source_indices,
  });
  if (explanationKey(result, result.source_indices) !== explanationKey(session, prediction.window_source_indices)
    || result.dos_probability !== prediction.dos_probability || result.prediction !== prediction.prediction) {
    throw new Error("Explanation does not match the selected replay prediction. Refresh the current window.");
  }
  return result;
}
