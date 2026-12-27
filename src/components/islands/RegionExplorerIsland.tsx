import { useMemo, useState } from "preact/hooks";
import {
  blended3to1,
  FAMILY_LABELS,
  fmtPrice,
  PROVIDER_LABELS,
  type AnyProvider,
  type OpenFamily,
} from "../../lib/calc.ts";
import { lookupRegion, projectMapPoint, WORLD_MAP_BOUNDS } from "../../lib/regions.ts";
import type { MultiRegionKey } from "../../lib/world-map.ts";
import type { ZdrInfo } from "../../schemas/pricing.ts";

export interface RegionExplorerModel {
  id: string;
  name: string;
  kind: "direct" | "open";
  provider: AnyProvider;
  family?: OpenFamily;
  inputPrice: number;
  outputPrice: number;
  zdrStatus: ZdrInfo["status"];
  channels: {
    provider: AnyProvider;
    globalEndpoint: boolean;
    regions: string[];
    zdrStatus: ZdrInfo["status"];
  }[];
}

interface Props {
  landPath: string;
  multiRegionPaths: Record<MultiRegionKey, string>;
  models: RegionExplorerModel[];
}

type CloudFilter = "aws" | "gcp" | "azure";
type ModelKindFilter = "all" | "direct" | "open";
const CLOUD_FILTERS: CloudFilter[] = ["aws", "gcp", "azure"];
const MULTI_REGION_ORDER: MultiRegionKey[] = ["us", "eu", "apac"];

// Google Gemini direct API runs on Google Cloud Vertex AI, so merge "google" and "gcp" under one GCP cloud filter.
function toCloudFilter(provider: AnyProvider): CloudFilter | null {
  if (provider === "google" || provider === "gcp") return "gcp";
  if (provider === "aws" || provider === "azure") return provider;
  return null;
}

function isMultiRegionKey(code: string): code is MultiRegionKey {
  return code === "us" || code === "eu" || code === "apac";
}

const ZDR_LABELS: Record<ZdrInfo["status"], string> = {
  supported: "ZDR",
  enterprise_only: "ZDR (Approval)",
  unsupported: "ZDR Exception",
  unknown: "Unverified",
};

interface RegionEntry {
  modelId: string;
  modelName: string;
  baseProvider: AnyProvider;
  channelProvider: AnyProvider;
  blended: number;
  zdrStatus: ZdrInfo["status"];
}

interface SelectableRegion {
  key: string;
  kind: "global" | "multi" | "single";
  code: string;
  label: string;
  area: string;
  multiKey?: MultiRegionKey;
  x?: number;
  y?: number;
  providers: AnyProvider[];
  entries: RegionEntry[];
}

export default function RegionExplorerIsland({
  landPath,
  multiRegionPaths,
  models,
}: Props) {
  const [query, setQuery] = useState("");
  const [kindFilter, setKindFilter] = useState<ModelKindFilter>("all");
  const [selectedClouds, setSelectedClouds] = useState<Set<CloudFilter>>(
    () => new Set(CLOUD_FILTERS),
  );
  const [zdrOnly, setZdrOnly] = useState(false);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const { width: W, height: H } = WORLD_MAP_BOUNDS;
  const latLines = useMemo(() => [60, 30, 0, -30].map(lat => projectMapPoint(lat, 0, W, H).y), []);
  const lonLines = useMemo(() => [-120, -60, 0, 60, 120].map(lon => projectMapPoint(0, lon, W, H).x), []);

  const toggleCloud = (c: CloudFilter) => {
    setSelectedClouds(prev => {
      const next = new Set(prev);
      if (next.has(c)) {
        if (next.size > 1) next.delete(c);
      } else {
        next.add(c);
      }
      return next;
    });
  };

  const { globalZone, multiZones, singlePins } = useMemo(() => {
    const q = query.trim().toLowerCase();
    const allCloudsActive = selectedClouds.size === CLOUD_FILTERS.length;

    const globalEntries: RegionEntry[] = [];
    const globalProviders: AnyProvider[] = [];
    const multiMap = new Map<MultiRegionKey, SelectableRegion>();
    const pinMap = new Map<string, SelectableRegion>();

    for (const m of models) {
      if (kindFilter !== "all" && m.kind !== kindFilter) continue;
      if (q) {
        const familyLabel = m.family ? FAMILY_LABELS[m.family] : "";
        const hay = `${m.name} ${m.id} ${PROVIDER_LABELS[m.provider]} ${familyLabel}`.toLowerCase();
        if (!hay.includes(q)) continue;
      }

      const blended = blended3to1(m.inputPrice, m.outputPrice);

      for (const ch of m.channels) {
        const matchesZdr =
          !zdrOnly ||
          ch.zdrStatus === "supported" ||
          ch.zdrStatus === "enterprise_only";
        if (!matchesZdr) continue;

        const cloud = toCloudFilter(ch.provider);
        const channelProv: AnyProvider = cloud ?? ch.provider;
        const matchesGlobalCloud = cloud !== null ? selectedClouds.has(cloud) : allCloudsActive;

        if (ch.globalEndpoint && matchesGlobalCloud) {
          if (!globalProviders.includes(channelProv)) globalProviders.push(channelProv);
          if (!globalEntries.some(e => e.modelId === m.id && e.channelProvider === channelProv)) {
            globalEntries.push({
              modelId: m.id,
              modelName: m.name,
              baseProvider: m.provider,
              channelProvider: channelProv,
              blended,
              zdrStatus: ch.zdrStatus,
            });
          }
        }

        if (cloud === null || !selectedClouds.has(cloud)) continue;

        for (const code of ch.regions) {
          const meta = lookupRegion(code);
          if (!meta) continue;

          if (isMultiRegionKey(meta.code)) {
            let zone = multiMap.get(meta.code);
            if (!zone) {
              zone = {
                key: `multi:${meta.code}`,
                kind: "multi",
                code: meta.code,
                label: meta.label,
                area: meta.area,
                multiKey: meta.code,
                providers: [],
                entries: [],
              };
              multiMap.set(meta.code, zone);
            }
            if (!zone.providers.includes(cloud)) zone.providers.push(cloud);
            if (!zone.entries.some(e => e.modelId === m.id && e.channelProvider === cloud)) {
              zone.entries.push({
                modelId: m.id,
                modelName: m.name,
                baseProvider: m.provider,
                channelProvider: cloud,
                blended,
                zdrStatus: ch.zdrStatus,
              });
            }
            continue;
          }

          const { x, y } = projectMapPoint(meta.lat, meta.lon, W, H);
          const coordKey = `pin:${Math.round(x / 6)}_${Math.round(y / 6)}`;
          let group = pinMap.get(coordKey);
          if (!group) {
            group = {
              key: coordKey,
              kind: "single",
              code: meta.code,
              label: meta.label,
              area: meta.area,
              x,
              y,
              providers: [],
              entries: [],
            };
            pinMap.set(coordKey, group);
          } else {
            const codes = group.code.split(" / ");
            if (!codes.includes(meta.code)) group.code = [...codes, meta.code].join(" / ");
            const labels = group.label.split(" · ");
            if (!labels.includes(meta.label)) group.label = [...labels, meta.label].join(" · ");
          }
          if (!group.providers.includes(cloud)) group.providers.push(cloud);
          if (!group.entries.some(e => e.modelId === m.id && e.channelProvider === cloud)) {
            group.entries.push({
              modelId: m.id,
              modelName: m.name,
              baseProvider: m.provider,
              channelProvider: cloud,
              blended,
              zdrStatus: ch.zdrStatus,
            });
          }
        }
      }
    }

    const gZone: SelectableRegion | null =
      globalEntries.length > 0
        ? {
            key: "global",
            kind: "global",
            code: "global",
            label: "Global Endpoint",
            area: "Auto-routed Worldwide",
            providers: globalProviders,
            entries: globalEntries,
          }
        : null;

    const sortedMulti = MULTI_REGION_ORDER
      .map(k => multiMap.get(k))
      .filter((z): z is SelectableRegion => z !== undefined);

    const sortedPins = Array.from(pinMap.values()).sort(
      (a, b) => b.entries.length - a.entries.length,
    );

    return { globalZone: gZone, multiZones: sortedMulti, singlePins: sortedPins };
  }, [models, query, kindFilter, selectedClouds, zdrOnly]);

  const allRegions = useMemo(() => {
    const list: SelectableRegion[] = [];
    if (globalZone) list.push(globalZone);
    list.push(...multiZones, ...singlePins);
    return list;
  }, [globalZone, multiZones, singlePins]);

  const activeRegion = useMemo(() => {
    const matched = allRegions.find(r => r.key === selectedKey);
    if (matched) return matched;
    return multiZones[0] ?? singlePins[0] ?? globalZone ?? null;
  }, [allRegions, selectedKey, multiZones, singlePins, globalZone]);

  const uniqueModelCountInActive = useMemo(() => {
    if (!activeRegion) return 0;
    return new Set(activeRegion.entries.map(e => e.modelId)).size;
  }, [activeRegion]);

  const isGlobalSelected = activeRegion?.key === "global";

  return (
    <div class="space-y-4">
      <div class="bg-surface flex flex-wrap items-center gap-2.5 rounded-md border p-3">
        <input
          type="search"
          value={query}
          onInput={e => setQuery((e.currentTarget as HTMLInputElement).value)}
          placeholder="Search models..."
          aria-label="Search models on region map"
          class="bg-background h-8 w-full rounded-md border px-2.5 text-xs sm:w-64"
        />

        <div role="group" aria-label="Model catalog filter" class="bg-muted inline-flex rounded-md border p-0.5 text-[11px]">
          {(
            [
              ["all", "All"],
              ["direct", "Direct"],
              ["open", "Open"],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              aria-pressed={kindFilter === val}
              onClick={() => setKindFilter(val)}
              class={`rounded-xs px-2.5 py-0.5 font-medium ${
                kindFilter === val ? "bg-surface text-foreground" : "text-muted-foreground"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div class="flex flex-wrap items-center gap-1.5" role="group" aria-label="Cloud provider filter">
          {CLOUD_FILTERS.map(c => {
            const on = selectedClouds.has(c);
            return (
              <button
                key={c}
                type="button"
                aria-pressed={on}
                onClick={() => toggleCloud(c)}
                class={`inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[11px] transition-colors ${
                  on
                    ? "border-[var(--badge-border)] bg-[var(--tan-499-surface)] text-[var(--badge-text)] font-semibold"
                    : "border-border bg-muted/60 text-muted-foreground font-medium line-through decoration-1 hover:text-foreground"
                }`}
              >
                <span
                  class={`dot ${on ? "" : "opacity-35 grayscale"}`}
                  style={{ backgroundColor: `var(--dot-${c})` }}
                />
                {PROVIDER_LABELS[c]}
              </button>
            );
          })}
        </div>

        <div role="group" aria-label="ZDR filter" class="bg-muted ml-auto inline-flex rounded-md border p-0.5 text-[11px]">
          {(
            [
              [false, "All"],
              [true, "ZDR"],
            ] as const
          ).map(([val, label]) => (
            <button
              key={label}
              type="button"
              aria-pressed={zdrOnly === val}
              onClick={() => setZdrOnly(val)}
              class={`rounded-xs px-2.5 py-0.5 font-medium ${
                zdrOnly === val ? "bg-surface text-foreground" : "text-muted-foreground"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div class="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.65fr)_minmax(280px,1fr)]">
        <section class="bg-surface space-y-3 rounded-md border p-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
              Region Distribution ({multiZones.length} {multiZones.length === 1 ? "zone" : "zones"} · {singlePins.length} {singlePins.length === 1 ? "point" : "points"})
            </h2>
          </div>

          <div class="bg-muted/35 relative overflow-hidden rounded-md border p-2">
            <svg
              viewBox={`0 0 ${W} ${H}`}
              class="h-auto w-full select-none"
              role="group"
              aria-label="Global LLM supported regions world map"
            >
              <g stroke="var(--border)" stroke-width="0.6" stroke-dasharray="3 4" opacity="0.5">
                {latLines.map(y => (
                  <line key={`lat-${y}`} x1={0} y1={y} x2={W} y2={y} />
                ))}
                {lonLines.map(x => (
                  <line key={`lon-${x}`} x1={x} y1={0} x2={x} y2={H} />
                ))}
              </g>

              <path
                d={landPath}
                fill={isGlobalSelected ? "var(--ranger-green-brand)" : "var(--muted)"}
                fill-opacity={isGlobalSelected ? "0.24" : "1"}
                stroke={isGlobalSelected ? "var(--accent)" : "var(--border)"}
                stroke-width={isGlobalSelected ? "1.1" : "0.7"}
                stroke-linejoin="round"
              />

              {multiZones.map(zone => {
                const isSelected = activeRegion?.key === zone.key;
                const modelCount = new Set(zone.entries.map(e => e.modelId)).size;
                const d = zone.multiKey ? multiRegionPaths[zone.multiKey] : "";
                if (!d) return null;
                const fill =
                  zone.providers.length === 1
                    ? `var(--dot-${zone.providers[0]})`
                    : "var(--ranger-green-brand)";
                const label = `${zone.code} (${zone.label}) — ${modelCount} ${modelCount === 1 ? "model" : "models"}`;

                return (
                  <path
                    key={zone.key}
                    d={d}
                    fill={fill}
                    fill-opacity={isSelected ? "0.4" : "0.16"}
                    stroke={isSelected ? "var(--accent)" : fill}
                    stroke-width={isSelected ? "1.6" : "0.8"}
                    stroke-opacity={isSelected ? "1" : "0.55"}
                    stroke-linejoin="round"
                    role="button"
                    tabIndex={0}
                    aria-label={label}
                    aria-pressed={isSelected}
                    class="cursor-pointer transition-opacity hover:opacity-90"
                    onClick={() => setSelectedKey(zone.key)}
                    onFocus={() => setSelectedKey(zone.key)}
                    onKeyDown={e => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSelectedKey(zone.key);
                      }
                    }}
                  >
                    <title>{label}</title>
                  </path>
                );
              })}

              {singlePins.map(pin => {
                const isSelected = activeRegion?.key === pin.key;
                const modelCount = new Set(pin.entries.map(e => e.modelId)).size;
                const r = Math.min(8.5, 4.5 + Math.sqrt(modelCount) * 0.75);
                const dotColor =
                  pin.providers.length === 1
                    ? `var(--dot-${pin.providers[0]})`
                    : "var(--ranger-green-brand)";
                const label = `${pin.code} (${pin.label}) — ${modelCount} ${modelCount === 1 ? "model" : "models"}`;

                return (
                  <g key={pin.key}>
                    {isSelected && (
                      <circle
                        cx={pin.x}
                        cy={pin.y}
                        r={r + 5}
                        fill="none"
                        stroke="var(--accent)"
                        stroke-width="1.8"
                        stroke-dasharray="3 2"
                      />
                    )}
                    <circle
                      cx={pin.x}
                      cy={pin.y}
                      r={r}
                      fill={dotColor}
                      stroke="var(--surface)"
                      stroke-width="1.5"
                      role="button"
                      tabIndex={0}
                      aria-label={label}
                      aria-pressed={isSelected}
                      style={{ transformBox: "fill-box", transformOrigin: "center" }}
                      class="cursor-pointer transition-transform hover:scale-125 focus-visible:scale-125"
                      onClick={() => setSelectedKey(pin.key)}
                      onFocus={() => setSelectedKey(pin.key)}
                      onKeyDown={e => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedKey(pin.key);
                        }
                      }}
                    >
                      <title>{label}</title>
                    </circle>
                  </g>
                );
              })}
            </svg>
          </div>

          {allRegions.length > 0 ? (
            <div class="flex flex-wrap gap-1.5">
              {allRegions.map(reg => {
                const isSelected = activeRegion?.key === reg.key;
                const modelCount = new Set(reg.entries.map(e => e.modelId)).size;
                return (
                  <button
                    key={reg.key}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedKey(reg.key)}
                    class={`inline-flex items-center gap-1.5 rounded-xs border px-2 py-0.5 font-mono text-[11px] transition-colors ${
                      isSelected
                        ? "border-[var(--badge-border)] bg-[var(--tan-499-surface)] text-[var(--badge-text)] font-semibold"
                        : "bg-background text-foreground hover:bg-muted"
                    }`}
                  >
                    <span>{reg.code}</span>
                    <span class="text-muted-foreground font-sans text-[10px]">{reg.label}</span>
                    <span class="text-muted-foreground text-[10px]">({modelCount})</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <p class="text-muted-foreground py-4 text-center text-xs">
              No regions match the current filters.
            </p>
          )}
        </section>

        <aside class="bg-surface flex flex-col rounded-md border p-4">
          {activeRegion ? (
            <>
              <div class="border-b pb-2.5" aria-live="polite">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <h2 class="font-mono text-sm font-semibold">
                    {activeRegion.code}
                  </h2>
                  <span class="tan-badge">
                    {uniqueModelCountInActive} {uniqueModelCountInActive === 1 ? "model" : "models"}
                  </span>
                </div>
                <p class="text-muted-foreground mt-0.5 text-xs">
                  {activeRegion.label} · {activeRegion.area}
                </p>
              </div>

              <ul class="mt-3 max-h-[380px] space-y-2 overflow-y-auto pr-1">
                {activeRegion.entries.map(entry => (
                  <li
                    key={`${entry.modelId}-${entry.channelProvider}`}
                    class="bg-background hover:border-[var(--badge-border)] rounded-xs border p-2.5 text-xs transition-colors"
                  >
                    <div class="flex items-center justify-between gap-2">
                      <a
                        href={`/models/${entry.modelId}/`}
                        class="hover:text-accent truncate font-semibold underline-offset-4 hover:underline"
                      >
                        {entry.modelName}
                      </a>
                      <span class="text-muted-foreground shrink-0 font-mono text-[11px]">
                        {fmtPrice(entry.blended)}
                      </span>
                    </div>
                    <div class="mt-1 flex flex-wrap items-center gap-1.5 text-[10px]">
                      <span class="inline-flex items-center gap-1 font-medium">
                        <span
                          class="dot"
                          style={{ backgroundColor: `var(--dot-${entry.channelProvider})` }}
                        />
                        {PROVIDER_LABELS[entry.channelProvider]}
                      </span>
                      <span class="text-muted-foreground">·</span>
                      <span class="text-muted-foreground">{ZDR_LABELS[entry.zdrStatus]}</span>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p class="text-muted-foreground my-auto text-center text-xs">
              No region data available.
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}
