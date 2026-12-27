import { fmtCost } from "../../lib/calc.ts";

export interface BarItem {
  id: string;
  name: string;
  inputCost: number;
  outputCost: number;
  totalCost: number;
}

interface Props {
  items: BarItem[];
  scale: "linear" | "log";
}

export default function SvgBarChart({ items, scale }: Props) {
  if (!items.length) {
    return (
      <div class="text-muted-foreground flex h-40 items-center justify-center text-xs">
        No models to display.
      </div>
    );
  }

  const positive = items.map(i => i.totalCost).filter(v => v > 0);
  const useLog = scale === "log" && positive.length > 0;
  const maxVal = Math.max(...items.map(i => i.totalCost), 1e-6);
  const minPos = positive.length ? Math.min(...positive) : 1e-6;
  const logMin = Math.log10(minPos * 0.4);
  const logMax = Math.log10(maxVal * 1.15);
  const logSpan = Math.max(logMax - logMin, 0.5);

  const ratio = (val: number): number => {
    if (val <= 0) return 0;
    if (useLog) {
      return Math.max(4, Math.min(100, ((Math.log10(val) - logMin) / logSpan) * 100));
    }
    return Math.max(0, Math.min(100, (val / maxVal) * 100));
  };

  return (
    <div class="space-y-2.5" role="region" aria-label="Model cost comparison bar chart">
      <div class="text-muted-foreground flex items-center justify-end gap-4 text-[11px]">
        {useLog ? (
          <span class="inline-flex items-center gap-1.5">
            <span class="inline-block h-2.5 w-2.5 rounded-xs bg-[var(--ranger-green-brand)]" />
            Total Cost (Log)
          </span>
        ) : (
          <>
            <span class="inline-flex items-center gap-1.5">
              <span class="inline-block h-2.5 w-2.5 rounded-xs bg-[var(--ranger-green-brand)]" />
              Input
            </span>
            <span class="inline-flex items-center gap-1.5">
              <span class="inline-block h-2.5 w-2.5 rounded-xs bg-[var(--coyote-498-brand)]" />
              Output
            </span>
          </>
        )}
      </div>

      <div class="space-y-2">
        {items.map(item => {
          const totalPct = ratio(item.totalCost);
          const inShare = item.totalCost > 0 ? (item.inputCost / item.totalCost) * totalPct : 0;
          const outShare = Math.max(0, totalPct - inShare);
          return (
            <div key={item.id} class="grid grid-cols-1 items-center gap-1.5 text-xs sm:grid-cols-[minmax(120px,180px)_1fr_76px] sm:gap-3">
              <div class="flex items-center justify-between gap-2 sm:block">
                <span class="truncate font-medium" title={item.name}>
                  {item.name}
                </span>
                <span class="num text-foreground font-medium sm:hidden">{fmtCost(item.totalCost)}</span>
              </div>
              <div class="bg-muted h-4 w-full overflow-hidden rounded-xs border border-border">
                {useLog ? (
                  <div
                    class="h-full bg-[var(--ranger-green-brand)] transition-all duration-150"
                    style={{ width: `${totalPct}%` }}
                    title={`${item.name}: ${fmtCost(item.totalCost)}`}
                  />
                ) : (
                  <div class="flex h-full w-full">
                    <div
                      class="h-full bg-[var(--ranger-green-brand)] transition-all duration-150"
                      style={{ width: `${inShare}%` }}
                      title={`Input: ${fmtCost(item.inputCost)}`}
                    />
                    <div
                      class="h-full bg-[var(--coyote-498-brand)] transition-all duration-150"
                      style={{ width: `${outShare}%` }}
                      title={`Output: ${fmtCost(item.outputCost)}`}
                    />
                  </div>
                )}
              </div>
              <span class="num text-foreground hidden font-medium sm:inline">{fmtCost(item.totalCost)}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
