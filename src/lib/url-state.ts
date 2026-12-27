import {
  CSP_PROVIDERS,
  DIRECT_PROVIDERS,
  MAX_PINNED,
  OPEN_FAMILIES,
  type AnyProvider,
  type OpenFamily,
} from "./calc.ts";

export interface CalcUrlState {
  inputMode: "req" | "raw";
  inputTokens: number;
  outputTokens: number;
  requestCount: number;
  cacheHitRate: number;
  batchMode: boolean;
  contextMode: "short" | "auto" | "long";
  barScale: "linear" | "log";
  sortKey: "total" | "input" | "output" | "name";
  sortDir: "asc" | "desc";
  providers: AnyProvider[];
  families: OpenFamily[];
  query: string;
  pinned: string[];
}

export const DEFAULT_CALC_STATE: CalcUrlState = {
  inputMode: "req",
  inputTokens: 12_000,
  outputTokens: 1_000,
  requestCount: 10_000,
  cacheHitRate: 0,
  batchMode: false,
  contextMode: "auto",
  barScale: "linear",
  sortKey: "total",
  sortDir: "asc",
  providers: [...DIRECT_PROVIDERS],
  families: [],
  query: "",
  pinned: [],
};

const ALL_PROVIDERS = new Set<string>([...DIRECT_PROVIDERS, ...CSP_PROVIDERS]);
const ALL_FAMILIES = new Set<string>(OPEN_FAMILIES);

export function parseCalcUrlState(search: string): CalcUrlState {
  const p = new URLSearchParams(search);
  const next: CalcUrlState = {
    ...DEFAULT_CALC_STATE,
    providers: [...DEFAULT_CALC_STATE.providers],
    families: [],
    pinned: [],
  };

  const mode = p.get("mode");
  if (mode === "req" || mode === "raw") next.inputMode = mode;

  const inp = Number.parseInt(p.get("in") ?? "", 10);
  const out = Number.parseInt(p.get("out") ?? "", 10);
  const req = Number.parseInt(p.get("req") ?? "", 10);
  const cache = Number.parseInt(p.get("cache") ?? "", 10);
  if (!Number.isNaN(inp) && inp >= 0) next.inputTokens = inp;
  if (!Number.isNaN(out) && out >= 0) next.outputTokens = out;
  if (!Number.isNaN(req) && req >= 1) next.requestCount = req;
  if (!Number.isNaN(cache) && cache >= 0 && cache <= 90) next.cacheHitRate = cache;
  if (p.get("batch") === "1") next.batchMode = true;

  const ctx = p.get("ctx");
  if (ctx === "short" || ctx === "auto" || ctx === "long") next.contextMode = ctx;
  if (next.inputMode === "raw" && next.contextMode === "auto") next.contextMode = "short";

  const scale = p.get("scale");
  if (scale === "linear" || scale === "log") next.barScale = scale;

  const sort = p.get("sort");
  if (sort) {
    const [sk, sd] = sort.split(":");
    if (
      (sk === "total" || sk === "input" || sk === "output" || sk === "name") &&
      (sd === "asc" || sd === "desc")
    ) {
      next.sortKey = sk;
      next.sortDir = sd;
    }
  }

  if (p.has("p")) {
    const valid = (p.get("p") ?? "")
      .split(",")
      .filter((v): v is AnyProvider => ALL_PROVIDERS.has(v));
    if (valid.length) next.providers = valid;
  }

  if (p.has("f")) {
    const validF = (p.get("f") ?? "")
      .split(",")
      .filter((v): v is OpenFamily => ALL_FAMILIES.has(v));
    next.families = validF;
    if (validF.length > 0 && !p.has("p")) {
      const merged = new Set<AnyProvider>([...next.providers, ...CSP_PROVIDERS]);
      next.providers = Array.from(merged);
    }
  }

  if (p.has("q")) next.query = p.get("q") ?? "";
  if (p.has("pin")) {
    next.pinned = (p.get("pin") ?? "")
      .split(",")
      .filter(Boolean)
      .slice(0, MAX_PINNED);
  }

  return next;
}

export function serializeCalcUrlState(s: CalcUrlState): string {
  const p = new URLSearchParams();
  if (s.inputMode !== "req") p.set("mode", s.inputMode);
  if (s.inputTokens !== DEFAULT_CALC_STATE.inputTokens) p.set("in", String(s.inputTokens));
  if (s.outputTokens !== DEFAULT_CALC_STATE.outputTokens) p.set("out", String(s.outputTokens));
  if (s.inputMode === "req" && s.requestCount !== DEFAULT_CALC_STATE.requestCount) {
    p.set("req", String(s.requestCount));
  }
  if (s.cacheHitRate > 0) p.set("cache", String(s.cacheHitRate));
  if (s.batchMode) p.set("batch", "1");
  const defaultCtx = s.inputMode === "req" ? "auto" : "short";
  if (s.contextMode !== defaultCtx) p.set("ctx", s.contextMode);
  if (s.barScale !== "linear") p.set("scale", s.barScale);
  if (s.sortKey !== "total" || s.sortDir !== "asc") {
    p.set("sort", `${s.sortKey}:${s.sortDir}`);
  }
  const provKey = [...s.providers].sort().join(",");
  const defProvKey = [...DIRECT_PROVIDERS].sort().join(",");
  if (provKey !== defProvKey) p.set("p", provKey);
  if (s.families.length > 0) p.set("f", [...s.families].sort().join(","));
  if (s.query) p.set("q", s.query);
  if (s.pinned.length > 0) p.set("pin", s.pinned.join(","));
  return p.toString();
}
