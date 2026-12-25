import test from 'node:test';
import assert from 'node:assert/strict';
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
  rowsToMarkdown,
} from './calc.js';
import {
  applySearchParamsToState,
  createInitialState,
  serializeStateToQuery,
} from './state.js';

test('calcModelCost: Per Req mode scales by requestCount and auto-applies Long Context', () => {
  const model = {
    input_price_per_mtok: 2.0,
    output_price_per_mtok: 12.0,
    cache_read_price_per_mtok: 0.2,
    long_context: { threshold_tokens: 200_000, input_price_per_mtok: 4.0, output_price_per_mtok: 18.0 },
  };
  const shortRes = calcModelCost(model, {
    inputMode: 'req', inputTokens: 100_000, outputTokens: 1_000, requestCount: 10, contextMode: 'auto',
  });
  assert.equal(shortRes.isLongContext, false);
  assert.ok(Math.abs(shortRes.inputCost - 2.0) < 1e-9);
  assert.ok(Math.abs(shortRes.outputCost - 0.12) < 1e-9);

  const longRes = calcModelCost(model, {
    inputMode: 'req', inputTokens: 250_000, outputTokens: 1_000, requestCount: 4, contextMode: 'auto',
  });
  assert.equal(longRes.isLongContext, true);
  assert.ok(Math.abs(longRes.inputCost - 4.0) < 1e-9);
});

test('calcModelCost: Raw Total mode ignores Auto context threshold', () => {
  const model = {
    input_price_per_mtok: 2.0,
    output_price_per_mtok: 10.0,
    long_context: { threshold_tokens: 200_000, input_price_per_mtok: 4.0, output_price_per_mtok: 15.0 },
  };
  const res = calcModelCost(model, {
    inputMode: 'raw', inputTokens: 1_000_000, outputTokens: 0, requestCount: 100, contextMode: 'auto',
  });
  assert.equal(res.isLongContext, false);
  assert.ok(Math.abs(res.inputCost - 2.0) < 1e-9);
});

test('calcModelCost: Long Context + Cache Read uses explicit or scaled cache price and Batch 50% discount', () => {
  const withExplicit = {
    input_price_per_mtok: 8.0,
    output_price_per_mtok: 40.0,
    cache_read_price_per_mtok: 0.4,
    long_context: {
      threshold_tokens: 272_000,
      input_price_per_mtok: 16.0,
      output_price_per_mtok: 60.0,
      cache_read_price_per_mtok: 0.8,
    },
  };
  assert.equal(getEffectiveCacheReadPrice(withExplicit, true), 0.8);

  const scaled = {
    input_price_per_mtok: 2.0,
    output_price_per_mtok: 12.0,
    cache_read_price_per_mtok: 0.2,
    long_context: { threshold_tokens: 200_000, input_price_per_mtok: 4.0, output_price_per_mtok: 18.0 },
  };
  assert.equal(getEffectiveCacheReadPrice(scaled, true), 0.4);

  const res = calcModelCost(withExplicit, {
    inputMode: 'raw', inputTokens: 1_000_000, outputTokens: 0, contextMode: 'long', cacheHitRate: 50, batchMode: true,
  });
  // (0.5 * 16 + 0.5 * 0.8) * 0.5 batch = 4.2
  assert.ok(Math.abs(res.inputCost - 4.2) < 1e-9);
  assert.equal(res.usedCache, true);
  assert.equal(res.usedBatch, true);
});

test('compareModelVersions: orders Gemini 4 / Helium and Qwen3 parameter sizes properly', () => {
  const models = [
    { name: 'Qwen3 32B' },
    { name: 'Qwen3 235B' },
    { name: 'Qwen3 80B' },
  ].sort(compareModelVersions);
  assert.deepEqual(models.map(m => m.name), ['Qwen3 235B', 'Qwen3 80B', 'Qwen3 32B']);

  const geminis = [
    { name: 'Gemini 3.8 Flash' },
    { name: 'Gemini Helium' },
    { name: 'Gemini 4 Neon' },
  ].sort(compareModelVersions);
  assert.equal(geminis[2].name, 'Gemini 3.8 Flash');
});

test('isModelRetired, calcMedian, isTiedForBest, fmtCost, blended3to1, rowsToMarkdown', () => {
  const now = new Date('2026-12-25T00:00:00Z');
  assert.equal(daysUntil('2026-12-20', now), -5);
  assert.equal(isModelRetired({ deprecated: false, shutdown_date: '2026-12-20' }, now), true);
  assert.equal(isModelRetired({ deprecated: false, shutdown_date: '2027-02-05' }, now), false);

  assert.equal(calcMedian([1, 2, 3, 10]), 2.5);
  assert.equal(calcMedian([1, 5, 9]), 5);
  assert.equal(isTiedForBest(1.23, 1.23), true);
  assert.equal(fmtCost(150_000_000), '$150.00M');
  assert.equal(fmtPrice(0.075), '$0.075');
  assert.equal(blended3to1(1, 5), 2);
  assert.match(rowsToMarkdown(['A', 'B'], [['1', '2']]), /\| A \| B \|/);
  assert.equal(fmtContextWindow(1_048_576), '1.0M');
  assert.equal(fmtContextWindow(256_000), '256K');
});

test('calcModelCost flags exceedsContext when Per Req tokens exceed max_context_tokens', () => {
  const m = { input_price_per_mtok: 1, output_price_per_mtok: 2, max_context_tokens: 200_000 };
  const ok = calcModelCost(m, { inputMode: 'req', inputTokens: 100_000, outputTokens: 2_000, requestCount: 1 });
  assert.equal(ok.exceedsContext, false);
  const over = calcModelCost(m, { inputMode: 'req', inputTokens: 250_000, outputTokens: 2_000, requestCount: 1 });
  assert.equal(over.exceedsContext, true);
  const raw = calcModelCost(m, { inputMode: 'raw', inputTokens: 1_000_000, outputTokens: 0 });
  assert.equal(raw.exceedsContext, false);
});

test('URL state roundtrip: ?f= alone enables CSP providers and preserves sort/batch/cache', () => {
  const s = createInitialState();
  applySearchParamsToState(s, '?f=deepseek&cache=50&batch=1&sort=input:desc');
  assert.equal(s.activeProviders.has('aws'), true);
  assert.equal(s.activeProviders.has('gcp'), true);
  assert.equal(s.cacheHitRate, 50);
  assert.equal(s.batchMode, true);
  assert.deepEqual(s.calcSort, { key: 'input', dir: 'desc' });

  const qs = serializeStateToQuery(s);
  assert.match(qs, /cache=50/);
  assert.match(qs, /batch=1/);
  assert.match(qs, /sort=input%3Adesc/);
});
