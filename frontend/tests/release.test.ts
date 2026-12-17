import test from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import { api, ApiError } from "../src/lib/api.ts";

test("transport failures are actionable and do not display raw response contents", async () => {
  const original = globalThis.fetch;
  const schema = z.object({ ready: z.literal(true) });
  try {
    globalThis.fetch = async () => { throw new TypeError("secret local network details"); };
    await assert.rejects(api("/test", schema), error => error instanceof ApiError && error.status === 0 && error.message.includes("Backend unavailable") && !error.message.includes("secret"));
    globalThis.fetch = async () => { throw new DOMException("private", "TimeoutError"); };
    await assert.rejects(api("/test", schema), /previous action may have completed/);
    globalThis.fetch = async () => new Response("Traceback: C:\\private\\file.py", { status: 500 });
    await assert.rejects(api("/test", schema), error => error instanceof ApiError && error.message.includes("unreadable") && !error.message.includes("private"));
    globalThis.fetch = async () => Response.json({ wrong: "private payload" });
    await assert.rejects(api("/test", schema), error => error instanceof ApiError && error.message.includes("expected contract") && !error.message.includes("private"));
  } finally { globalThis.fetch = original; }
});

test("research readiness and real malformed-input errors stay separate from production", async () => {
  const health = await api("/api/v1/research/health", z.object({ status: z.literal("ready"), occlusion_ready: z.literal(true),
    multiclass_ready: z.literal(true), multiclass_experimental: z.literal(true), production_detector: z.literal("binary_benign_vs_dos") }));
  assert.equal(health.status, "ready");
  await assert.rejects(api("/api/v1/research/multiclass/predict", z.unknown(), "POST", { observations: [] }), /96 research/);
  await assert.rejects(api("/api/v1/research/explain", z.unknown(), "POST", {}), /source indices/);
  await assert.rejects(api("/api/v1/predict", z.unknown(), "POST", {}), /33 required/);
});

test("every production HTML page includes the complete final limitations panel", async () => {
  for (const route of ["/", "/live-detection", "/telemetry-explorer", "/alert-timeline", "/explainable-ai", "/model-analytics", "/research-findings", "/system-architecture"]) {
    const response = await fetch(`http://localhost:3000${route}`);
    assert.equal(response.status, 200, route);
    const html = await response.text();
    for (const text of ["System scope and limitations", "not a connected physical EVSE", "universal 100% real-world accuracy", "poor strict unseen-run performance", "domain shift", "not causal explanation", "eBPF/perf", "Broader validation across hardware"]) {
      assert.ok(html.includes(text), `${route}: ${text}`);
    }
  }
});
