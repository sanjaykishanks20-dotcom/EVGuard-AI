import test from "node:test";
import assert from "node:assert/strict";
import { catalogSchema, evidenceSchema, fetchEvidence, filterEvidence, RESEARCH_UNAVAILABLE } from "../src/lib/research-evidence.ts";

test("research client rejects offline, HTTP errors and malformed metrics", async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () => { throw new Error("offline"); };
    await assert.rejects(fetchEvidence("", catalogSchema), { message: RESEARCH_UNAVAILABLE });
    globalThis.fetch = async () => new Response("private path", { status: 500 });
    await assert.rejects(fetchEvidence("/benchmarks", evidenceSchema), { message: RESEARCH_UNAVAILABLE });
    globalThis.fetch = async () => Response.json({ rows: [] });
    await assert.rejects(fetchEvidence("/benchmarks", evidenceSchema), { message: RESEARCH_UNAVAILABLE });
  } finally { globalThis.fetch = original; }
});

test("real evidence endpoints: all protocols, subtypes, representations and missing metrics", async () => {
  const catalog = await fetchEvidence("", catalogSchema);
  assert.equal(catalog.artifacts.length, 32);
  assert.ok(catalog.artifacts.every(item => item.status === "available"));
  const benchmarks = await fetchEvidence("/benchmarks", evidenceSchema);
  for (const protocol of ["Original", "Fold_1", "Fold_2"]) {
    assert.equal(filterEvidence(benchmarks.rows, { protocol }).length, 8);
  }
  assert.equal(filterEvidence(benchmarks.rows, { protocol: "Original", model: "Centralized DA-TCN" }).length, 1);
  const subtypes = await fetchEvidence("/subtypes", evidenceSchema);
  assert.equal(subtypes.rows.length, 14);
  assert.equal(filterEvidence(subtypes.rows, { benign_run: "2" }).length, 7);
  const improvements = await fetchEvidence("/temporal-final", evidenceSchema);
  assert.equal(new Set(improvements.rows.map(row => row.representation)).size, 6);
  const original = filterEvidence(improvements.rows, { protocol: "Original", representation: "Relative 6" })[0];
  assert.equal(original.metrics.fpr, 1);
  assert.equal(original.confusion_matrix, null);
  const summary = await fetchEvidence("/temporal-summary", evidenceSchema);
  assert.equal(summary.rows.length, 6);
  assert.equal(summary.rows[0].metrics.accuracy, null);
  const internal = await fetchEvidence("/cicev2025-internal", evidenceSchema);
  assert.equal(internal.rows.length, 6);
  assert.equal(new Set(internal.rows.map(row => row.label)).size, 6);
  assert.equal(internal.metadata?.majority_baseline_accuracy, .8914);
  assert.equal(internal.metadata?.train_observations, 3536);
  assert.equal(internal.metadata?.test_observations, 884);
  assert.equal(filterEvidence(internal.rows, { representation: "Relative features" }).length, 3);
});
