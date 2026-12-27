import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import type { SlimDirectModel } from "../../lib/data.ts";
import {
  blended3to1,
  compareModelVersions,
  daysUntil,
  DIRECT_PROVIDERS,
  fmtContextWindow,
  fmtPrice,
  getEffectiveCacheReadPrice,
  PROVIDER_LABELS,
  rowsToMarkdown,
  type DirectProvider,
} from "../../lib/calc.ts";
import { PROVIDER_META } from "../../lib/endpoints.ts";
import SvgScatterPlot from "../charts/SvgScatterPlot.tsx";

interface Props {
  models: SlimDirectModel[];
}

type SortKey = "default" | "context" | "input" | "output" | "cache" | "blended";

export default function PricingIsland({ models }: Props) {
  const [query, setQuery] = useState("");
  const [providers, setProviders] = useState<Set<DirectProvider>>(() => new Set(DIRECT_PROVIDERS));
  const [showLong, setShowLong] = useState(false);
  const [imminentOnly, setImminentOnly] = useState(false);
  const [scatterScale, setScatterScale] = useState<"log" | "linear">("log");
  const [sortKey, setSortKey] = useState<SortKey>("default");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [copiedMsg, setCopiedMsg] = useState("");
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const imminentModels = useMemo(
    () =>
      models.filter(m => {
        const d = daysUntil(m.shutdown_date);
        return d !== null && d >= 0 && d <= 30;
      }),
    [models],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const getIn = (m: SlimDirectModel) =>
      showLong && m.long_context ? m.long_context.input_price_per_mtok : m.input_price_per_mtok;
    const getOut = (m: SlimDirectModel) =>
      showLong && m.long_context ? m.long_context.output_price_per_mtok : m.output_price_per_mtok;
    const getCache = (m: SlimDirectModel) =>
      getEffectiveCacheReadPrice(m, showLong && m.long_context != null);
    const sign = sortDir === "asc" ? 1 : -1;

    return models
      .filter(m => {
        if (!providers.has(m.provider)) return false;
        if (imminentOnly) {
          const d = daysUntil(m.shutdown_date);
          if (d === null || d < 0 || d > 30) return false;
        }
        if (q) {
          const hay = `${m.name} ${m.provider} ${PROVIDER_LABELS[m.provider]}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortKey === "context") return sign * ((a.max_context_tokens ?? 0) - (b.max_context_tokens ?? 0));
        if (sortKey === "input") return sign * (getIn(a) - getIn(b));
        if (sortKey === "output") return sign * (getOut(a) - getOut(b));
        if (sortKey === "cache") return sign * ((getCache(a) ?? Infinity) - (getCache(b) ?? Infinity));
        if (sortKey === "blended") {
          return sign * (blended3to1(getIn(a), getOut(a)) - blended3to1(getIn(b), getOut(b)));
        }
        const pi = DIRECT_PROVIDERS.indexOf(a.provider) - DIRECT_PROVIDERS.indexOf(b.provider);
        if (pi !== 0) return pi;
        return compareModelVersions(a, b);
      });
  }, [models, query, providers, showLong, imminentOnly, sortKey, sortDir]);

  const toggleProvider = (p: DirectProvider) => {
    setProviders(prev => {
      const next = new Set(prev);
      if (next.has(p)) {
        if (next.size > 1) next.delete(p);
      } else {
        next.add(p);
      }
      return next;
    });
  };

  const toggleSort = (key: SortKey) => {
    if (key === "default") {
      setSortKey("default");
      setSortDir("asc");
    } else if (sortKey === key) {
      setSortDir(d => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
  };

  const scrollToModel = (id: string) => {
    const row = document.querySelector<HTMLTableRowElement>(`tr[data-model-id="${CSS.escape(id)}"]`);
    if (!row) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    row.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "center" });
    row.classList.remove("row-highlight");
    void row.offsetWidth;
    row.classList.add("row-highlight");
  };

  const handleCopyMd = async () => {
    const md = rowsToMarkdown(
      ["Model", "Provider", "Context", "Input ($/MTok)", "Output ($/MTok)", "Cache Read", "Blended (3:1)"],
      filtered.map(m => {
        const useLong = showLong && m.long_context != null;
        const inp = useLong && m.long_context ? m.long_context.input_price_per_mtok : m.input_price_per_mtok;
        const out = useLong && m.long_context ? m.long_context.output_price_per_mtok : m.output_price_per_mtok;
        return [
          m.name,
          PROVIDER_LABELS[m.provider],
          fmtContextWindow(m.max_context_tokens),
          fmtPrice(inp),
          fmtPrice(out),
          fmtPrice(getEffectiveCacheReadPrice(m, useLong)),
          fmtPrice(blended3to1(inp, out)),
        ];
      }),
    );
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    try {
      await navigator.clipboard.writeText(md);
      setCopiedMsg(`Copied (${filtered.length})`);
    } catch {
      setCopiedMsg("Copy failed");
    }
    copyTimerRef.current = setTimeout(() => setCopiedMsg(""), 2000);
  };

  return (
    <div class="space-y-4">
      <div role="status" aria-live="polite" class="sr-only">{copiedMsg}</div>
      {imminentModels.length > 0 && (
        <div
          role="alert"
          class="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--danger)] bg-[var(--danger-surface)] px-3.5 py-2.5 text-xs text-[var(--danger)]"
        >
          <span>
            {imminentModels.length} model(s) shutting down within 30 days ({imminentModels.map(m => m.name).join(", ")})
          </span>
          <button
            type="button"
            onClick={() => setImminentOnly(v => !v)}
            class="bg-surface rounded-md border border-[var(--danger)] px-2.5 py-1 text-[11px] font-semibold"
          >
            {imminentOnly ? "Show All" : "Show Ending Soon"}
          </button>
        </div>
      )}

      <div class="bg-surface flex flex-wrap items-center gap-2.5 rounded-md border p-3">
        <input
          type="search"
          value={query}
          onInput={e => setQuery((e.currentTarget as HTMLInputElement).value)}
          placeholder="Search API models..."
          aria-label="Search API models"
          class="bg-background h-8 w-full rounded-md border px-2.5 text-xs sm:w-56"
        />

        <div class="flex flex-wrap items-center gap-1.5">
          {DIRECT_PROVIDERS.map(p => {
            const on = providers.has(p);
            return (
              <button
                key={p}
                type="button"
                aria-pressed={on}
                onClick={() => toggleProvider(p)}
                class={`inline-flex h-8 items-center gap-1.5 rounded-full border px-2.5 text-[11px] transition-colors ${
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

        <div class="ml-auto flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-pressed={showLong}
            onClick={() => setShowLong(v => !v)}
            class={`h-7 rounded-full border px-2.5 text-[11px] font-medium ${
              showLong ? "bg-[var(--tan-499-surface)] text-[var(--badge-text)] border-[var(--badge-border)]" : "text-muted-foreground"
            }`}
          >
            Long Context Pricing
          </button>

          <button
            type="button"
            onClick={handleCopyMd}
            class="bg-background hover:bg-muted h-7 rounded-md border px-2.5 text-[11px] font-medium"
          >
            {copiedMsg || "Copy MD"}
          </button>

          <span class="text-muted-foreground font-mono text-[11px]">
            {filtered.length} / {models.length}
          </span>
        </div>
      </div>

      <section class="bg-surface rounded-md border p-4">
        <div class="mb-3 flex items-center justify-between gap-2">
          <h2 class="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
            Price Positioning — Input vs Output
          </h2>
          <div class="bg-muted inline-flex rounded-md border p-0.5 text-[11px]" role="group" aria-label="Scatter plot axis scale">
            <button
              type="button"
              aria-pressed={scatterScale === "log"}
              onClick={() => setScatterScale("log")}
              class={`rounded-xs px-2 py-0.5 font-medium ${scatterScale === "log" ? "bg-surface text-foreground" : "text-muted-foreground"}`}
            >
              Log
            </button>
            <button
              type="button"
              aria-pressed={scatterScale === "linear"}
              onClick={() => setScatterScale("linear")}
              class={`rounded-xs px-2 py-0.5 font-medium ${scatterScale === "linear" ? "bg-surface text-foreground" : "text-muted-foreground"}`}
            >
              Linear
            </button>
          </div>
        </div>
        <SvgScatterPlot
          models={filtered}
          showLong={showLong}
          scale={scatterScale}
          onSelectModel={scrollToModel}
        />
      </section>

      <div class="bg-surface overflow-x-auto rounded-md border">
        <table class="w-full border-collapse text-xs" aria-label="Direct API model pricing table">
          <thead>
            <tr class="bg-muted text-muted-foreground border-b text-[11px] uppercase">
              <th class="px-3 py-2.5 text-left" aria-sort="none">
                <button type="button" onClick={() => toggleSort("default")} class="font-semibold hover:text-foreground">
                  Model
                </button>
              </th>
              {(
                [
                  ["context", "Context"],
                  ["input", "Input"],
                  ["output", "Output"],
                  ["cache", "Cache Read"],
                  ["blended", "Blended (3:1)"],
                ] as const
              ).map(([k, label]) => (
                <th
                  key={k}
                  class="px-3 py-2.5 text-right"
                  aria-sort={sortKey === k ? (sortDir === "asc" ? "ascending" : "descending") : "none"}
                >
                  <button type="button" onClick={() => toggleSort(k)} class="font-semibold hover:text-foreground">
                    {label} {sortKey === k ? (sortDir === "asc" ? "↑" : "↓") : ""}
                  </button>
                </th>
              ))}
              <th class="px-3 py-2.5 text-right">Long Context</th>
              <th class="px-3 py-2.5 text-right">Shutdown</th>
              <th class="px-3 py-2.5 text-right">Card</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={9} class="text-muted-foreground px-4 py-8 text-center text-xs">
                  No API models match your filters.
                </td>
              </tr>
            ) : (
              filtered.map(m => {
                const useLong = showLong && m.long_context != null;
                const inp = useLong && m.long_context ? m.long_context.input_price_per_mtok : m.input_price_per_mtok;
                const out = useLong && m.long_context ? m.long_context.output_price_per_mtok : m.output_price_per_mtok;
                const cache = getEffectiveCacheReadPrice(m, useLong);
                const sdDays = daysUntil(m.shutdown_date);

                return (
                  <tr key={m.id} data-model-id={m.id} class="hover:bg-muted/50 border-b last:border-b-0">
                    <td class="px-3 py-2.5">
                      <div class="flex items-center gap-2">
                        <span class="dot" style={{ backgroundColor: `var(--dot-${m.provider})` }} />
                        <a href={`/models/${m.id}/`} class="hover:text-accent font-medium underline-offset-4 hover:underline">
                          {m.name}
                        </a>
                        <span class="text-muted-foreground text-[11px]">{PROVIDER_LABELS[m.provider]}</span>
                      </div>
                    </td>
                    <td class="num text-muted-foreground px-3 py-2.5">{fmtContextWindow(m.max_context_tokens)}</td>
                    <td class="num px-3 py-2.5 font-medium">{fmtPrice(inp)}</td>
                    <td class="num px-3 py-2.5 font-medium">{fmtPrice(out)}</td>
                    <td class="num text-muted-foreground px-3 py-2.5">{fmtPrice(cache)}</td>
                    <td class="num text-muted-foreground px-3 py-2.5">{fmtPrice(blended3to1(inp, out))}</td>
                    <td class="num px-3 py-2.5 text-[11px] text-[var(--warn)]">
                      {m.long_context
                        ? `>${Math.round(m.long_context.threshold_tokens / 1000)}K · ${fmtPrice(m.long_context.input_price_per_mtok)} / ${fmtPrice(m.long_context.output_price_per_mtok)}`
                        : "—"}
                    </td>
                    <td class="num px-3 py-2.5">
                      {m.shutdown_date ? (
                        <span
                          class={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                            sdDays !== null && sdDays <= 30
                              ? "border-[var(--danger)] bg-[var(--danger-surface)] text-[var(--danger)]"
                              : sdDays !== null && sdDays <= 90
                                ? "border-[var(--coyote-498-brand)] bg-[var(--warn-surface)] text-[var(--warn)]"
                                : "border-border text-muted-foreground"
                          }`}
                        >
                          {sdDays !== null && sdDays < 0
                            ? `Ended · ${m.shutdown_date}`
                            : sdDays !== null && sdDays <= 90
                              ? `D-${sdDays} · ${m.shutdown_date}`
                              : m.shutdown_date}
                        </span>
                      ) : (
                        <span class="text-muted-foreground">—</span>
                      )}
                    </td>
                    <td class="px-3 py-2.5 text-right">
                      <a
                        href={`/models/${m.id}/`}
                        class="bg-background hover:border-[var(--badge-border)] hover:text-accent rounded-xs border px-2 py-0.5 text-[11px] font-medium"
                      >
                        Details
                      </a>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <div class="text-muted-foreground flex flex-wrap items-center gap-2 text-xs">
        <span>Official pricing sources:</span>
        {DIRECT_PROVIDERS.map(p => (
          <a
            key={p}
            href={PROVIDER_META[p].pricingUrl}
            target="_blank"
            rel="noopener"
            class="bg-surface hover:border-[var(--badge-border)] inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px]"
          >
            <span class="dot" style={{ backgroundColor: `var(--dot-${p})` }} />
            {PROVIDER_LABELS[p]}
          </a>
        ))}
      </div>
    </div>
  );
}
