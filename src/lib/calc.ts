import type { DirectModel, OpenModel } from "../schemas/pricing.ts";

export type DirectProvider = DirectModel["provider"];
export type CspProvider = "aws" | "gcp" | "azure";
export type AnyProvider = DirectProvider | CspProvider;
export type OpenFamily = OpenModel["family"];

export const DIRECT_PROVIDERS: readonly DirectProvider[] = [
  "anthropic",
  "openai",
  "google",
  "xai",
];

export const CSP_PROVIDERS: readonly CspProvider[] = ["aws", "gcp", "azure"];

export const OPEN_FAMILIES: readonly OpenFamily[] = [
  "meta",
  "mistral",
  "deepseek",
  "qwen",
  "gemma",
  "grok",
];

export const PROVIDER_LABELS: Record<AnyProvider, string> = {
  anthropic: "Anthropic",
  openai: "OpenAI",
  google: "Google",
  xai: "xAI",
  aws: "AWS",
  gcp: "GCP",
  azure: "Azure",
};

export const FAMILY_LABELS: Record<OpenFamily, string> = {
  meta: "Meta",
  mistral: "Mistral",
  deepseek: "DeepSeek",
  qwen: "Qwen",
  gemma: "Gemma",
  grok: "Grok",
};

export const MAX_PINNED = 4;

export interface CalcModel {
  id: string;
  name: string;
  provider: AnyProvider;
  family?: OpenFamily;
  input_price_per_mtok: number;
  output_price_per_mtok: number;
  cache_read_price_per_mtok?: number;
  deprecated?: boolean;
  shutdown_date?: string;
  openrouter_id?: string;
  max_context_tokens?: number;
  long_context?: DirectModel["long_context"];
  detailSlug?: string;
  regionNote?: string;
}

export interface CalcOptions {
  inputMode: "req" | "raw";
  inputTokens: number;
  outputTokens: number;
  requestCount: number;
  contextMode: "short" | "auto" | "long";
  cacheHitRate: number;
  batchMode: boolean;
}

export interface CostResult {
  inputCost: number;
  outputCost: number;
  totalCost: number;
  isLongContext: boolean;
  usedCache: boolean;
  usedBatch: boolean;
  exceedsContext: boolean;
  thresholdK: number | null;
}

export function fmtCost(n: number): string {
  if (n >= 1_000_000_000) return "$" + (n / 1_000_000_000).toFixed(2) + "B";
  if (n >= 1_000_000) return "$" + (n / 1_000_000).toFixed(2) + "M";
  if (n === 0) return "$0.000";
  if (n < 0.001) return "$" + n.toExponential(2);
  if (n >= 100) {
    return (
      "$" +
      n.toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    );
  }
  return "$" + n.toFixed(3);
}

export function fmtPrice(v: number | null | undefined): string {
  if (v == null) return "—";
  return "$" + (v < 0.1 ? v.toFixed(3) : v.toFixed(2));
}

export function fmtCompactTokens(n: number): string {
  if (n >= 1_000_000_000) return (n / 1_000_000_000).toFixed(1) + "B";
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + "M";
  if (n >= 1_000) return (n / 1_000).toFixed(n % 1000 === 0 ? 0 : 1) + "K";
  return String(n);
}

export function fmtContextWindow(tokens: number | null | undefined): string {
  if (!tokens || tokens <= 0) return "—";
  if (tokens >= 1_000_000) {
    const m = tokens / 1_000_000;
    return (Number.isInteger(m) ? m : m.toFixed(1)) + "M";
  }
  return Math.round(tokens / 1000) + "K";
}

export function blended3to1(inp: number, out: number): number {
  return (3 * inp + out) / 4;
}

export function modelVersionKey(name: string): number[] {
  if (/^gemini\s+(helium|titanium)/i.test(name)) return [4, 0];
  // xAI Grok 4.20 precedes Grok 4.3-4.7 in release chronology despite the ".20" minor token.
  if (/\bgrok\s+4\.20\b/i.test(name)) return [4, 2, 0];
  // Strip parameter counts like "14B", "235B" before extracting version numbers so Ministral 14B does not outrank Mistral 3.1.
  const withoutParams = name.replace(/\b\d+(?:\.\d+)?B\b/gi, "");
  const verMatch = withoutParams.match(/\d+(?:\.\d+)*/);
  const base = verMatch ? verMatch[0].split(".").map(Number) : [0];
  const paramMatch = name.match(/\b(\d+(?:\.\d+)?)B\b/i);
  if (paramMatch) base.push(parseFloat(paramMatch[1]));
  return base;
}

export function compareModelVersions(
  a: { name: string },
  b: { name: string },
): number {
  const va = modelVersionKey(a.name);
  const vb = modelVersionKey(b.name);
  for (let i = 0; i < Math.max(va.length, vb.length); i++) {
    const diff = (vb[i] || 0) - (va[i] || 0);
    if (diff !== 0) return diff;
  }
  return a.name.localeCompare(b.name);
}

export function daysUntil(
  dateStr: string | null | undefined,
  now: Date = new Date(),
): number | null {
  if (!dateStr) return null;
  const todayUtc = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
  );
  const [y, m, d] = dateStr.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return null;
  return Math.round((Date.UTC(y, m - 1, d) - todayUtc) / 86_400_000);
}

export function isModelRetired(
  model: { deprecated?: boolean; shutdown_date?: string },
  now: Date = new Date(),
): boolean {
  if (model.deprecated) return true;
  const days = daysUntil(model.shutdown_date, now);
  return days !== null && days < 0;
}

export function getEffectiveCacheReadPrice(
  model: Pick<
    CalcModel,
    "input_price_per_mtok" | "cache_read_price_per_mtok" | "long_context"
  >,
  isLongContext: boolean,
): number | null {
  const shortCache = model.cache_read_price_per_mtok;
  if (!isLongContext) return shortCache ?? null;
  const lc = model.long_context;
  if (lc?.cache_read_price_per_mtok != null) {
    return lc.cache_read_price_per_mtok;
  }
  if (
    shortCache != null &&
    lc?.input_price_per_mtok != null &&
    model.input_price_per_mtok > 0
  ) {
    return shortCache * (lc.input_price_per_mtok / model.input_price_per_mtok);
  }
  return shortCache ?? null;
}

export function calcModelCost(
  model: CalcModel,
  opts: CalcOptions,
): CostResult {
  const lc = model.long_context;
  const hasLong = lc != null;

  let isLongContext = false;
  if (hasLong) {
    if (opts.contextMode === "long") {
      isLongContext = true;
    } else if (
      opts.contextMode === "auto" &&
      opts.inputMode === "req" &&
      opts.inputTokens > lc.threshold_tokens
    ) {
      isLongContext = true;
    }
  }

  const inputPrice = isLongContext && lc ? lc.input_price_per_mtok : model.input_price_per_mtok;
  const outputPrice = isLongContext && lc ? lc.output_price_per_mtok : model.output_price_per_mtok;

  const hitRatio = Math.max(0, Math.min(90, opts.cacheHitRate)) / 100;
  const cachePrice = getEffectiveCacheReadPrice(model, isLongContext);
  const usedCache = hitRatio > 0 && cachePrice != null;
  const effectiveInputPrice =
    usedCache && cachePrice != null
      ? inputPrice * (1 - hitRatio) + cachePrice * hitRatio
      : inputPrice;

  const batchFactor = opts.batchMode ? 0.5 : 1;
  const mult = opts.inputMode === "req" ? opts.requestCount : 1;
  const inputCost =
    opts.inputTokens * mult * ((effectiveInputPrice * batchFactor) / 1_000_000);
  const outputCost =
    opts.outputTokens * mult * ((outputPrice * batchFactor) / 1_000_000);

  const exceedsContext =
    opts.inputMode === "req" &&
    (model.max_context_tokens ?? 0) > 0 &&
    opts.inputTokens + opts.outputTokens > (model.max_context_tokens ?? 0);

  return {
    inputCost,
    outputCost,
    totalCost: inputCost + outputCost,
    isLongContext,
    usedCache,
    usedBatch: opts.batchMode,
    exceedsContext,
    thresholdK: lc ? Math.round(lc.threshold_tokens / 1000) : null,
  };
}

export function isTiedForBest(totalCost: number, minTotal: number): boolean {
  return Math.abs(totalCost - minTotal) < 1e-9;
}

export function calcMedian(values: readonly number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function rowsToMarkdown(
  headers: readonly string[],
  rows: readonly (readonly string[])[],
): string {
  const sep = headers.map(() => "---");
  return [
    `| ${headers.join(" | ")} |`,
    `| ${sep.join(" | ")} |`,
    ...rows.map(r => `| ${r.join(" | ")} |`),
  ].join("\n");
}

export function normalizeOpenModelsForCalc(
  openModels: readonly OpenModel[],
): CalcModel[] {
  const out: CalcModel[] = [];
  for (const m of openModels) {
    if (m.deprecated) continue;
    for (const csp of CSP_PROVIDERS) {
      const price = m[csp];
      if (!price) continue;
      out.push({
        id: `${m.id}-${csp}`,
        name: `${m.name} (${PROVIDER_LABELS[csp]})`,
        provider: csp,
        family: m.family,
        input_price_per_mtok: price.input,
        output_price_per_mtok: price.output,
        max_context_tokens: m.max_context_tokens,
        deprecated: false,
        detailSlug: m.id,
        regionNote: price.note,
      });
    }
  }
  return out;
}
