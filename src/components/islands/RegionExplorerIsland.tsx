import { useMemo, useState } from "preact/hooks";
import {
  blended3to1,
  fmtPrice,
  PROVIDER_LABELS,
  type AnyProvider,
} from "../../lib/calc.ts";
import { lookupRegion, projectMapPoint, WORLD_MAP_BOUNDS } from "../../lib/regions.ts";
import type { ZdrInfo } from "../../schemas/pricing.ts";

export interface RegionExplorerModel {
  id: string;
  name: string;
  provider: AnyProvider;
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
  models: RegionExplorerModel[];
}

type CloudFilter = "aws" | "gcp" | "azure";
const CLOUD_FILTERS: CloudFilter[] = ["aws", "gcp", "azure"];

// Google Gemini direct API runs on Google Cloud Vertex AI, so merge "google" and "gcp" under one GCP cloud filter.
function toCloudFilter(provider: AnyProvider): CloudFilter | null {
  if (provider === "google" || provider === "gcp") return "gcp";
  if (provider === "aws" || provider === "azure") return provider;
  return null;
}

const ZDR_LABELS: Record<ZdrInfo["status"], string> = {
  supported: "ZDR 지원",
  enterprise_only: "ZDR 승인",
  unsupported: "ZDR 예외",
  unknown: "미확인",
};

interface RegionPinGroup {
  key: string;
  codes: string[];
  labels: string[];
  area: string;
  x: number;
  y: number;
  isMultiRegion: boolean;
  providers: AnyProvider[];
  entries: {
    modelId: string;
    modelName: string;
    baseProvider: AnyProvider;
    channelProvider: AnyProvider;
    blended: number;
    zdrStatus: ZdrInfo["status"];
    regionCode: string;
  }[];
}

export default function RegionExplorerIsland({ landPath, models }: Props) {
  const [query, setQuery] = useState("");
  const [selectedClouds, setSelectedClouds] = useState<Set<CloudFilter>>(
    () => new Set(CLOUD_FILTERS),
  );
  const [zdrFilter, setZdrFilter] = useState<"all" | "supported" | "enterprise_only">("all");
  const [selectedPinKey, setSelectedPinKey] = useState<string | null>(null);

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

  const { pins, globalModels } = useMemo(() => {
    const q = query.trim().toLowerCase();
    const map = new Map<string, RegionPinGroup>();
    const globals: { id: string; name: string; provider: AnyProvider; blended: number; zdrStatus: ZdrInfo["status"] }[] = [];
    const allCloudsActive = selectedClouds.size === CLOUD_FILTERS.length;

    for (const m of models) {
      if (q) {
        const hay = `${m.name} ${m.id} ${PROVIDER_LABELS[m.provider]}`.toLowerCase();
        if (!hay.includes(q)) continue;
      }

      const blended = blended3to1(m.inputPrice, m.outputPrice);
      let matchedGlobalZdr: ZdrInfo["status"] | null = null;

      for (const ch of m.channels) {
        const matchesZdr =
          zdrFilter === "all" ||
          (zdrFilter === "supported" && ch.zdrStatus === "supported") ||
          (zdrFilter === "enterprise_only" &&
            (ch.zdrStatus === "supported" || ch.zdrStatus === "enterprise_only"));
        if (!matchesZdr) continue;

        const cloud = toCloudFilter(ch.provider);
        const matchesGlobalCloud = cloud !== null ? selectedClouds.has(cloud) : allCloudsActive;
        if (ch.globalEndpoint && matchesGlobalCloud && matchedGlobalZdr === null) {
          matchedGlobalZdr = ch.zdrStatus;
        }

        if (cloud === null || !selectedClouds.has(cloud)) continue;

        for (const code of ch.regions) {
          const meta = lookupRegion(code);
          if (!meta) continue;
          const { x, y } = projectMapPoint(meta.lat, meta.lon, W, H);
          const coordKey = `${Math.round(x / 6)}_${Math.round(y / 6)}`;
          let group = map.get(coordKey);
          if (!group) {
            group = {
              key: coordKey,
              codes: [],
              labels: [],
              area: meta.area,
              x,
              y,
              isMultiRegion: Boolean(meta.isMultiRegion),
              providers: [],
              entries: [],
            };
            map.set(coordKey, group);
          }
          if (!group.codes.includes(meta.code)) group.codes.push(meta.code);
          if (!group.labels.includes(meta.label)) group.labels.push(meta.label);
          if (meta.isMultiRegion) group.isMultiRegion = true;
          if (!group.providers.includes(cloud)) group.providers.push(cloud);
          if (!group.entries.some(e => e.modelId === m.id && e.channelProvider === cloud && e.regionCode === meta.code)) {
            group.entries.push({
              modelId: m.id,
              modelName: m.name,
              baseProvider: m.provider,
              channelProvider: cloud,
              blended,
              zdrStatus: ch.zdrStatus,
              regionCode: meta.code,
            });
          }
        }
      }

      if (matchedGlobalZdr !== null) {
        globals.push({
          id: m.id,
          name: m.name,
          provider: m.provider,
          blended,
          zdrStatus: matchedGlobalZdr,
        });
      }
    }

    const sortedPins = Array.from(map.values()).sort((a, b) => b.entries.length - a.entries.length);
    return { pins: sortedPins, globalModels: globals };
  }, [models, query, selectedClouds, zdrFilter]);

  const activePin = useMemo(
    () => pins.find(p => p.key === selectedPinKey) ?? pins[0] ?? null,
    [pins, selectedPinKey],
  );

  const uniqueModelCountInActivePin = useMemo(() => {
    if (!activePin) return 0;
    return new Set(activePin.entries.map(e => e.modelId)).size;
  }, [activePin]);

  return (
    <div class="space-y-4">
      <div class="bg-surface flex flex-wrap items-center gap-2.5 rounded-md border p-3">
        <input
          type="search"
          value={query}
          onInput={e => setQuery((e.currentTarget as HTMLInputElement).value)}
          placeholder="모델 검색 (예: Claude, Gemini, GPT, Grok)..."
          aria-label="리전 지도 모델 검색"
          class="bg-background h-8 w-full rounded-md border px-2.5 text-xs sm:w-64"
        />

        <div class="flex flex-wrap items-center gap-1.5" role="group" aria-label="클라우드 프로바이더 필터">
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

        <div role="group" aria-label="ZDR 필터" class="bg-muted ml-auto inline-flex rounded-md border p-0.5 text-[11px]">
          {(
            [
              ["all", "All ZDR"],
              ["enterprise_only", "ZDR 가능"],
              ["supported", "기본 ZDR"],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              aria-pressed={zdrFilter === val}
              onClick={() => setZdrFilter(val)}
              class={`rounded-xs px-2 py-0.5 font-medium ${
                zdrFilter === val ? "bg-surface text-foreground" : "text-muted-foreground"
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
              전체 모델 리전 분포 ({pins.length}개 포인트)
            </h2>
            <span class="text-muted-foreground font-mono text-[11px]">
              핀 클릭 시 우측에 지원 모델 목록 표시
            </span>
          </div>

          <div class="bg-muted/35 relative overflow-hidden rounded-md border p-2">
            <svg
              viewBox={`0 0 ${W} ${H}`}
              class="h-auto w-full select-none"
              role="group"
              aria-label="전체 LLM 모델 지원 리전 세계 지도"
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
                fill="var(--muted)"
                stroke="var(--border)"
                stroke-width="0.7"
                stroke-linejoin="round"
              />

              {pins.map(pin => {
                const isSelected = activePin?.key === pin.key;
                const modelCount = new Set(pin.entries.map(e => e.modelId)).size;
                const r = Math.min(8.5, 4.5 + Math.sqrt(modelCount) * 0.75);
                const dotColor =
                  pin.providers.length === 1
                    ? `var(--dot-${pin.providers[0]})`
                    : "var(--ranger-green-brand)";
                const label = `${pin.codes.join(" / ")} (${pin.labels.join(" · ")}) — ${modelCount}개 모델`;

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
                      onClick={() => setSelectedPinKey(pin.key)}
                      onFocus={() => setSelectedPinKey(pin.key)}
                      onKeyDown={e => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedPinKey(pin.key);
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

          {pins.length > 0 ? (
            <div class="flex flex-wrap gap-1.5">
              {pins.map(pin => {
                const isSelected = activePin?.key === pin.key;
                const modelCount = new Set(pin.entries.map(e => e.modelId)).size;
                return (
                  <button
                    key={pin.key}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedPinKey(pin.key)}
                    class={`inline-flex items-center gap-1.5 rounded-xs border px-2 py-0.5 font-mono text-[11px] transition-colors ${
                      isSelected
                        ? "border-[var(--badge-border)] bg-[var(--tan-499-surface)] text-[var(--badge-text)] font-semibold"
                        : "bg-background text-foreground hover:bg-muted"
                    }`}
                  >
                    <span>{pin.codes.join(" / ")}</span>
                    <span class="text-muted-foreground font-sans text-[10px]">{pin.labels.join(" · ")}</span>
                    <span class="text-muted-foreground text-[10px]">({modelCount})</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <p class="text-muted-foreground py-4 text-center text-xs">
              선택한 조건에 해당하는 리전 포인트가 없습니다.
            </p>
          )}
        </section>

        <aside class="bg-surface flex flex-col rounded-md border p-4">
          {activePin ? (
            <>
              <div class="border-b pb-2.5" aria-live="polite">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <h2 class="font-mono text-sm font-semibold">
                    {activePin.codes.join(" / ")}
                  </h2>
                  <span class="tan-badge">{uniqueModelCountInActivePin}개 모델</span>
                </div>
                <p class="text-muted-foreground mt-0.5 text-xs">
                  {activePin.labels.join(" · ")} · {activePin.area}
                </p>
              </div>

              <ul class="mt-3 max-h-[380px] space-y-2 overflow-y-auto pr-1">
                {activePin.entries.map(entry => (
                  <li
                    key={`${entry.modelId}-${entry.channelProvider}-${entry.regionCode}`}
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
              표시할 리전 데이터가 없습니다.
            </p>
          )}
        </aside>
      </div>

      <section class="bg-surface rounded-md border p-4">
        <div class="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <h2 class="text-muted-foreground text-xs font-semibold uppercase">
            Global Endpoint 지원 모델 ({globalModels.length}개)
          </h2>
          <span class="text-muted-foreground text-[11px]">
            별도 리전 지정 없이 글로벌 엔드포인트 호출 가능
          </span>
        </div>
        {globalModels.length > 0 ? (
          <div class="flex flex-wrap gap-1.5">
            {globalModels.map(m => (
              <a
                key={m.id}
                href={`/models/${m.id}/`}
                class="bg-background hover:border-[var(--badge-border)] hover:text-accent inline-flex items-center gap-1.5 rounded-xs border px-2 py-1 text-xs transition-colors"
              >
                <span class="dot" style={{ backgroundColor: `var(--dot-${m.provider})` }} />
                <span class="font-medium">{m.name}</span>
                <span class="text-muted-foreground font-mono text-[10px]">{fmtPrice(m.blended)}</span>
              </a>
            ))}
          </div>
        ) : (
          <p class="text-muted-foreground py-3 text-center text-xs">
            선택한 조건에 해당하는 Global Endpoint 모델이 없습니다.
          </p>
        )}
      </section>
    </div>
  );
}
