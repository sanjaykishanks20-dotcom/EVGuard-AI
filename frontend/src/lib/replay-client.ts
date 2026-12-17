import { api } from "./api.ts";
import { sessionSchema } from "./contracts.ts";
const base = "/api/v1/replay/sessions";
export type Control = "start" | "pause" | "stop" | "restart";
export const replayClient = {
  create: (speed: number, runs?: number[]) => api(base, sessionSchema, "POST", { observations_per_second: speed, ...(runs ? { run_ids: runs } : {}) }),
  status: (id: string) => api(`${base}/${encodeURIComponent(id)}`, sessionSchema),
  seek: (id: string, sourceIndex: number) => api(`${base}/${encodeURIComponent(id)}/seek`, sessionSchema, "POST", { source_index: sourceIndex }),
  control: (id: string, action: Control) => api(`${base}/${encodeURIComponent(id)}/${action}`, sessionSchema, "POST"),
  speed: (id: string, speed: number) => api(`${base}/${encodeURIComponent(id)}/speed`, sessionSchema, "POST", { observations_per_second: speed }),
  delete: (id: string) => api(`${base}/${encodeURIComponent(id)}`, sessionSchema, "DELETE"),
};
