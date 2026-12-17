import { z } from "zod";

const integer = z.number().int().nonnegative();
const finite = z.number().finite();
export const healthSchema = z.object({ status: z.literal("ok"), service: z.string(), mode: z.literal("inference-ready") });
export const modelSchema = z.object({ status: z.literal("ready"), model_name: z.string(),
  task: z.literal("binary_host_level_dos_detection"), classes: z.tuple([z.literal("Benign"), z.literal("DoS")]),
  num_features: z.literal(33), window_size: z.literal(10), stride: z.literal(1), threshold: z.literal(0.5),
  parameters: z.literal(69185), device: z.literal("cpu") });
export const sessionSchema = z.object({ session_id: z.string(), mode: z.literal("dataset_replay"),
  dataset_description: z.string(), status: z.enum(["idle", "playing", "paused", "stopped", "completed"]),
  generation: integer, event_sequence: integer, cursor: integer, next_source_index: integer.nullable(),
  current_run_id: integer.nullable(), selected_run_ids: z.array(integer), total_observations: integer,
  observations_per_second: finite.min(0.5).max(100), emitted_observations: integer, emitted_predictions: integer,
  buffer_size: integer.max(10), required_window_size: z.literal(10), window_ready: z.boolean() });
const base = z.object({ session_id: z.string(), mode: z.literal("dataset_replay"), generation: integer, event_sequence: integer });
export const FEATURES = ["irq_softirq_exit", "kmem_kmem_cache_alloc", "net_netif_rx", "strex_pass_spec", "l1d_cache_wr", "instructions", "inst_retired", "dsb_spec", "br_pred", "st_spec", "inst_spec", "br_immed_spec", "l1d_cache_rd", "mem_access_rd", "cpu-cycles", "exc_taken", "bus_cycles", "raw_syscalls_sys_enter", "L1-icache-load-misses", "rc_ld_spec", "l1i_cache_refill", "exc_svc", "strex_fail_spec", "sched_sched_stat_runtime", "ttbr_write_retired", "node-loads", "l2d_cache_refill_rd", "l2d_cache_rd", "l1d_tlb_refill", "bus_access_rd", "dTLB-load-misses", "l1d_tlb_refill_rd", "br_mis_pred"] as const;
const features = z.record(z.string(), z.union([finite, z.string(), z.null()])).refine(
  value => Object.keys(value).length === FEATURES.length && FEATURES.every(name => name in value), "Expected all 33 telemetry features");
export const telemetrySchema = base.extend({ event_type: z.literal("telemetry"), source_index: integer,
  run_id: integer, raw_row_id: integer, recorded_time: finite.nullable(), recorded_time_numeric: finite.nullable(),
  buffer_size: integer.max(10), required_window_size: z.literal(10), window_ready: z.boolean(), features });
const predictionFields = { run_id: integer, window_source_indices: z.array(integer).length(10),
  window_end_source_index: integer, window_end_raw_row_id: integer, recorded_time: finite.nullable(),
  prediction: z.enum(["Benign", "DoS"]), prediction_code: z.union([z.literal(0), z.literal(1)]),
  dos_probability: finite.min(0).max(1), threshold: z.literal(0.5), recorded_ground_truth: z.enum(["Benign", "DoS"]),
  recorded_ground_truth_code: z.union([z.literal(0), z.literal(1)]) };
export const predictionSchema = base.extend({ event_type: z.literal("prediction"), ...predictionFields });
export const alertSchema = base.extend({ ...predictionFields, event_type: z.literal("alert"), prediction: z.literal("DoS"), prediction_code: z.literal(1) });
export const eventSchema = z.discriminatedUnion("event_type", [
  sessionSchema.extend({ event_type: z.literal("replay_status") }), sessionSchema.extend({ event_type: z.literal("replay_complete") }),
  telemetrySchema, predictionSchema, alertSchema,
  base.extend({ event_type: z.literal("error"), code: z.string(), message: z.string() }),
]);
export type ModelInfo = z.infer<typeof modelSchema>;
export type Session = z.infer<typeof sessionSchema>;
export type Telemetry = z.infer<typeof telemetrySchema>;
export type Prediction = z.infer<typeof predictionSchema>;
export type Alert = z.infer<typeof alertSchema>;
export type ReplayEvent = z.infer<typeof eventSchema>;
export type SocketState = "idle" | "connecting" | "connected" | "reconnecting" | "disconnected";
export function parseEvent(data: string): ReplayEvent { return eventSchema.parse(JSON.parse(data)); }
