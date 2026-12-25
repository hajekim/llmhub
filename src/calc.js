/**
 * Pure calculation, formatting, sorting, and URL state helpers for LLMHub.
 * Framework-free ES module so both browser (app.js) and Node (`node --test`) can import it.
 */

export {
  CSP_PROVIDERS,
  DEFAULT_DIRECT_PROVIDERS,
  MAX_PINNED,
  OPEN_FAMILY_ORDER,
} from './constants.js';

export function fmtContextWindow(tokens) {
  if (!tokens || tokens <= 0) return '—';
  if (tokens >= 1_000_000) {
    const m = tokens / 1_000_000;
    return (Number.isInteger(m) ? m : m.toFixed(1)) + 'M';
  }
  return Math.round(tokens / 1000) + 'K';
}

export function fmtCost(n) {
  if (n >= 1_000_000_000) return '$' + (n / 1_000_000_000).toFixed(2) + 'B';
  if (n >= 1_000_000) return '$' + (n / 1_000_000).toFixed(2) + 'M';
  if (n === 0) return '$0.000';
  if (n < 0.001) return '$' + n.toExponential(2);
  if (n >= 100) return '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return '$' + n.toFixed(3);
}

export function fmtPrice(v) {
  if (v == null) return '—';
  return '$' + (v < 0.1 ? v.toFixed(3) : v.toFixed(2));
}

export function fmtCompactTokens(n) {
  if (n >= 1_000_000_000) return (n / 1_000_000_000).toFixed(1) + 'B';
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M';
  if (n >= 1_000) return (n / 1_000).toFixed(n % 1000 === 0 ? 0 : 1) + 'K';
  return String(n);
}

export function blended3to1(inp, out) {
  return (3 * inp + out) / 4;
}

export function modelVersionKey(name) {
  if (/^gemini\s+(helium|titanium)/i.test(name)) return [4, 0];
  const verMatch = name.match(/\d+(?:\.\d+)*/g);
  if (!verMatch) return [0];
  const base = verMatch[0].split('.').map(Number);
  const paramMatch = name.match(/(\d+(?:\.\d+)?)B\b/i);
  if (paramMatch) base.push(parseFloat(paramMatch[1]));
  return base;
}

export function compareModelVersions(a, b) {
  const va = modelVersionKey(a.name);
  const vb = modelVersionKey(b.name);
  for (let i = 0; i < Math.max(va.length, vb.length); i++) {
    const diff = (vb[i] || 0) - (va[i] || 0);
    if (diff !== 0) return diff;
  }
  return a.name.localeCompare(b.name);
}

export function daysUntil(dateStr, now = new Date()) {
  if (!dateStr) return null;
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const [y, m, d] = dateStr.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return null;
  const targetUtc = Date.UTC(y, m - 1, d);
  return Math.round((targetUtc - todayUtc) / 86_400_000);
}

export function isModelRetired(model, now = new Date()) {
  if (model.deprecated) return true;
  const days = daysUntil(model.shutdown_date, now);
  return days !== null && days < 0;
}

export function getEffectiveCacheReadPrice(model, isLongContext) {
  const shortCache = model.cache_read_price_per_mtok;
  if (!isLongContext) return shortCache ?? null;
  const lc = model.long_context;
  if (lc?.cache_read_price_per_mtok != null) return lc.cache_read_price_per_mtok;
  if (shortCache != null && lc?.input_price_per_mtok != null && model.input_price_per_mtok > 0) {
    return shortCache * (lc.input_price_per_mtok / model.input_price_per_mtok);
  }
  return shortCache ?? null;
}

export function calcModelCost(model, opts) {
  const {
    inputMode = 'req',
    inputTokens = 0,
    outputTokens = 0,
    requestCount = 1,
    contextMode = 'auto',
    cacheHitRate = 0,
    batchMode = false,
  } = opts;

  let inputPrice = model.input_price_per_mtok;
  let outputPrice = model.output_price_per_mtok;
  const lc = model.long_context;
  const hasLong = lc != null && lc.input_price_per_mtok != null && lc.output_price_per_mtok != null;

  let isLongContext = false;
  if (hasLong) {
    if (contextMode === 'long') {
      isLongContext = true;
    } else if (
      contextMode === 'auto'
      && inputMode === 'req'
      && inputTokens > (lc.threshold_tokens || 200_000)
    ) {
      isLongContext = true;
    }
  }

  if (isLongContext) {
    inputPrice = lc.input_price_per_mtok;
    outputPrice = lc.output_price_per_mtok;
  }
  if (inputPrice == null || outputPrice == null) return null;

  const hitRatio = Math.max(0, Math.min(90, cacheHitRate)) / 100;
  const cachePrice = getEffectiveCacheReadPrice(model, isLongContext);
  const hasCache = cachePrice != null;
  const effectiveInputPrice = (hitRatio > 0 && hasCache)
    ? inputPrice * (1 - hitRatio) + cachePrice * hitRatio
    : inputPrice;

  const batchFactor = batchMode ? 0.5 : 1;
  const mult = inputMode === 'req' ? requestCount : 1;
  const totalIn = inputTokens * mult;
  const totalOut = outputTokens * mult;

  const inputCost = totalIn * (effectiveInputPrice * batchFactor / 1_000_000);
  const outputCost = totalOut * (outputPrice * batchFactor / 1_000_000);
  const exceedsContext = (
    inputMode === 'req'
    && model.max_context_tokens > 0
    && (inputTokens + outputTokens) > model.max_context_tokens
  );

  return {
    inputCost,
    outputCost,
    totalCost: inputCost + outputCost,
    isLongContext,
    usedCache: hitRatio > 0 && hasCache,
    usedBatch: batchMode,
    exceedsContext,
    thresholdK: lc ? Math.round((lc.threshold_tokens || 200_000) / 1000) : null,
  };
}

export function isTiedForBest(totalCost, minTotal) {
  return Math.abs(totalCost - minTotal) < 1e-9;
}

export function calcMedian(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function rowsToMarkdown(headers, rows) {
  const sep = headers.map(() => '---');
  return [
    `| ${headers.join(' | ')} |`,
    `| ${sep.join(' | ')} |`,
    ...rows.map(r => `| ${r.join(' | ')} |`),
  ].join('\n');
}
