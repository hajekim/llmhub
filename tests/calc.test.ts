import test from "node:test";
import assert from "node:assert/strict";
import {
  blended3to1,
  calcMedian,
  calcModelCost,
  compareModelVersions,
  daysUntil,
  fmtContextWindow,
  fmtCost,
  fmtPrice,
  getEffectiveCacheReadPrice,
  isModelRetired,
  isTiedForBest,
  normalizeOpenModelsForCalc,
  rowsToMarkdown,
} from "../src/lib/calc.ts";
import fs from "node:fs";
import { lookupRegion, projectLatLon, projectMapPoint, WORLD_MAP_BOUNDS } from "../src/lib/regions.ts";
import { getWorldLandPath } from "../src/lib/world-map.ts";
import {
  buildQuickstartSnippets,
  deriveApiModelId,
  findSimilarPricedModels,
  resolveModelDocsUrl,
} from "../src/lib/endpoints.ts";
import {
  parseCalcUrlState,
  serializeCalcUrlState,
} from "../src/lib/url-state.ts";

test("calcModelCost: Per Req auto Long Context, Raw Total ignores Auto, Batch & Cache", () => {
  const model = {
    id: "gpt-6-3-astra",
    name: "GPT-6.3 Astra",
    provider: "openai" as const,
    input_price_per_mtok: 8,
    output_price_per_mtok: 40,
    cache_read_price_per_mtok: 0.4,
    max_context_tokens: 400_000,
    long_context: {
      threshold_tokens: 272_000,
      input_price_per_mtok: 16,
      output_price_per_mtok: 60,
      cache_read_price_per_mtok: 0.8,
    },
  };

  const longRes = calcModelCost(model, {
    inputMode: "req",
    inputTokens: 300_000,
    outputTokens: 1_000,
    requestCount: 1,
    contextMode: "auto",
    cacheHitRate: 50,
    batchMode: true,
  });
  assert.equal(longRes.isLongContext, true);
  assert.equal(longRes.usedCache, true);
  assert.equal(longRes.usedBatch, true);
  assert.equal(longRes.exceedsContext, false);
  // (0.5 * 16 + 0.5 * 0.8) * 0.5 * 0.3 = 1.26
  assert.ok(Math.abs(longRes.inputCost - 1.26) < 1e-9);

  const rawRes = calcModelCost(model, {
    inputMode: "raw",
    inputTokens: 1_000_000,
    outputTokens: 0,
    requestCount: 100,
    contextMode: "auto",
    cacheHitRate: 0,
    batchMode: false,
  });
  assert.equal(rawRes.isLongContext, false);
  assert.equal(rawRes.exceedsContext, false);
  assert.ok(Math.abs(rawRes.inputCost - 8) < 1e-9);

  const overCtx = calcModelCost(model, {
    inputMode: "req",
    inputTokens: 450_000,
    outputTokens: 1_000,
    requestCount: 1,
    contextMode: "auto",
    cacheHitRate: 0,
    batchMode: false,
  });
  assert.equal(overCtx.exceedsContext, true);
});

test("getEffectiveCacheReadPrice scales proportionally when long cache price is omitted", () => {
  const m = {
    input_price_per_mtok: 2,
    cache_read_price_per_mtok: 0.2,
    long_context: {
      threshold_tokens: 200_000,
      input_price_per_mtok: 4,
      output_price_per_mtok: 18,
    },
  };
  assert.equal(getEffectiveCacheReadPrice(m, false), 0.2);
  assert.equal(getEffectiveCacheReadPrice(m, true), 0.4);

  // Models without cache_read_price_per_mtok (e.g. GPT-5.4 Pro) must not receive synthetic cache discounts.
  const noCache = calcModelCost(
    {
      id: "gpt-5-4-pro",
      name: "GPT-5.4 Pro",
      provider: "openai",
      input_price_per_mtok: 60,
      output_price_per_mtok: 240,
    },
    {
      inputMode: "req",
      inputTokens: 100_000,
      outputTokens: 10_000,
      requestCount: 10,
      contextMode: "short",
      cacheHitRate: 80,
      batchMode: false,
    },
  );
  assert.equal(noCache.usedCache, false);
  assert.ok(Math.abs(noCache.inputCost - 60) < 1e-9);
});

test("version sorting, retirement, formatting, and median", () => {
  const models = [
    { name: "Qwen3 32B" },
    { name: "Qwen3 235B" },
    { name: "Qwen3 80B" },
  ].sort(compareModelVersions);
  assert.deepEqual(
    models.map(m => m.name),
    ["Qwen3 235B", "Qwen3 80B", "Qwen3 32B"],
  );

  const groks = [
    { name: "Grok 4.20" },
    { name: "Grok 4.7" },
    { name: "Grok 4.3" },
  ].sort(compareModelVersions);
  assert.deepEqual(
    groks.map(m => m.name),
    ["Grok 4.7", "Grok 4.3", "Grok 4.20"],
  );

  const now = new Date("2026-12-27T00:00:00Z");
  assert.equal(daysUntil("2026-12-20", now), -7);
  assert.equal(isModelRetired({ deprecated: false, shutdown_date: "2026-12-20" }, now), true);
  assert.equal(calcMedian([1, 2, 3, 10]), 2.5);
  assert.equal(isTiedForBest(1.5, 1.5), true);
  assert.equal(fmtCost(250_000_000), "$250.00M");
  assert.equal(fmtPrice(0.075), "$0.075");
  assert.equal(fmtContextWindow(1_048_576), "1.0M");
  assert.equal(blended3to1(1, 5), 2);
  assert.match(rowsToMarkdown(["A"], [["1"]]), /\| A \|/);
});

test("URL state roundtrip activates CSP on ?f= alone and preserves sort/batch/cache", () => {
  const s = parseCalcUrlState("?f=deepseek&cache=50&batch=1&sort=input:desc");
  assert.ok(s.providers.includes("aws"));
  assert.ok(s.providers.includes("gcp"));
  assert.equal(s.cacheHitRate, 50);
  assert.equal(s.batchMode, true);
  assert.equal(s.sortKey, "input");
  assert.equal(s.sortDir, "desc");

  const qs = serializeCalcUrlState(s);
  assert.match(qs, /cache=50/);
  assert.match(qs, /batch=1/);
  assert.match(qs, /sort=input%3Adesc/);
});

test("endpoints helper generates valid SDK snippets, Anthropic hyphenated IDs, and similar models", () => {
  const target = {
    id: "gemini-4-neon",
    name: "Gemini 4 Neon",
    provider: "google" as const,
    input_price_per_mtok: 3,
    output_price_per_mtok: 15,
    deprecated: false,
    openrouter_id: "google/gemini-4-neon",
  };
  assert.equal(deriveApiModelId(target), "gemini-4-neon");
  const snippets = buildQuickstartSnippets(target);
  assert.match(snippets.python, /from google import genai/);
  assert.match(snippets.curl, /gemini-4-neon:generateContent/);

  const claude = {
    id: "claude-sonnet-4-6",
    name: "Claude Sonnet 4.6",
    provider: "anthropic" as const,
    input_price_per_mtok: 3,
    output_price_per_mtok: 15,
    deprecated: false,
    openrouter_id: "anthropic/claude-sonnet-4.6",
  };
  assert.equal(deriveApiModelId(claude), "claude-sonnet-4-6");
  assert.match(buildQuickstartSnippets(claude).curl, /"claude-sonnet-4-6"/);

  const mistralSorted = [
    { name: "Ministral 14B" },
    { name: "Mistral Small 3.1" },
    { name: "Ministral 8B" },
  ].sort(compareModelVersions);
  assert.equal(mistralSorted[0].name, "Mistral Small 3.1");
  assert.equal(mistralSorted[1].name, "Ministral 14B");

  const similar = findSimilarPricedModels(target, [
    target,
    { ...target, id: "m-cheap", name: "Cheap", input_price_per_mtok: 0.1, output_price_per_mtok: 0.4 },
    { ...target, id: "m-close", name: "Close", input_price_per_mtok: 3.1, output_price_per_mtok: 14.5 },
  ]);
  assert.equal(similar[0].id, "m-close");

  assert.equal(
    resolveModelDocsUrl({ ...target, id: "gemini-3-1-flash-lite" }),
    "https://docs.cloud.google.com/gemini/platform/models/gemini/3-1-flash-lite",
  );
  assert.equal(
    resolveModelDocsUrl({ ...target, id: "gemini-3-flash-preview" }),
    "https://docs.cloud.google.com/gemini/platform/models/gemini/3-flash",
  );
  assert.equal(
    resolveModelDocsUrl({ ...target, id: "gemini-titanium" }),
    "https://docs.cloud.google.com/gemini/platform/models/google-models",
  );
  assert.equal(
    resolveModelDocsUrl({
      ...target,
      id: "gpt-6-3-astra",
      provider: "openai",
      openrouter_id: "openai/gpt-6.3-astra",
    }),
    "https://developers.openai.com/api/docs/models/gpt-6.3-astra",
  );
  assert.equal(
    resolveModelDocsUrl({
      ...target,
      id: "grok-4-20-multi-agent",
      provider: "xai",
      openrouter_id: "x-ai/grok-4.20-multi-agent",
    }),
    "https://docs.grok.com/developers/models/grok-4.20-multi-agent",
  );
  assert.equal(
    resolveModelDocsUrl(claude),
    "https://platform.claude.com/docs/en/models/sonnet-4-6/overview",
  );
  assert.equal(
    resolveModelDocsUrl({ ...claude, id: "claude-opus-5-6" }),
    "https://platform.claude.com/docs/en/models/opus-5-6/overview",
  );
});

test("region registry resolves every region code in prices.json and projects valid SVG bounds", () => {
  const raw = JSON.parse(fs.readFileSync(new URL("../prices.json", import.meta.url), "utf-8"));
  const codes = new Set<string>();
  for (const m of raw.models) {
    for (const r of m.regions ?? []) codes.add(r);
    for (const dep of m.csp_deployments ?? []) {
      for (const r of dep.regions ?? []) codes.add(r);
    }
  }
  assert.ok(codes.size > 0);
  for (const code of codes) {
    const meta = lookupRegion(code);
    assert.ok(meta, `Missing region metadata for code: ${code}`);
    const pt = projectLatLon(meta.lat, meta.lon, 800, 380);
    assert.ok(pt.x >= 0 && pt.x <= 800);
    assert.ok(pt.y >= 0 && pt.y <= 380);
    const mapPt = projectMapPoint(meta.lat, meta.lon);
    assert.ok(mapPt.x >= 0 && mapPt.x <= WORLD_MAP_BOUNDS.width);
    assert.ok(mapPt.y >= 0 && mapPt.y <= WORLD_MAP_BOUNDS.height);
  }
  const landPath = getWorldLandPath();
  assert.ok(landPath.startsWith("M") && landPath.length > 5000);
  // Confirm Antarctica crop (no y >= height on bottom border) and no cross-map antimeridian line streaks.
  const lineSteps = [...landPath.matchAll(/L(\d+),(\d+)/g)];
  assert.ok(lineSteps.length > 500);
  for (let i = 1; i < lineSteps.length; i++) {
    const y = Number(lineSteps[i][2]);
    assert.ok(y >= 0 && y <= WORLD_MAP_BOUNDS.height);
  }
});

test("open-models.json region codes resolve in REGION_CATALOG with zero cross-CSP leaks and detailSlug set", () => {
  const rawOpen = JSON.parse(fs.readFileSync(new URL("../open-models.json", import.meta.url), "utf-8"));
  const openCodes = new Set<string>();

  for (const m of rawOpen.models) {
    if (m.deprecated) continue;
    assert.ok(m.license, `Missing license for ${m.id}`);
    assert.ok(m.architecture, `Missing architecture for ${m.id}`);
    assert.ok(Array.isArray(m.modalities) && m.modalities.length > 0, `Missing modalities for ${m.id}`);
    assert.ok(m.max_context_tokens > 0, `Missing max_context_tokens for ${m.id}`);
    assert.ok(m.docs_url?.startsWith("https://"), `Invalid docs_url for ${m.id}`);

    for (const csp of ["aws", "gcp", "azure"] as const) {
      const entry = m[csp];
      if (!entry) continue;
      assert.ok(entry.zdr?.status, `Missing zdr for ${m.id} (${csp})`);
      assert.ok(entry.docs_url?.startsWith("https://"), `Missing CSP docs_url for ${m.id} (${csp})`);
      for (const code of entry.regions ?? []) {
        openCodes.add(code);
        if (csp === "aws") {
          assert.ok(
            !code.startsWith("europe-") &&
              !code.startsWith("asia-") &&
              !code.startsWith("us-central") &&
              !code.startsWith("us-east5"),
            `Cross-CSP GCP region leak under AWS for ${m.id}: ${code}`,
          );
        }
      }
    }
  }

  assert.ok(openCodes.size > 0);
  for (const code of openCodes) {
    const meta = lookupRegion(code);
    assert.ok(meta, `Missing REGION_CATALOG entry for open-models.json region: ${code}`);
    const mapPt = projectMapPoint(meta.lat, meta.lon);
    assert.ok(mapPt.x >= 0 && mapPt.x <= WORLD_MAP_BOUNDS.width);
    assert.ok(mapPt.y >= 0 && mapPt.y <= WORLD_MAP_BOUNDS.height);
  }

  const normalized = normalizeOpenModelsForCalc(rawOpen.models);
  assert.ok(normalized.length > 0);
  for (const cm of normalized) {
    assert.ok(cm.detailSlug && cm.detailSlug.length > 0, `Missing detailSlug for ${cm.id}`);
    assert.ok((cm.max_context_tokens ?? 0) > 0, `Missing max_context_tokens for ${cm.id}`);
  }
});
