import { z } from "zod";
import { API_BASE_URL } from "./config.ts";
export class ApiError extends Error {
  readonly status: number;
  constructor(message: string, status: number) { super(message); this.status = status; }
}
export async function api<T>(path: string, schema: z.ZodType<T>, method = "GET", body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, { method, cache: "no-store",
      signal: AbortSignal.timeout(12000), headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body) });
  } catch (error) {
    const timedOut = error instanceof Error && ["TimeoutError", "AbortError"].includes(error.name);
    throw new ApiError(timedOut ? "Backend request timed out. Check service status before retrying; the previous action may have completed."
      : "Backend unavailable. Check that the local API is running and the configured URL is correct.", 0);
  }
  let data: unknown;
  try { data = await response.json(); }
  catch { throw new ApiError(`Backend returned an unreadable response (${response.status}). Check service status.`, response.status); }
  if (!response.ok) {
    const error = z.object({ error: z.object({ message: z.string() }) }).safeParse(data);
    throw new ApiError(error.success ? error.data.error.message : `Request failed (${response.status})`, response.status);
  }
  const parsed = schema.safeParse(data);
  if (!parsed.success) throw new ApiError("Backend response does not match the expected contract. Check that frontend and backend versions match.", response.status);
  return parsed.data;
}
