import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { FEATURES } from "../src/lib/contracts.ts";
import { parseCsv, validateCsv, inputTemplate, predictionPayload, MAX_CSV_BYTES } from "../src/lib/external-input.ts";
import { predictBinary, predictMulticlass, researchContract } from "../src/lib/external-inference.ts";
import { replayClient } from "../src/lib/replay-client.ts";
import { startCleanDemo } from "../src/lib/clean-demo.ts";
import { initialReplay, replayReducer } from "../src/lib/replay-state.ts";
import { replayValidation } from "../src/lib/replay-validation.ts";
import { connectReplay } from "../src/lib/socket.ts";

async function recordedRows(file: string, features: readonly string[], run: number, start?: number) {
  const lines = (await readFile(new URL(`../../${file}`, import.meta.url), "utf8")).trimEnd().split(/\r?\n/);
  const header = parseCsv(lines.shift()!)[0];
  const runIndex = header.indexOf("run_id"), rawIndex = header.indexOf("raw_row_id");
  return lines.map(line => parseCsv(line)[0]).filter(row => Number(row[runIndex]) === run && (start === undefined || Number(row[rawIndex]) >= start))
    .slice(0, 10).map(row => features.map(name => row[header.indexOf(name)]));
}
const csv = (features: readonly string[], rows: string[][]) => [features.join(","), ...rows.map(row => row.join(","))].join("\n");
async function until(predicate: () => boolean, timeout = 45000) {
  const deadline = Date.now() + timeout;
  while (!predicate()) { if (Date.now() > deadline) throw new Error("Timed out waiting for recorded replay"); await new Promise(resolve => setTimeout(resolve, 20)); }
}

test("external binary CSV: exact contract, rejection, ordering and real API", { timeout: 30000 }, async () => {
  const rows = await recordedRows("data/cleaned/binary_dos_benign_with_runs.csv", FEATURES, 6);
  const text = csv(FEATURES, rows), valid = validateCsv(text, FEATURES);
  assert.equal(valid.valid, true); assert.equal(valid.rows, 10); assert.equal(valid.found, 33);
  const result = await predictBinary(valid);
  assert.equal(result.prediction, "DoS"); assert.equal(result.threshold, .5);
  assert.deepEqual(Object.keys(predictionPayload(valid)), ["observations"]);
  assert.equal("target" in predictionPayload(valid).observations[0], false);
  const reversed = validateCsv(csv([...FEATURES].reverse(), rows.map(row => [...row].reverse())), FEATURES);
  assert.deepEqual(predictionPayload(reversed), predictionPayload(valid));
  assert.deepEqual(await predictBinary(reversed), result);
  for (const bad of [csv(FEATURES, rows.slice(0, 9)), csv(FEATURES, [...rows, rows[0]]),
    csv(FEATURES.slice(1), rows.map(row => row.slice(1))),
    csv([...FEATURES, FEATURES[0]], rows.map(row => [...row, row[0]])),
    csv([...FEATURES, "target"], rows.map(row => [...row, "1"])),
    csv(FEATURES, rows.map((row, i) => i ? row : ["NaN", ...row.slice(1)])),
    csv(FEATURES, rows.map((row, i) => i ? row : ["", ...row.slice(1)])),
    '"unclosed', inputTemplate(FEATURES), "x".repeat(MAX_CSV_BYTES + 1)]) {
    const check = validateCsv(bad, FEATURES); assert.equal(check.valid, false); assert.throws(() => predictionPayload(check));
  }
  assert.deepEqual(parseCsv('\uFEFF"a","b"\r\n"1","2"\r\n'), [["a", "b"], ["1", "2"]]);
  assert.throws(() => parseCsv('"a"x,b'));
  assert.equal(parseCsv(inputTemplate(FEATURES)).length, 11);
});

test("external multiclass uses saved 96 feature order and authoritative known window", { timeout: 30000 }, async () => {
  const contract = await researchContract();
  const artifact = parseCsv(await readFile(new URL("../../notebooks/results/multiclass_80_20/FINAL_multiclass_80_20_features.csv", import.meta.url), "utf8"));
  assert.deepEqual(contract.features, artifact.slice(1).map(row => row[0]));
  const predictions = parseCsv(await readFile(new URL("../../notebooks/results/multiclass_80_20/FINAL_multiclass_80_20_predictions.csv", import.meta.url), "utf8"));
  const saved = Object.fromEntries(predictions[0].map((key, i) => [key, predictions[1][i]]));
  const rows = await recordedRows("data/cleaned/multiclass_4class_raw_clean.csv", contract.features, Number(saved.run_id), Number(saved.start_raw_row_id));
  const text = csv(contract.features, rows);
  const check = validateCsv(text, contract.features); assert.equal(check.valid, true);
  const result = await predictMulticlass(check);
  assert.equal(result.prediction_code, Number(saved.predicted_class));
  assert.equal(result.experimental, true); assert.equal(result.production_ready, false);
  const keys = ["prob_benign", "prob_dos", "prob_recon", "prob_cryptojacking"];
  Object.values(result.probabilities).forEach((value, i) => assert.ok(Math.abs(value - Number(saved[keys[i]])) <= 1e-6));
  assert.equal(validateCsv(text, FEATURES).valid, false);
  assert.equal(validateCsv(inputTemplate(FEATURES), contract.features).valid, false);
  assert.equal(parseCsv(inputTemplate(contract.features))[0].length, 96);
});

test("real run transition metadata and clean-demo lifecycle", { timeout: 60000 }, async () => {
  let session = await replayClient.create(100, [4, 6]);
  let state = replayReducer(initialReplay, { type: "session", session });
  let connected = false, boundaryWarmup = false;
  const errors: string[] = [];
  const stop = connectReplay(session.session_id, event => {
    state = replayReducer(state, { type: "event", event });
    const view = replayValidation(state);
    if (event.event_type === "telemetry" && view.transition && event.buffer_size === 1) {
      boundaryWarmup = true; assert.equal(view.transition.from, 4); assert.equal(view.transition.to, 6);
      assert.equal(view.previous?.recorded_ground_truth, "Benign"); assert.equal(view.next, undefined); assert.equal(view.valid, null);
    }
  }, status => { connected = status === "connected"; }, error => errors.push(error));
  try {
    await until(() => connected); await replayClient.control(session.session_id, "start");
    await until(() => state.session?.status === "completed");
    assert.equal(boundaryWarmup, true);
    const view = replayValidation(state);
    assert.equal(view.next?.recorded_ground_truth, "DoS");
    assert.equal(view.valid?.prediction_code, view.valid?.recorded_ground_truth_code);
    assert.equal(state.session!.emitted_observations - state.session!.emitted_predictions, 18);
    state = replayReducer(state, { type: "gap" }); assert.equal(state.incomplete, true);
    const old = session.session_id;
    session = await startCleanDemo(old, () => { stop(); state = replayReducer(state, { type: "clear" }); });
    assert.equal(state.history.length + state.alerts.length + state.telemetryHistory.length, 0);
    assert.equal(state.incomplete, false); assert.equal(state.prediction, null);
    assert.notEqual(session.session_id, old); assert.equal(session.status, "idle");
    assert.equal(session.cursor, 0); assert.equal(session.buffer_size, 0); assert.equal(session.observations_per_second, 5);
    await assert.rejects(() => replayClient.status(old));
    assert.deepEqual(errors, []);
  } finally { stop(); await replayClient.delete(session.session_id); }
});

test("production HTML presents all input mode controls and replay default", async () => {
  const response = await fetch("http://localhost:3000/live-detection"); assert.equal(response.status, 200);
  const html = await response.text();
  for (const text of ["Dataset Replay", "External Binary Window", "Experimental Multiclass Window", "Start Clean Demo", "Replay validation", "first 9 observations"]) assert.ok(html.includes(text), text);
  assert.ok(html.includes('aria-pressed="true"'));
});
