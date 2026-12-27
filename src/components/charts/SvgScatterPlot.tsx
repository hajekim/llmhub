import { useState } from "preact/hooks";
import type { SlimDirectModel } from "../../lib/data.ts";
import { fmtPrice, PROVIDER_LABELS, type DirectProvider } from "../../lib/calc.ts";

interface Props {
  models: SlimDirectModel[];
  showLong: boolean;
  scale: "log" | "linear";
  onSelectModel: (id: string) => void;
}

interface PointGroup {
  key: string;
  provider: DirectProvider;
  x: number;
  y: number;
  names: string[];
  ids: string[];
}

const DOT_VARS: Record<DirectProvider, string> = {
  anthropic: "var(--dot-anthropic)",
  openai: "var(--dot-openai)",
  google: "var(--dot-google)",
  xai: "var(--dot-xai)",
};

export default function SvgScatterPlot({
  models,
  showLong,
  scale,
  onSelectModel,
}: Props) {
  const [hovered, setHovered] = useState<PointGroup | null>(null);

  const groups = new Map<string, PointGroup>();
  for (const m of models) {
    const inp = showLong && m.long_context ? m.long_context.input_price_per_mtok : m.input_price_per_mtok;
    const out = showLong && m.long_context ? m.long_context.output_price_per_mtok : m.output_price_per_mtok;
    if (inp <= 0 || out <= 0) continue;
    const key = `${m.provider}|${inp}|${out}`;
    const existing = groups.get(key);
    if (existing) {
      existing.names.push(m.name);
      existing.ids.push(m.id);
    } else {
      groups.set(key, { key, provider: m.provider, x: inp, y: out, names: [m.name], ids: [m.id] });
    }
  }

  const points = Array.from(groups.values());
  if (!points.length) {
    return (
      <div class="text-muted-foreground flex h-56 items-center justify-center text-xs">
        표시할 산점도 데이터가 없습니다.
      </div>
    );
  }

  const W = 720;
  const H = 280;
  const PAD_L = 56;
  const PAD_R = 24;
  const PAD_T = 18;
  const PAD_B = 38;
  const plotW = W - PAD_L - PAD_R;
  const plotH = H - PAD_T - PAD_B;

  const xs = points.map(p => p.x);
  const ys = points.map(p => p.y);
  const minX = scale === "log" ? Math.min(...xs) * 0.7 : 0;
  const maxX = Math.max(...xs) * 1.2;
  const minY = scale === "log" ? Math.min(...ys) * 0.7 : 0;
  const maxY = Math.max(...ys) * 1.2;

  const mapX = (v: number): number => {
    if (scale === "log") {
      return PAD_L + ((Math.log10(v) - Math.log10(minX)) / (Math.log10(maxX) - Math.log10(minX))) * plotW;
    }
    return PAD_L + ((v - minX) / (maxX - minX || 1)) * plotW;
  };

  const mapY = (v: number): number => {
    if (scale === "log") {
      return PAD_T + plotH - ((Math.log10(v) - Math.log10(minY)) / (Math.log10(maxY) - Math.log10(minY))) * plotH;
    }
    return PAD_T + plotH - ((v - minY) / (maxY - minY || 1)) * plotH;
  };

  const xTicks = scale === "log"
    ? [0.1, 0.5, 1, 5, 10, 50, 100].filter(t => t >= minX && t <= maxX)
    : [0, maxX * 0.25, maxX * 0.5, maxX * 0.75, maxX];
  const yTicks = scale === "log"
    ? [0.5, 1, 5, 10, 50, 100, 300].filter(t => t >= minY && t <= maxY)
    : [0, maxY * 0.25, maxY * 0.5, maxY * 0.75, maxY];

  const refStart = Math.max(minX, minY / 4, 0.05);
  const refEnd = Math.min(maxX, maxY / 4);

  return (
    <div class="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        class="h-auto w-full select-none"
        role="group"
        aria-label="입력 대비 출력 단가 포지셔닝 산점도"
      >
        {yTicks.map(t => {
          const cy = mapY(t);
          return (
            <g key={`y-${t}`}>
              <line x1={PAD_L} y1={cy} x2={W - PAD_R} y2={cy} stroke="var(--border)" stroke-width="1" />
              <text x={PAD_L - 8} y={cy + 3} text-anchor="end" fill="var(--muted-foreground)" font-size="10" font-family="var(--font-mono)">
                {fmtPrice(t)}
              </text>
            </g>
          );
        })}

        {xTicks.map(t => {
          const cx = mapX(t);
          return (
            <g key={`x-${t}`}>
              <line x1={cx} y1={PAD_T} x2={cx} y2={H - PAD_B} stroke="var(--border)" stroke-width="1" stroke-dasharray="2 3" />
              <text x={cx} y={H - PAD_B + 16} text-anchor="middle" fill="var(--muted-foreground)" font-size="10" font-family="var(--font-mono)">
                {fmtPrice(t)}
              </text>
            </g>
          );
        })}

        {refEnd > refStart && (
          <line
            x1={mapX(refStart)}
            y1={mapY(refStart * 4)}
            x2={mapX(refEnd)}
            y2={mapY(refEnd * 4)}
            stroke="var(--coyote-498-brand)"
            stroke-width="1.25"
            stroke-dasharray="5 4"
            opacity="0.7"
          />
        )}

        <text x={PAD_L + plotW / 2} y={H - 4} text-anchor="middle" fill="var(--muted-foreground)" font-size="10">
          Input ($/MTok)
        </text>
        <text
          x={14}
          y={PAD_T + plotH / 2}
          text-anchor="middle"
          fill="var(--muted-foreground)"
          font-size="10"
          transform={`rotate(-90 14 ${PAD_T + plotH / 2})`}
        >
          Output ($/MTok)
        </text>

        {points.map(pt => {
          const cx = mapX(pt.x);
          const cy = mapY(pt.y);
          const isHov = hovered?.key === pt.key;
          const label = `${pt.names.join(", ")} — In ${fmtPrice(pt.x)} / Out ${fmtPrice(pt.y)}`;
          return (
            <circle
              key={pt.key}
              cx={cx}
              cy={cy}
              r={isHov ? 7 : 5}
              fill={DOT_VARS[pt.provider]}
              stroke="var(--background)"
              stroke-width="1.5"
              role="button"
              tabIndex={0}
              aria-label={label}
              class="cursor-pointer transition-all"
              onMouseEnter={() => setHovered(pt)}
              onMouseLeave={() => setHovered(null)}
              onFocus={() => setHovered(pt)}
              onBlur={() => setHovered(null)}
              onClick={() => onSelectModel(pt.ids[0])}
              onKeyDown={e => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelectModel(pt.ids[0]);
                }
              }}
            >
              <title>{label}</title>
            </circle>
          );
        })}
      </svg>

      <div class="text-muted-foreground mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div class="flex flex-wrap items-center gap-3">
          {(["anthropic", "openai", "google", "xai"] as const).map(p => (
            <span key={p} class="inline-flex items-center gap-1.5">
              <span class="dot" style={{ backgroundColor: DOT_VARS[p] }} />
              {PROVIDER_LABELS[p]}
            </span>
          ))}
          <span class="inline-flex items-center gap-1.5">
            <span class="inline-block w-4 border-t border-dashed border-[var(--coyote-498-brand)]" />
            Output = 4x Input
          </span>
        </div>
        <div class="font-mono text-foreground h-5 max-w-full truncate">
          {hovered
            ? `${hovered.names.join(", ")} · In ${fmtPrice(hovered.x)} / Out ${fmtPrice(hovered.y)} (${(hovered.y / hovered.x).toFixed(1)}x)`
            : "점을 클릭하거나 키보드로 선택하면 하단 모델 행으로 이동합니다."}
        </div>
      </div>
    </div>
  );
}
