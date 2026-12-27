import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import type { OpenModel } from "../../schemas/pricing.ts";
import type { SlimDirectModel } from "../../lib/data.ts";
import {
  calcMedian,
  calcModelCost,
  CSP_PROVIDERS,
  daysUntil,
  DIRECT_PROVIDERS,
  FAMILY_LABELS,
  fmtCompactTokens,
  fmtContextWindow,
  fmtCost,
  isTiedForBest,
  MAX_PINNED,
  normalizeOpenModelsForCalc,
  OPEN_FAMILIES,
  PROVIDER_LABELS,
  rowsToMarkdown,
  type AnyProvider,
  type CalcModel,
  type OpenFamily,
} from "../../lib/calc.ts";
import {
  DEFAULT_CALC_STATE,
  parseCalcUrlState,
  serializeCalcUrlState,
  type CalcUrlState,
} from "../../lib/url-state.ts";
import SvgBarChart from "../charts/SvgBarChart.tsx";

interface Props {
  directModels: SlimDirectModel[];
  openModels: OpenModel[];
  openLastUpdated: string;
}

const PRESETS = [
  { name: "Chat QA", meta: "1K in / 500 out", inTok: 1_000, outTok: 500 },
  { name: "RAG", meta: "12K in / 1K out", inTok: 12_000, outTok: 1_000 },
  { name: "Code Agent", meta: "40K in / 4K out", inTok: 40_000, outTok: 4_000 },
  { name: "Long Doc", meta: "250K in / 2K out", inTok: 250_000, outTok: 2_000 },
] as const;

const VOLUMES = [
  { label: "1K", val: 1_000 },
  { label: "10K", val: 10_000 },
  { label: "100K", val: 100_000 },
  { label: "1M", val: 1_000_000 },
] as const;

export default function CalculatorIsland({
  directModels,
  openModels,
  openLastUpdated,
}: Props) {
  const [st, setSt] = useState<CalcUrlState>(DEFAULT_CALC_STATE);
  const [manualCsps, setManualCsps] = useState<Set<AnyProvider>>(() => new Set());
  const [mobileOpen, setMobileOpen] = useState(false);
  const [toast, setToast] = useState("");
  const [hydrated, setHydrated] = useState(false);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const parsed = parseCalcUrlState(window.location.search);
    setSt(parsed);
    setManualCsps(new Set(parsed.providers.filter(p => (CSP_PROVIDERS as readonly string[]).includes(p))));
    setHydrated(true);
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    const qs = serializeCalcUrlState(st);
    const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    window.history.replaceState(null, "", nextUrl);
  }, [hydrated, st]);

  const notify = (msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToast("");
      toastTimerRef.current = null;
    }, 2000);
  };

  const allModels = useMemo<CalcModel[]>(() => {
    const direct: CalcModel[] = directModels.map(m => ({
      ...m,
      detailSlug: m.id,
    }));
    return [...direct, ...normalizeOpenModelsForCalc(openModels)];
  }, [directModels, openModels]);

  const openAgeDays = useMemo(() => {
    const d = daysUntil(openLastUpdated);
    return d !== null ? -d : null;
  }, [openLastUpdated]);

  const cspSelected = useMemo(
    () => st.providers.some(p => (CSP_PROVIDERS as readonly string[]).includes(p)),
    [st.providers],
  );

  const byTotal = useMemo(() => {
    const provSet = new Set(st.providers);
    const famSet = new Set(st.families);
    const q = st.query.trim().toLowerCase();
    const opts = {
      inputMode: st.inputMode,
      inputTokens: st.inputTokens,
      outputTokens: st.outputTokens,
      requestCount: st.requestCount,
      contextMode: st.contextMode,
      cacheHitRate: st.cacheHitRate,
      batchMode: st.batchMode,
    };

    return allModels
      .filter(m => {
        if (!provSet.has(m.provider)) return false;
        if (m.family && famSet.size > 0 && !famSet.has(m.family)) return false;
        if (q) {
          const hay = `${m.name} ${m.provider} ${PROVIDER_LABELS[m.provider]} ${m.family ?? ""}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .map(m => ({ m, cost: calcModelCost(m, opts) }))
      .sort((a, b) => a.cost.totalCost - b.cost.totalCost);
  }, [allModels, st]);

  const displaySorted = useMemo(() => {
    const sign = st.sortDir === "asc" ? 1 : -1;
    return [...byTotal].sort((a, b) => {
      if (st.sortKey === "name") return sign * a.m.name.localeCompare(b.m.name);
      if (st.sortKey === "input") return sign * (a.cost.inputCost - b.cost.inputCost);
      if (st.sortKey === "output") return sign * (a.cost.outputCost - b.cost.outputCost);
      return sign * (a.cost.totalCost - b.cost.totalCost);
    });
  }, [byTotal, st.sortKey, st.sortDir]);

  const rankMap = useMemo(() => new Map(byTotal.map((item, idx) => [item.m.id, idx])), [byTotal]);
  const minTotal = byTotal[0]?.cost.totalCost ?? 0;
  const maxTotal = byTotal[byTotal.length - 1]?.cost.totalCost ?? 0;
  const medianVal = useMemo(() => calcMedian(byTotal.map(x => x.cost.totalCost)), [byTotal]);

  const pinnedSet = useMemo(() => new Set(st.pinned), [st.pinned]);
  const pinnedRows = useMemo(() => displaySorted.filter(x => pinnedSet.has(x.m.id)), [displaySorted, pinnedSet]);
  const regularRows = useMemo(() => displaySorted.filter(x => !pinnedSet.has(x.m.id)), [displaySorted, pinnedSet]);

  const barItems = useMemo(() => {
    const src = pinnedRows.length > 0 ? pinnedRows : byTotal.slice(0, 5);
    return src.map(({ m, cost }) => ({
      id: m.id,
      name: m.name,
      inputCost: cost.inputCost,
      outputCost: cost.outputCost,
      totalCost: cost.totalCost,
    }));
  }, [pinnedRows, byTotal]);

  const mult = st.inputMode === "req" ? st.requestCount : 1;
  const totalIn = st.inputTokens * mult;
  const totalOut = st.outputTokens * mult;

  const toggleProvider = (p: AnyProvider) => {
    const isCurrentlyOn = st.providers.includes(p);
    if (isCurrentlyOn && st.providers.length <= 1) return;

    if (isCurrentlyOn) {
      setManualCsps(m => {
        if (!m.has(p)) return m;
        const n = new Set(m);
        n.delete(p);
        return n;
      });
    } else if ((CSP_PROVIDERS as readonly string[]).includes(p)) {
      setManualCsps(m => new Set(m).add(p));
    }

    setSt(prev => {
      const set = new Set(prev.providers);
      if (set.has(p)) {
        if (set.size <= 1) return prev;
        set.delete(p);
      } else {
        set.add(p);
      }
      return { ...prev, providers: Array.from(set) };
    });
  };

  const toggleFamily = (f: OpenFamily) => {
    setSt(prev => {
      const famSet = new Set(prev.families);
      if (famSet.has(f)) famSet.delete(f);
      else famSet.add(f);

      const provSet = new Set(prev.providers);
      if (famSet.size > 0) {
        CSP_PROVIDERS.forEach(c => provSet.add(c));
      } else {
        CSP_PROVIDERS.forEach(c => {
          if (!manualCsps.has(c) && provSet.size > 1) provSet.delete(c);
        });
      }
      return { ...prev, families: Array.from(famSet), providers: Array.from(provSet) };
    });
  };

  const togglePin = (id: string) => {
    setSt(prev => {
      if (prev.pinned.includes(id)) {
        return { ...prev, pinned: prev.pinned.filter(x => x !== id) };
      }
      if (prev.pinned.length >= MAX_PINNED) {
        notify(`You can pin up to ${MAX_PINNED} models.`);
        return prev;
      }
      return { ...prev, pinned: [...prev.pinned, id] };
    });
  };

  const toggleSort = (key: CalcUrlState["sortKey"]) => {
    setSt(prev =>
      prev.sortKey === key
        ? { ...prev, sortDir: prev.sortDir === "asc" ? "desc" : "asc" }
        : { ...prev, sortKey: key, sortDir: "asc" },
    );
  };

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      notify("Share link copied.");
    } catch {
      notify("URL updated in address bar.");
    }
  };

  const handleCopyMd = async () => {
    const md = rowsToMarkdown(
      ["Model", "Provider", "Input Cost", "Output Cost", "Total Cost"],
      displaySorted.map(({ m, cost }) => [
        m.name,
        PROVIDER_LABELS[m.provider],
        fmtCost(cost.inputCost),
        fmtCost(cost.outputCost),
        fmtCost(cost.totalCost),
      ]),
    );
    try {
      await navigator.clipboard.writeText(md);
      notify(`Copied Markdown (${displaySorted.length} models)`);
    } catch {
      notify("Failed to copy.");
    }
  };

  const renderRow = (
    item: (typeof displaySorted)[number],
    isPinned: boolean,
    isDivider: boolean,
  ) => {
    const { m, cost } = item;
    const rankIdx = rankMap.get(m.id) ?? 0;
    const isBest = isTiedForBest(cost.totalCost, minTotal);
    const dotKey = m.family ?? m.provider;
    const provLabel = m.family
      ? `${FAMILY_LABELS[m.family]} · ${PROVIDER_LABELS[m.provider]}`
      : PROVIDER_LABELS[m.provider];

    return (
      <tr
        key={m.id}
        class={`hover:bg-muted/50 border-b last:border-b-0 ${isPinned ? "bg-[var(--tan-499-surface)]/70" : ""} ${
          isDivider ? "border-b-2 border-b-[var(--badge-border)]" : ""
        }`}
      >
        <td class="px-2.5 py-2">
          <button
            type="button"
            aria-pressed={isPinned}
            aria-label={isPinned ? `Unpin ${m.name}` : `Pin ${m.name}`}
            onClick={() => togglePin(m.id)}
            class={`inline-flex size-6 items-center justify-center rounded-xs border text-[11px] ${
              isPinned
                ? "border-[var(--badge-border)] bg-[var(--ranger-btn)] text-[var(--ranger-btn-fg)]"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <svg class="size-3.5" viewBox="0 0 24 24" fill={isPinned ? "currentColor" : "none"} stroke="currentColor" stroke-width="2" aria-hidden="true">
              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
            </svg>
          </button>
        </td>
        <td class={`px-2 py-2 font-mono text-xs ${isBest ? "text-[var(--badge-text)] font-semibold" : "text-muted-foreground"}`}>
          {rankIdx + 1}
        </td>
        <td class="px-2.5 py-2">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="dot" style={{ backgroundColor: `var(--dot-${dotKey})` }} />
            {m.detailSlug ? (
              <a href={`/models/${m.detailSlug}/`} class="hover:text-accent font-medium underline-offset-4 hover:underline">
                {m.name}
              </a>
            ) : (
              <span class="font-medium">{m.name}</span>
            )}
            <span class="text-muted-foreground text-[11px]">{provLabel}</span>
            {cost.exceedsContext && (
              <span class="rounded-full border border-[var(--danger)] bg-[var(--danger-surface)] px-1.5 py-0 text-[10px] font-semibold text-[var(--danger)]">
                &gt;Ctx ({fmtContextWindow(m.max_context_tokens)})
              </span>
            )}
            {cost.isLongContext && (
              <span class="rounded-full border border-[var(--coyote-498-brand)] bg-[var(--warn-surface)] px-1.5 py-0 text-[10px] font-semibold text-[var(--warn)]">
                Long &gt;{cost.thresholdK}K
              </span>
            )}
            {cost.usedCache && (
              <span class="border-border bg-muted text-muted-foreground rounded-full border px-1.5 py-0 text-[10px]">
                Cache {st.cacheHitRate}%
              </span>
            )}
            {cost.usedBatch && (
              <span class="border-border bg-muted text-muted-foreground rounded-full border px-1.5 py-0 text-[10px]">
                Batch -50%
              </span>
            )}
          </div>
        </td>
        <td class="num text-muted-foreground px-2.5 py-2">{fmtCost(cost.inputCost)}</td>
        <td class="num text-muted-foreground px-2.5 py-2">{fmtCost(cost.outputCost)}</td>
        <td class={`num px-2.5 py-2 font-semibold ${isBest ? "text-[var(--badge-text)]" : ""}`}>
          {fmtCost(cost.totalCost)}
        </td>
        <td class="num px-2.5 py-2">
          {isBest ? (
            <span class="tan-badge">Best</span>
          ) : minTotal > 0 ? (
            <span class="text-muted-foreground font-mono text-[11px]">{(cost.totalCost / minTotal).toFixed(1)}x</span>
          ) : (
            <span class="text-muted-foreground">—</span>
          )}
        </td>
        <td class="px-2.5 py-2 text-right">
          {m.detailSlug ? (
            <a
              href={`/models/${m.detailSlug}/`}
              class="bg-background hover:border-[var(--badge-border)] hover:text-accent rounded-xs border px-2 py-0.5 text-[11px] font-medium"
            >
              Card
            </a>
          ) : (
            <span class="text-muted-foreground">—</span>
          )}
        </td>
      </tr>
    );
  };

  return (
    <div class="space-y-4">
      {cspSelected && openAgeDays !== null && openAgeDays > 30 && (
        <div
          role="status"
          class="rounded-md border border-[var(--coyote-498-brand)] bg-[var(--warn-surface)] px-3.5 py-2 text-xs text-[var(--warn)]"
        >
          Open Models (CSP) prices are as of <strong class="font-mono">{openLastUpdated}</strong> ({openAgeDays} days ago) and may differ from current Direct API dates.
        </div>
      )}

      <div class="bg-surface flex flex-wrap items-center gap-2.5 rounded-md border p-3">
        <input
          type="search"
          value={st.query}
          onInput={e => setSt(p => ({ ...p, query: (e.currentTarget as HTMLInputElement).value }))}
          placeholder="Search models or providers..."
          aria-label="Search models"
          class="bg-background h-8 w-full rounded-md border px-2.5 text-xs sm:w-64"
        />
        <div class="ml-auto flex flex-wrap items-center gap-2">
          <span class="text-muted-foreground font-mono text-[11px]">
            {byTotal.length} / {allModels.length}
          </span>
          <button
            type="button"
            onClick={handleShare}
            class="bg-background hover:bg-muted h-7 rounded-md border px-2.5 text-[11px] font-medium"
          >
            Share URL
          </button>
          <button
            type="button"
            onClick={handleCopyMd}
            class="bg-background hover:bg-muted h-7 rounded-md border px-2.5 text-[11px] font-medium"
          >
            Copy MD
          </button>
          <button
            type="button"
            onClick={() => {
              setSt(DEFAULT_CALC_STATE);
              setManualCsps(new Set());
            }}
            class="bg-background hover:bg-muted h-7 rounded-md border px-2.5 text-[11px] font-medium"
          >
            Reset
          </button>
        </div>
      </div>

      <div class="bg-surface flex items-center justify-between gap-2 rounded-md border px-3 py-2 lg:hidden">
        <span class="truncate font-mono text-xs">
          {st.inputMode === "req"
            ? `${fmtCompactTokens(st.inputTokens)} in / ${fmtCompactTokens(st.outputTokens)} out x ${fmtCompactTokens(st.requestCount)}`
            : `Total: ${fmtCompactTokens(totalIn)} in / ${fmtCompactTokens(totalOut)} out`}
        </span>
        <button
          type="button"
          aria-expanded={mobileOpen}
          aria-controls="calc-control-rail"
          onClick={() => setMobileOpen(v => !v)}
          class="bg-background rounded-md border px-2.5 py-1 text-xs font-medium"
        >
          {mobileOpen ? "Done" : "Edit Inputs"}
        </button>
      </div>

      <div class="grid grid-cols-1 items-start gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
        <aside id="calc-control-rail" class={`space-y-4 lg:sticky lg:top-6 ${mobileOpen ? "block" : "hidden lg:block"}`}>
          <div class="bg-surface rounded-md border p-4">
            <h2 class="text-muted-foreground mb-2.5 text-[11px] font-semibold tracking-wider uppercase">
              Workload Presets
            </h2>
            <div class="grid grid-cols-2 gap-2">
              {PRESETS.map(pr => {
                const active = st.inputMode === "req" && st.inputTokens === pr.inTok && st.outputTokens === pr.outTok;
                return (
                  <button
                    key={pr.name}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      setSt(p => ({
                        ...p,
                        inputMode: "req",
                        inputTokens: pr.inTok,
                        outputTokens: pr.outTok,
                        contextMode: "auto",
                      }))
                    }
                    class={`rounded-md border px-2.5 py-2 text-left transition-colors ${
                      active
                        ? "border-[var(--badge-border)] bg-[var(--tan-499-surface)]"
                        : "bg-background hover:bg-muted"
                    }`}
                  >
                    <div class="text-xs font-semibold">{pr.name}</div>
                    <div class="text-muted-foreground font-mono text-[10px]">{pr.meta}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div class="bg-surface space-y-3 rounded-md border p-4">
            <div class="flex items-center justify-between gap-2">
              <h2 class="text-muted-foreground text-[11px] font-semibold tracking-wider uppercase">Token Usage</h2>
              <div role="group" aria-label="Input mode" class="bg-muted inline-flex rounded-md border p-0.5 text-[11px]">
                <button
                  type="button"
                  aria-pressed={st.inputMode === "req"}
                  onClick={() => setSt(p => ({ ...p, inputMode: "req", contextMode: "auto" }))}
                  class={`rounded-xs px-2 py-0.5 font-medium ${st.inputMode === "req" ? "bg-surface text-foreground" : "text-muted-foreground"}`}
                >
                  Per Req
                </button>
                <button
                  type="button"
                  aria-pressed={st.inputMode === "raw"}
                  onClick={() =>
                    setSt(p => ({
                      ...p,
                      inputMode: "raw",
                      contextMode: p.contextMode === "auto" ? "short" : p.contextMode,
                    }))
                  }
                  class={`rounded-xs px-2 py-0.5 font-medium ${st.inputMode === "raw" ? "bg-surface text-foreground" : "text-muted-foreground"}`}
                >
                  Raw Total
                </button>
              </div>
            </div>

            <div>
              <div class="text-muted-foreground mb-1 flex justify-between text-xs">
                <label for="calc-in">{st.inputMode === "req" ? "Input / Request" : "Total Input Tokens"}</label>
                <span class="font-mono text-foreground">{st.inputTokens.toLocaleString()}</span>
              </div>
              <input
                id="calc-in"
                type="number"
                min={0}
                step={1000}
                value={st.inputTokens}
                onInput={e => {
                  const v = Number.parseInt((e.currentTarget as HTMLInputElement).value, 10);
                  if (!Number.isNaN(v) && v >= 0) setSt(p => ({ ...p, inputTokens: v }));
                }}
                class="bg-background h-9 w-full rounded-md border px-2.5 font-mono text-sm"
              />
            </div>

            <div>
              <div class="text-muted-foreground mb-1 flex justify-between text-xs">
                <label for="calc-out">{st.inputMode === "req" ? "Output / Request" : "Total Output Tokens"}</label>
                <span class="font-mono text-foreground">{st.outputTokens.toLocaleString()}</span>
              </div>
              <input
                id="calc-out"
                type="number"
                min={0}
                step={500}
                value={st.outputTokens}
                onInput={e => {
                  const v = Number.parseInt((e.currentTarget as HTMLInputElement).value, 10);
                  if (!Number.isNaN(v) && v >= 0) setSt(p => ({ ...p, outputTokens: v }));
                }}
                class="bg-background h-9 w-full rounded-md border px-2.5 font-mono text-sm"
              />
            </div>

            {st.inputMode === "req" && (
              <div>
                <div class="text-muted-foreground mb-1 flex justify-between text-xs">
                  <label for="calc-vol">Requests (Volume)</label>
                  <span class="font-mono text-foreground">{st.requestCount.toLocaleString()}</span>
                </div>
                <input
                  id="calc-vol"
                  type="number"
                  min={1}
                  step={1000}
                  value={st.requestCount}
                  onInput={e => {
                    const v = Number.parseInt((e.currentTarget as HTMLInputElement).value, 10);
                    if (!Number.isNaN(v) && v >= 1) setSt(p => ({ ...p, requestCount: v }));
                  }}
                  class="bg-background h-9 w-full rounded-md border px-2.5 font-mono text-sm"
                />
                <div class="mt-1.5 grid grid-cols-4 gap-1">
                  {VOLUMES.map(v => (
                    <button
                      key={v.label}
                      type="button"
                      aria-pressed={st.requestCount === v.val}
                      onClick={() => setSt(p => ({ ...p, requestCount: v.val }))}
                      class={`h-6 rounded-xs border font-mono text-[11px] ${
                        st.requestCount === v.val
                          ? "border-[var(--badge-border)] bg-[var(--tan-499-surface)] text-[var(--badge-text)] font-semibold"
                          : "bg-background text-muted-foreground"
                      }`}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
                <div class="bg-muted mt-2 flex items-center justify-between rounded-xs border px-2.5 py-1.5 font-mono text-[11px]">
                  <span class="text-muted-foreground">Total</span>
                  <span>
                    {fmtCompactTokens(totalIn)} in / {fmtCompactTokens(totalOut)} out
                  </span>
                </div>
              </div>
            )}

            <div>
              <div class="text-muted-foreground mb-1 flex justify-between text-xs">
                <label for="calc-cache">Prompt Cache Hit Rate</label>
                <span class="font-mono text-foreground">{st.cacheHitRate}%</span>
              </div>
              <input
                id="calc-cache"
                type="range"
                min={0}
                max={90}
                step={10}
                value={st.cacheHitRate}
                onInput={e =>
                  setSt(p => ({
                    ...p,
                    cacheHitRate: Number.parseInt((e.currentTarget as HTMLInputElement).value, 10) || 0,
                  }))
                }
                class="w-full accent-[var(--accent)]"
              />
            </div>

            <div>
              <div class="mb-1.5 flex items-center justify-between gap-2">
                <span class="text-muted-foreground text-[11px] font-semibold uppercase">Context Tier</span>
                <button
                  type="button"
                  aria-pressed={st.batchMode}
                  onClick={() => setSt(p => ({ ...p, batchMode: !p.batchMode }))}
                  class={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                    st.batchMode
                      ? "border-[var(--badge-border)] bg-[var(--tan-499-surface)] text-[var(--badge-text)]"
                      : "text-muted-foreground"
                  }`}
                >
                  Batch API (-50%)
                </button>
              </div>
              <div role="group" aria-label="Context tier" class="bg-muted grid grid-cols-3 rounded-md border p-0.5 text-[11px]">
                {(["short", "auto", "long"] as const).map(mode => {
                  const disabled = mode === "auto" && st.inputMode === "raw";
                  return (
                    <button
                      key={mode}
                      type="button"
                      disabled={disabled}
                      aria-pressed={st.contextMode === mode}
                      onClick={() => setSt(p => ({ ...p, contextMode: mode }))}
                      class={`rounded-xs py-1 font-medium capitalize ${
                        st.contextMode === mode ? "bg-surface text-foreground" : "text-muted-foreground"
                      } ${disabled ? "cursor-not-allowed opacity-50" : ""}`}
                    >
                      {mode}
                    </button>
                  );
                })}
              </div>
              <p class="text-muted-foreground mt-2 text-[10px] leading-relaxed">
                Cache and Batch (-50%) discounts are estimates.
              </p>
            </div>
          </div>

          <div class="bg-surface space-y-3 rounded-md border p-4">
            <div>
              <h2 class="text-muted-foreground mb-2 text-[11px] font-semibold uppercase">Direct API</h2>
              <div class="flex flex-wrap gap-1.5">
                {DIRECT_PROVIDERS.map(p => {
                  const on = st.providers.includes(p);
                  return (
                    <button
                      key={p}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggleProvider(p)}
                      class={`inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[11px] transition-colors ${
                        on
                          ? "border-[var(--badge-border)] bg-[var(--tan-499-surface)] text-[var(--badge-text)] font-semibold"
                          : "border-border bg-muted/60 text-muted-foreground font-medium line-through decoration-1 hover:text-foreground"
                      }`}
                    >
                      <span class={`dot ${on ? "" : "opacity-35 grayscale"}`} style={{ backgroundColor: `var(--dot-${p})` }} />
                      {PROVIDER_LABELS[p]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <h2 class="text-muted-foreground mb-2 text-[11px] font-semibold uppercase">Open Models (CSP)</h2>
              <div class="flex flex-wrap gap-1.5">
                {CSP_PROVIDERS.map(p => {
                  const on = st.providers.includes(p);
                  return (
                    <button
                      key={p}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggleProvider(p)}
                      class={`inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[11px] transition-colors ${
                        on
                          ? "border-[var(--badge-border)] bg-[var(--tan-499-surface)] text-[var(--badge-text)] font-semibold"
                          : "border-border bg-muted/60 text-muted-foreground font-medium line-through decoration-1 hover:text-foreground"
                      }`}
                    >
                      <span class={`dot ${on ? "" : "opacity-35 grayscale"}`} style={{ backgroundColor: `var(--dot-${p})` }} />
                      {PROVIDER_LABELS[p]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <h2 class="text-muted-foreground mb-2 text-[11px] font-semibold uppercase">Open Models (Family)</h2>
              <div class="flex flex-wrap gap-1.5">
                {OPEN_FAMILIES.map(f => {
                  const on = st.families.includes(f);
                  return (
                    <button
                      key={f}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggleFamily(f)}
                      class={`inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[11px] transition-colors ${
                        on
                          ? "border-[var(--badge-border)] bg-[var(--tan-499-surface)] text-[var(--badge-text)] font-semibold"
                          : "border-border bg-muted/60 text-muted-foreground font-medium line-through decoration-1 hover:text-foreground"
                      }`}
                    >
                      <span class={`dot ${on ? "" : "opacity-35 grayscale"}`} style={{ backgroundColor: `var(--dot-${f})` }} />
                      {FAMILY_LABELS[f]}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </aside>

        <div class="min-w-0 space-y-4">
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div class="bg-surface rounded-md border p-3.5">
              <div class="text-muted-foreground text-[11px] font-semibold uppercase">Cheapest</div>
              <div class="mt-1 font-mono text-lg font-semibold text-[var(--badge-text)]">
                {byTotal[0] ? fmtCost(byTotal[0].cost.totalCost) : "—"}
              </div>
              <div class="text-muted-foreground truncate text-xs">
                {byTotal[0] ? `${byTotal[0].m.name} (${PROVIDER_LABELS[byTotal[0].m.provider]})` : "—"}
              </div>
            </div>
            <div class="bg-surface rounded-md border p-3.5">
              <div class="text-muted-foreground text-[11px] font-semibold uppercase">Median</div>
              <div class="mt-1 font-mono text-lg font-semibold">
                {medianVal !== null ? fmtCost(medianVal) : "—"}
              </div>
              <div class="text-muted-foreground text-xs">Median across shown models</div>
            </div>
            <div class="bg-surface rounded-md border p-3.5">
              <div class="text-muted-foreground text-[11px] font-semibold uppercase">Price Spread</div>
              <div class="mt-1 font-mono text-lg font-semibold">
                {minTotal > 0 ? `${(maxTotal / minTotal).toFixed(1)}x` : "—"}
              </div>
              <div class="text-muted-foreground text-xs">Highest vs cheapest</div>
            </div>
          </div>

          <section class="bg-surface rounded-md border p-4">
            <div class="mb-3 flex items-center justify-between gap-2">
              <h2 class="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
                {pinnedRows.length > 0 ? `Pinned (${pinnedRows.length})` : "Top 5 Cheapest"} —{" "}
                {st.barScale === "log" ? "Total Cost (Log)" : "Input / Output Breakdown"}
              </h2>
              <div role="group" aria-label="Chart scale" class="bg-muted inline-flex rounded-md border p-0.5 text-[11px]">
                <button
                  type="button"
                  aria-pressed={st.barScale === "linear"}
                  onClick={() => setSt(p => ({ ...p, barScale: "linear" }))}
                  class={`rounded-xs px-2 py-0.5 font-medium ${st.barScale === "linear" ? "bg-surface text-foreground" : "text-muted-foreground"}`}
                >
                  Linear
                </button>
                <button
                  type="button"
                  aria-pressed={st.barScale === "log"}
                  onClick={() => setSt(p => ({ ...p, barScale: "log" }))}
                  class={`rounded-xs px-2 py-0.5 font-medium ${st.barScale === "log" ? "bg-surface text-foreground" : "text-muted-foreground"}`}
                >
                  Log
                </button>
              </div>
            </div>
            <SvgBarChart items={barItems} scale={st.barScale} />
          </section>

          <div class="bg-surface overflow-x-auto rounded-md border">
            <div class="text-muted-foreground flex flex-wrap items-center justify-between gap-2 border-b px-3.5 py-2.5 text-xs">
              <span>
                <strong class="text-foreground">{byTotal.length}</strong> models ·{" "}
                {st.inputMode === "req"
                  ? `${fmtCompactTokens(st.inputTokens)} in / ${fmtCompactTokens(st.outputTokens)} out x ${fmtCompactTokens(st.requestCount)}`
                  : `Total ${fmtCompactTokens(totalIn)} in / ${fmtCompactTokens(totalOut)} out`}
              </span>
              {pinnedRows.length > 0 && (
                <span class="tan-badge">
                  Pinned {pinnedRows.length}/{MAX_PINNED}
                </span>
              )}
            </div>

            <table class="w-full border-collapse text-xs" aria-label="LLM cost simulation results">
              <thead>
                <tr class="bg-muted text-muted-foreground border-b text-[11px] uppercase">
                  <th class="w-9 px-2.5 py-2.5 text-left">Pin</th>
                  <th class="w-9 px-2 py-2.5 text-left">#</th>
                  <th class="px-2.5 py-2.5 text-left" aria-sort={st.sortKey === "name" ? (st.sortDir === "asc" ? "ascending" : "descending") : "none"}>
                    <button type="button" onClick={() => toggleSort("name")} class="font-semibold hover:text-foreground">
                      Model {st.sortKey === "name" ? (st.sortDir === "asc" ? "↑" : "↓") : ""}
                    </button>
                  </th>
                  {(
                    [
                      ["input", "Input"],
                      ["output", "Output"],
                      ["total", "Total"],
                    ] as const
                  ).map(([k, label]) => (
                    <th
                      key={k}
                      class="px-2.5 py-2.5 text-right"
                      aria-sort={st.sortKey === k ? (st.sortDir === "asc" ? "ascending" : "descending") : "none"}
                    >
                      <button type="button" onClick={() => toggleSort(k)} class="font-semibold hover:text-foreground">
                        {label} {st.sortKey === k ? (st.sortDir === "asc" ? "↑" : "↓") : ""}
                      </button>
                    </th>
                  ))}
                  <th class="px-2.5 py-2.5 text-right">vs Best</th>
                  <th class="px-2.5 py-2.5 text-right">Card</th>
                </tr>
              </thead>
              <tbody>
                {displaySorted.length === 0 ? (
                  <tr>
                    <td colSpan={8} class="text-muted-foreground px-4 py-8 text-center text-xs">
                      No models match your filters. Try adjusting the search or provider toggles.
                    </td>
                  </tr>
                ) : (
                  <>
                    {pinnedRows.map((item, idx) =>
                      renderRow(item, true, idx === pinnedRows.length - 1 && regularRows.length > 0),
                    )}
                    {regularRows.map(item => renderRow(item, false, false))}
                  </>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div
        role="status"
        aria-live="polite"
        class={`bg-foreground text-background fixed right-5 bottom-5 z-50 rounded-md px-3.5 py-2 text-xs font-medium shadow-md ${
          toast ? "" : "sr-only"
        }`}
      >
        {toast}
      </div>
    </div>
  );
}
