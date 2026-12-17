import { ApiError } from "./api.ts";
import { replayClient } from "./replay-client.ts";

/** Explicit user reset: delete old backend session before clearing and creating idle. */
export async function startCleanDemo(id: string | undefined, clear: () => void) {
  if (id) {
    try { await replayClient.delete(id); }
    catch (error) { if (!(error instanceof ApiError && error.status === 404)) throw error; }
  }
  clear();
  return replayClient.create(5);
}
