import test from "node:test";
import assert from "node:assert/strict";
import { api } from "../src/lib/api.ts";
import { FEATURES, healthSchema, modelSchema, parseEvent, type ReplayEvent, type Telemetry } from "../src/lib/contracts.ts";
import { replayClient } from "../src/lib/replay-client.ts";
import { connectReplay } from "../src/lib/socket.ts";
import { initialReplay, replayReducer, TELEMETRY_LIMIT, PREDICTION_LIMIT } from "../src/lib/replay-state.ts";
import { alertSummary, featureRows, filterAlerts, numericTelemetry, telemetryPoints } from "../src/lib/operational.ts";
import { explainPrediction } from "../src/lib/explanation.ts";

const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
async function until(predicate: () => boolean, timeout = 20000) {
 const end = Date.now() + timeout;
 while (!predicate()) { if (Date.now() > end) throw new Error("Timed out waiting for real replay events"); await delay(20); }
}
test("real backend: health, model, warm-up, alerts, controls, reconnect, completion and deletion", { timeout: 90000 }, async () => {
 assert.equal((await api("/api/v1/health", healthSchema)).status, "ok");
 assert.equal((await api("/api/v1/model", modelSchema)).parameters, 69185);
 assert.throws(() => parseEvent('{"event_type":"prediction"}'));
 assert.throws(() => parseEvent("invalid json"));
 const session = await replayClient.create(5, [6]);
 const NativeWebSocket = globalThis.WebSocket;
 const sockets: WebSocket[] = [];
 let peakSockets = 0;
 globalThis.WebSocket = class extends NativeWebSocket {
   constructor(url: string | URL, protocols?: string | string[]) {
     super(url, protocols); sockets.push(this);
     peakSockets = Math.max(peakSockets, sockets.filter(s => s.readyState < 2).length);
   }
 };
 let state = replayReducer(initialReplay, { type: "session", session });
 const events: ReplayEvent[] = []; const errors: string[] = [];
 let connected = false; let stop = () => {};
 const attach = () => connectReplay(session.session_id, event => {
   events.push(event); state = replayReducer(state, { type: "event", event });
   if (event.event_type === "telemetry" && event.buffer_size < 10) assert.equal(state.prediction, null);
 }, status => { connected = status === "connected"; }, error => errors.push(error));
 try {
   stop = attach(); await until(() => connected && events.length > 0);
   await replayClient.control(session.session_id, "start");
   try { await until(() => state.history.length >= 2, 30000); }
   catch (error) { console.log({ errors, receivedTypes: events.map(e => e.event_type), session: state.session, latestError: state.error }); throw error; }
   const first = events.filter(e => e.event_type === "telemetry").slice(0, 10);
   assert.deepEqual(first.map(e => e.buffer_size), [1,2,3,4,5,6,7,8,9,10]);
   assert.deepEqual(first.map(e => e.window_ready), [false,false,false,false,false,false,false,false,false,true]);
   const firstPrediction = events.find(e => e.event_type === "prediction");
   assert.ok(firstPrediction?.event_type === "prediction");
   assert.equal(firstPrediction.window_end_source_index, first[9].source_index);
   assert.equal(firstPrediction.window_source_indices.length, 10);
   assert.ok(state.alerts.length > 0, "Real DoS run emits alerts");
   assert.equal(state.alertCount, events.filter(e => e.event_type === "alert").length);
   const deduplicated = replayReducer(state, { type: "event", event: events.at(-1)! });
   assert.equal(deduplicated, state);
   assert.equal((await replayClient.control(session.session_id, "pause")).status, "paused");
   await delay(100); const count = state.history.length; await delay(300); assert.equal(state.history.length, count);
   assert.equal((await replayClient.speed(session.session_id, 20)).observations_per_second, 20);
   await replayClient.control(session.session_id, "start");
   await until(() => state.history.length > count);
   stop(); connected = false; state = replayReducer(state, { type: "gap" });
   const received = events.length; await delay(200); assert.equal(events.length, received);
   stop = attach(); await until(() => connected && events.length > received);
   assert.equal(state.incomplete, true);
   assert.equal((await replayClient.control(session.session_id, "stop")).status, "stopped");
   const restarted = await replayClient.control(session.session_id, "restart");
   state = replayReducer(state, { type: "session", session: restarted });
   assert.equal(state.prediction, null); assert.equal(state.history.length, 0);
   assert.equal(restarted.cursor, 0); assert.equal(restarted.buffer_size, 0);
   await replayClient.speed(session.session_id, 100);
   await replayClient.control(session.session_id, "start");
   await until(() => state.session?.status === "completed", 30000);
   assert.equal(state.session?.cursor, state.session?.total_observations);
   assert.equal(state.history.length, state.session!.total_observations - 9);
   assert.equal(state.alertCount, state.dos);
   const explanation = await explainPrediction(state.session!, state.prediction!);
   assert.equal(explanation.dos_probability, state.prediction!.dos_probability);
   assert.equal(explanation.features.length, 33);
   assert.equal(explanation.timesteps.length, 10);
   assert.equal(explanation.prediction_unchanged, true);
   const socketCount = sockets.length;
   const eventCount = events.length;
   sockets.at(-1)!.close(4001, "Integration transport interruption");
   await until(() => sockets.length > socketCount && connected && events.length > eventCount);
   assert.equal(peakSockets, 1, "Only one connecting/open WebSocket is active");
   assert.equal(state.history.length, state.session!.total_observations - 9, "Reconnect status does not duplicate predictions");
   assert.equal(errors.length, 0, errors.join("; "));
   assert.equal(state.telemetryHistory.length, state.session!.total_observations);
   assert.equal(state.alerts.length, state.alertCount, "Completion retains all received alerts within the limit");
   const selected = ["cpu-cycles", "instructions"] as const;
   const points = telemetryPoints(state.telemetryHistory, selected);
   assert.equal(points.length, state.telemetryHistory.length);
   for (let i = 0; i < points.length; i++) {
     for (const name of selected) assert.equal((points[i] as Record<string, unknown>)[name], numericTelemetry(state.telemetryHistory[i].features[name]));
   }
   assert.deepEqual(featureRows(state.telemetry, "", "contract").map(row => row.name), [...FEATURES]);
   assert.ok(featureRows(state.telemetry, "cache", "name").every(row => row.name.toLowerCase().includes("cache")));
   const sorted = featureRows(state.telemetry, "", "ascending").map(row => numericTelemetry(row.value)).filter(value => value !== null);
   assert.deepEqual(sorted, [...sorted].sort((a, b) => a - b));
   assert.equal(filterAlerts(state.alerts, "", 0, null).length, state.alertCount);
   assert.equal(filterAlerts(state.alerts, String(firstPrediction.run_id), 0, 30).length, 30);
   const observedMax = Math.max(...state.alerts.map(alert => alert.dos_probability));
   assert.ok(filterAlerts(state.alerts, "", observedMax, null).every(alert => alert.dos_probability >= observedMax));
   assert.deepEqual(filterAlerts(state.alerts, "no-such-run", 0, null), []);
   assert.equal(alertSummary(state.alerts, firstPrediction.run_id).maximum, observedMax);
   console.log(JSON.stringify({ observations: state.session?.cursor, predictions: state.history.length, dos: state.dos, alerts: state.alertCount, warmup: "1–9; prediction at 10", reconnect: "future events only; no duplicates" }));
   const oldGenerationEvent = events.at(-1)!;
   const sought = await replayClient.seek(session.session_id, first[0].source_index);
   state = replayReducer(state, { type: "session", session: sought });
   assert.equal(sought.status, "paused"); assert.equal(sought.buffer_size, 0);
   assert.equal(state.telemetryHistory.length, 0); assert.equal(state.alerts.length, 0);
   assert.equal(state.history.length, 0); assert.equal(state.prediction, null);
   assert.equal(replayReducer(state, { type: "event", event: oldGenerationEvent }), state);
   await replayClient.control(session.session_id, "start");
   await until(() => state.session?.status === "completed");
   assert.equal(state.history.length, sought.total_observations - 9);
 } finally { stop(); globalThis.WebSocket = NativeWebSocket; await replayClient.delete(session.session_id); }
 await assert.rejects(() => replayClient.status(session.session_id));
});

test("production frontend serves operational and research pages", async () => {
 const base = process.env.FRONTEND_URL ?? "http://localhost:3000";
 const home = await fetch(base); assert.equal(home.status, 200);
 const html = await home.text();
 for (const label of ["Command Center", "DATASET REPLAY", "Waiting for replay", "No alerts received"]) assert.ok(html.includes(label), label);
 for (const [route, label] of [["live-detection", "Waiting for temporal window"], ["telemetry-explorer", "Production input features"], ["alert-timeline", "No attack alerts received for this replay yet."]]) {
   const response = await fetch(`${base}/${route}`); assert.equal(response.status, 200);
   const page = await response.text(); assert.ok(page.includes(label)); assert.ok(page.includes("DATASET REPLAY"));
   assert.ok(!page.includes("COMING IN PHASE"));
   if (route === "telemetry-explorer") for (const feature of FEATURES) assert.ok(page.includes(feature));
 }
 for (const [route, label] of [["explainable-ai", "No valid 10-observation window available for explanation."], ["model-analytics", "Perfect performance on the defined run-held-out binary test split."], ["research-findings", "Not unseen-run deployment performance"], ["system-architecture", "PROPOSED FUTURE LIVE DEPLOYMENT"]]) {
   const response = await fetch(`${base}/${route}`); assert.equal(response.status, 200);
   const page = await response.text();
   assert.ok(page.includes(label), route);
   assert.ok(!page.includes("COMING IN PHASE"));
 }
 assert.equal((await fetch(`${base}/missing-page`)).status, 404);
});

test("real multi-run telemetry: boundaries, bounded history, metadata separation and alert provenance", { timeout: 90000 }, async () => {
 const session = await replayClient.create(100, [4, 6]);
 let state = replayReducer(initialReplay, { type: "session", session });
 const telemetry: Telemetry[] = [];
 let alertEvents = 0;
 const errors: string[] = [];
 let ready = false;
 const stop = connectReplay(session.session_id, event => {
   state = replayReducer(state, { type: "event", event });
   if (event.event_type === "replay_status") ready = true;
   if (event.event_type === "telemetry") telemetry.push(event);
   if (event.event_type === "alert") alertEvents++;
   if (event.event_type === "prediction") assert.equal(state.alertCount, alertEvents, "Predictions do not synthesize alerts");
 }, () => {}, message => errors.push(message));
 try {
   await until(() => ready);
   await replayClient.control(session.session_id, "start");
   await until(() => state.session?.status === "completed", 75000);
   assert.equal(errors.length, 0, errors.join("; "));
   assert.equal(telemetry.length, session.total_observations);
   assert.equal(state.telemetryHistory.length, Math.min(TELEMETRY_LIMIT, telemetry.length));
   assert.ok(state.history.length <= PREDICTION_LIMIT);
   assert.equal(state.alertCount, alertEvents);
   const boundary = telemetry.findIndex((event, i) => i > 0 && telemetry[i - 1].run_id !== event.run_id);
   assert.ok(boundary > 0);
   assert.equal(telemetry[boundary].buffer_size, 1);
   for (const event of telemetry) {
     assert.deepEqual(Object.keys(event.features).sort(), [...FEATURES].sort());
     for (const field of ["run_id", "raw_row_id", "recorded_time", "recorded_ground_truth"]) assert.ok(!(field in event.features));
   }
   const acrossBoundary = telemetryPoints(telemetry.slice(boundary - 1, boundary + 1), ["cpu-cycles"]);
   assert.equal(acrossBoundary.length, 3);
   assert.equal((acrossBoundary[1] as Record<string, unknown>)["cpu-cycles"], null);
   const acrossMissingObservation = telemetryPoints([telemetry[0], telemetry[2]], ["cpu-cycles"]);
   assert.equal((acrossMissingObservation[1] as Record<string, unknown>)["cpu-cycles"], null);
   console.log(JSON.stringify({ multiRunObservations: telemetry.length, retainedTelemetry: state.telemetryHistory.length, retainedPredictions: state.history.length, alerts: alertEvents, boundarySource: telemetry[boundary].source_index }));
 } finally { stop(); await replayClient.delete(session.session_id); }
});
