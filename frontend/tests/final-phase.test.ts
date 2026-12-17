import test from "node:test";
import assert from "node:assert/strict";
import { fetchFinalPhase, robustnessSchema, igSchema, FINAL_PHASE_UNAVAILABLE } from "../src/lib/final-phase.ts";

test("final-phase client reports unavailable backend and invalid payloads", async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () => { throw new Error("offline"); };
    await assert.rejects(fetchFinalPhase("robustness", robustnessSchema), { message: FINAL_PHASE_UNAVAILABLE });
    globalThis.fetch = async () => new Response("{}", { status: 503 });
    await assert.rejects(fetchFinalPhase("xai/local", igSchema), { message: FINAL_PHASE_UNAVAILABLE });
    globalThis.fetch = async () => Response.json({ gaussian: [], fgsm: [] });
    await assert.rejects(fetchFinalPhase("robustness", robustnessSchema), { message: FINAL_PHASE_UNAVAILABLE });
  } finally { globalThis.fetch = original; }
});

test("real research API serves global/local IG and robustness", async () => {
  const global = await fetchFinalPhase("xai/global", igSchema);
  assert.equal(global.metadata.dos_windows, 217);
  assert.equal(global.ranking[0].feature, "dsb_spec");
  assert.equal((await fetchFinalPhase("xai/local", igSchema)).metadata.scope, "single research DoS window");
  const results = await fetchFinalPhase("robustness", robustnessSchema);
  assert.ok(results.gaussian.every(row => row.changed_predictions === 0));
  assert.equal(results.fgsm.find(row => row.fp + row.fn > 0)?.epsilon, .5);
});
