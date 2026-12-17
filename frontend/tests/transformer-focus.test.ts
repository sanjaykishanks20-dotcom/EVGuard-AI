import test from "node:test";
import assert from "node:assert/strict";
import { fetchEvidence, evidenceSchema, catalogSchema, filterEvidence } from "../src/lib/research-evidence.ts";
import { presentationRows, transformerArtifactIds } from "../src/lib/research-presentation.ts";

test("primary Transformer scope retains exact metrics and comparisons retain all evidence", async () => {
  const catalog = await fetchEvidence("", catalogSchema);
  assert.equal(catalog.artifacts.length, 32);
  const primary = catalog.artifacts.filter(item => transformerArtifactIds.has(item.id));
  assert.equal(primary.length, 13);
  assert.deepEqual(primary.filter(item => item.category === "cross").map(item => item.id), ["feature-transformer", "cicev2025-internal"]);
  for (const artifact of primary) {
    const evidence = await fetchEvidence(`/${artifact.id}`, evidenceSchema);
    const before = JSON.stringify(evidence.rows);
    const visible = presentationRows(evidence.rows, false);
    assert.ok(visible.length > 0);
    assert.ok(visible.every(row => row.model === null || row.model.includes("Transformer")));
    assert.equal(JSON.stringify(evidence.rows), before, "Presentation must not mutate the source rows");
    assert.deepEqual(presentationRows(evidence.rows, true), evidence.rows);
  }
  const internal = await fetchEvidence("/cicev2025-internal", evidenceSchema);
  assert.equal(presentationRows(internal.rows, false).length, 2);
  assert.equal(presentationRows(internal.rows, true).length, 6);
  assert.equal(filterEvidence(presentationRows(internal.rows, false), { representation: "Relative features" })[0].metrics.accuracy,
    internal.rows.find(row => row.model === "Feature Transformer" && row.representation === "Relative features")!.metrics.accuracy);
});

test("primary pages lead with Transformer and supporting models have a dedicated route", async () => {
  for (const path of ["/", "/model-analytics", "/research-findings"]) {
    const response = await fetch(`http://localhost:3000${path}`);
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.ok(html.includes("Temporal Transformer"));
    for (const baseline of ["Logistic Regression", "Random Forest", "XGBoost", "LightGBM", "CatBoost", "Extra Trees", "CNN-LSTM", "DA-TCN"]) {
      assert.ok(!html.includes(baseline), `${path} must not promote ${baseline}`);
    }
  }
  const comparison = await fetch("http://localhost:3000/comparative-benchmarking");
  assert.equal(comparison.status, 200);
  const html = await comparison.text();
  assert.ok(html.includes("Comparative Benchmarking"));
  assert.ok(html.includes("Logistic Regression"));
  assert.ok(html.includes("CNN-LSTM"));
  assert.ok(html.includes("System scope and limitations"));
});
