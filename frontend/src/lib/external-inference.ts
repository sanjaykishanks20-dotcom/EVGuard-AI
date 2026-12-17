import { z } from "zod";
import { api } from "./api.ts";
import { predictionPayload, type ContractCheck } from "./external-input.ts";

const probability = z.number().finite().min(0).max(1);
export const binaryResultSchema = z.object({ prediction: z.enum(["Benign", "DoS"]), prediction_code: z.union([z.literal(0), z.literal(1)]),
  dos_probability: probability, threshold: z.literal(.5), window_size: z.literal(10) });
export const researchContractSchema = z.object({ features: z.array(z.string()).length(96), num_features: z.literal(96), window_size: z.literal(10), experimental: z.literal(true) });
export const multiclassResultSchema = z.object({ experimental: z.literal(true), production_ready: z.literal(false),
  zero_day_detection: z.literal(false), unseen_class_detection: z.literal(false), protocol: z.literal("within_run_chronological_60_20_20"),
  parameters: z.literal(73412), num_features: z.literal(96), window_size: z.literal(10),
  prediction: z.enum(["Benign", "DoS", "Reconnaissance", "Cryptojacking"]), prediction_code: z.number().int().min(0).max(3),
  probabilities: z.object({ Benign: probability, DoS: probability, Reconnaissance: probability, Cryptojacking: probability })
}).refine(value => Math.abs(Object.values(value.probabilities).reduce((a, b) => a + b, 0) - 1) < 1e-5);
export type BinaryResult = z.infer<typeof binaryResultSchema>;
export type MulticlassResult = z.infer<typeof multiclassResultSchema>;
export const predictBinary = (check: ContractCheck) => api("/api/v1/predict", binaryResultSchema, "POST", predictionPayload(check));
export const predictMulticlass = (check: ContractCheck) => api("/api/v1/research/multiclass/predict", multiclassResultSchema, "POST", predictionPayload(check));
export const researchContract = () => api("/api/v1/research/multiclass/contract", researchContractSchema);
