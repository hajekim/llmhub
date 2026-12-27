import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import type { OpenModel } from "../../schemas/pricing.ts";
import {
  blended3to1,
  compareModelVersions,
  CSP_PROVIDERS,
  daysUntil,
  FAMILY_LABELS,
  fmtPrice,
  OPEN_FAMILIES,
  PROVIDER_LABELS,
  rowsToMarkdown,
  type CspProvider,
  type OpenFamily,
} from "../../lib/calc.ts";
import { CSP_REGION_DOCS } from "../../lib/endpoints.ts";

interface Props {
  models: OpenModel[];
  lastUpdated: string;
}

type BestBy = "blended" | "input" | "output";
type SortKey = "default" | "aws" | "gcp" | "azure" | "best";

function cspMetric(data: { input: number; output: number } | null, bestBy: BestBy): number | null {
  if (!data) return null;
  if (bestBy === "input") return data.input;
  if (bestBy === "output") return data.output;
  return blended3to1(data.input, data.output);
}

export default function OpenModelsIsland({ models, lastUpdated }: Props) {
  const [query, setQuery] = useState("");
  const [families, setFamilies] = useState<Set<OpenFamily>>(() => new Set(OPEN_FAMILIES));
  const [bestBy, setBestBy] = useState<BestBy>("blended");
  const [multiOnly, setMultiOnly] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>("default");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [copiedMsg, setCopiedMsg] = useState("");
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const ageDays = useMemo(() => {
    const d = daysUntil(lastUpdated);
    return d !== null ? -d : null;
  }, [lastUpdated]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const sign = sortDir === "asc" ? 1 : -1;
    const bestVal = (m: OpenModel) => {
      const vals = CSP_PROVIDERS.map(k => cspMetric(m[k], bestBy)).filter((v): v is number => v !== null);
      return vals.length ? Math.min(...vals) : Infinity;
    };

    return models
      .filter(m => {
        if (!families.has(m.family)) return false;
        const avail = CSP_PROVIDERS.filter(k => m[k] !== null).length;
        if (multiOnly && avail < 2) return false;
        if (q) {
          const notes = CSP_PROVIDERS.map(k => m[k]?.note ?? "").join(" ");
          const hay = `${m.name} ${m.family} ${FAMILY_LABELS[m.family]} ${notes}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortKey === "aws" || sortKey === "gcp" || sortKey === "azure") {
          return sign * ((cspMetric(a[sortKey], bestBy) ?? Infinity) - (cspMetric(b[sortKey], bestBy) ?? Infinity));
        }
        if (sortKey === "best") return sign * (bestVal(a) - bestVal(b));
        const fi = OPEN_FAMILIES.indexOf(a.family) - OPEN_FAMILIES.indexOf(b.family);
        if (fi !== 0) return fi;
        return compareModelVersions(a, b);
      });
  }, [models, query, families, bestBy, multiOnly, sortKey, sortDir]);

  const toggleFamily = (f: OpenFamily) => {
    setFamilies(prev => {
      const next = new Set(prev);
      if (next.has(f)) {
        if (next.size > 1) next.delete(f);
      } else {
        next.add(f);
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

  const handleCopyMd = async () => {
    const fmt = (d: { input: number; output: number } | null) =>
      d ? `${fmtPrice(d.input)} / ${fmtPrice(d.output)}` : "—";
    const md = rowsToMarkdown(
      ["Model", "Family", "AWS Bedrock", "GCP Model Garden", "Azure AI Foundry"],
      filtered.map(m => [m.name, FAMILY_LABELS[m.family], fmt(m.aws), fmt(m.gcp), fmt(m.azure)]),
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
      {ageDays !== null && ageDays > 30 && (
        <div
          role="status"
          class="rounded-md border border-[var(--coyote-498-brand)] bg-[var(--warn-surface)] px-3.5 py-2.5 text-xs text-[var(--warn)]"
        >
          Open Models (CSP) data is as of <strong class="font-mono">{lastUpdated}</strong> ({ageDays} days ago). Check official sources below for latest rates.
        </div>
      )}

      <div class="bg-surface flex flex-wrap items-center gap-2.5 rounded-md border p-3">
        <input
          type="search"
          value={query}
          onInput={e => setQuery((e.currentTarget as HTMLInputElement).value)}
          placeholder="Search open models or families..."
          aria-label="Search open models"
          class="bg-background h-8 w-full rounded-md border px-2.5 text-xs sm:w-56"
        />

        <div class="flex flex-wrap items-center gap-1.5">
          {OPEN_FAMILIES.map(f => {
            const on = families.has(f);
            return (
              <button
                key={f}
                type="button"
                aria-pressed={on}
                onClick={() => toggleFamily(f)}
                class={`inline-flex h-8 items-center gap-1.5 rounded-full border px-2.5 text-[11px] transition-colors ${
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

        <div class="ml-auto flex flex-wrap items-center gap-2">
          <div class="bg-muted inline-flex rounded-md border p-0.5 text-[11px]" role="group" aria-label="Best price metric">
            {(["blended", "input", "output"] as const).map(mode => (
              <button
                key={mode}
                type="button"
                aria-pressed={bestBy === mode}
                onClick={() => setBestBy(mode)}
                class={`rounded-xs px-2 py-1 font-medium ${
                  bestBy === mode ? "bg-surface text-foreground" : "text-muted-foreground"
                }`}
              >
                {mode === "blended" ? "Blended 3:1" : mode === "input" ? "Input" : "Output"}
              </button>
            ))}
          </div>

          <button
            type="button"
            aria-pressed={multiOnly}
            onClick={() => setMultiOnly(v => !v)}
            class={`h-7 rounded-full border px-2.5 text-[11px] font-medium ${
              multiOnly ? "bg-[var(--tan-499-surface)] text-[var(--badge-text)] border-[var(--badge-border)]" : "text-muted-foreground"
            }`}
          >
            Multi-CSP only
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

      <div class="bg-surface overflow-x-auto rounded-md border">
        <div class="text-muted-foreground flex flex-wrap items-center justify-between gap-2 border-b px-3.5 py-2.5 text-xs">
          <span>Serverless On-Demand ($/MTok · Input / Output) — AWS US East, GCP Global, Azure Global</span>
          <span class="tan-badge font-mono text-[11px]">Open Data: {lastUpdated}</span>
        </div>

        <table class="w-full border-collapse text-xs" aria-label="Open models CSP pricing matrix">
          <thead>
            <tr class="bg-muted text-muted-foreground border-b text-[11px] uppercase">
              <th class="px-3 py-2.5 text-left" aria-sort="none">
                <button type="button" onClick={() => toggleSort("default")} class="font-semibold hover:text-foreground">
                  Model
                </button>
              </th>
              {(["aws", "gcp", "azure"] as const).map(csp => (
                <th
                  key={csp}
                  class="px-3 py-2.5 text-right"
                  aria-sort={sortKey === csp ? (sortDir === "asc" ? "ascending" : "descending") : "none"}
                >
                  <button
                    type="button"
                    onClick={() => toggleSort(csp)}
                    class="inline-flex items-center gap-1.5 font-semibold hover:text-foreground"
                  >
                    <span class="dot" style={{ backgroundColor: `var(--dot-${csp})` }} />
                    {CSP_REGION_DOCS[csp].label}
                    {sortKey === csp && <span class="text-accent">{sortDir === "asc" ? "↑" : "↓"}</span>}
                  </button>
                </th>
              ))}
              <th
                class="px-3 py-2.5 text-right"
                aria-sort={sortKey === "best" ? (sortDir === "asc" ? "ascending" : "descending") : "none"}
              >
                <button type="button" onClick={() => toggleSort("best")} class="font-semibold hover:text-foreground">
                  Best CSP {sortKey === "best" ? (sortDir === "asc" ? "↑" : "↓") : ""}
                </button>
              </th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={5} class="text-muted-foreground px-4 py-8 text-center text-xs">
                  No open models match your filters.
                </td>
              </tr>
            ) : (
              filtered.map(m => {
                const scored = CSP_PROVIDERS.map(k => ({ key: k, val: cspMetric(m[k], bestBy) })).filter(
                  (x): x is { key: CspProvider; val: number } => x.val !== null,
                );
                const minVal = scored.length >= 2 ? Math.min(...scored.map(s => s.val)) : null;
                const maxVal = scored.length >= 2 ? Math.max(...scored.map(s => s.val)) : null;
                const winners =
                  minVal !== null ? scored.filter(s => Math.abs(s.val - minVal) < 1e-9).map(s => s.key) : [];

                return (
                  <tr key={m.id} class="hover:bg-muted/50 border-b last:border-b-0">
                    <td class="px-3 py-2.5">
                      <div class="flex items-center gap-2">
                        <span class="dot" style={{ backgroundColor: `var(--dot-${m.family})` }} />
                        <a
                          href={`/models/${m.id}/`}
                          class="font-medium underline decoration-border underline-offset-4 transition-colors hover:text-accent hover:decoration-accent"
                        >
                          {m.name}
                        </a>
                        <span class="text-muted-foreground text-[11px]">{FAMILY_LABELS[m.family]}</span>
                      </div>
                    </td>

                    {CSP_PROVIDERS.map(csp => {
                      const d = m[csp];
                      if (!d) {
                        return (
                          <td key={csp} class="bg-muted/40 text-muted-foreground px-3 py-2.5 text-center">
                            <span aria-hidden="true">—</span>
                            <span class="sr-only">Not available</span>
                          </td>
                        );
                      }
                      const isBest = winners.includes(csp);
                      return (
                        <td
                          key={csp}
                          class={`px-3 py-2.5 text-right ${isBest ? "bg-[var(--tan-499-surface)]" : ""}`}
                        >
                          <div class={`num ${isBest ? "text-[var(--badge-text)] font-semibold" : ""}`}>
                            {fmtPrice(d.input)} / {fmtPrice(d.output)}
                          </div>
                          <div class="text-muted-foreground mt-0.5 flex items-center justify-end gap-1 text-[10px]">
                            {isBest && <span class="tan-badge px-1.5 py-0 text-[10px]">Best</span>}
                            <span>{d.note ?? CSP_REGION_DOCS[csp].defaultRegion}</span>
                          </div>
                        </td>
                      );
                    })}

                    <td class="px-3 py-2.5 text-right">
                      {scored.length < 2 ? (
                        <span class="text-muted-foreground text-[11px]">Single CSP</span>
                      ) : winners.length === scored.length ? (
                        <span class="text-muted-foreground text-[11px]">Tie</span>
                      ) : (
                        <span class="tan-badge">
                          {winners.map(k => PROVIDER_LABELS[k]).join(" / ")}
                          {maxVal && minVal !== null && maxVal > 0
                            ? ` · -${Math.round((1 - minVal / maxVal) * 100)}%`
                            : ""}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <div class="text-muted-foreground flex flex-wrap items-center gap-2 text-xs">
        <span>Official pricing &amp; region sources:</span>
        {CSP_PROVIDERS.map(csp => (
          <a
            key={csp}
            href={CSP_REGION_DOCS[csp].pricingUrl}
            target="_blank"
            rel="noopener"
            class="bg-surface hover:border-[var(--badge-border)] inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px]"
          >
            <span class="dot" style={{ backgroundColor: `var(--dot-${csp})` }} />
            {CSP_REGION_DOCS[csp].label}
          </a>
        ))}
      </div>
    </div>
  );
}
