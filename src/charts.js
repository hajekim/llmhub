import { DEFAULT_DIRECT_PROVIDERS, PROVIDER_CHART_COLORS, PROVIDER_LABELS } from './constants.js';
import { fmtCost } from './calc.js';

let barChart = null;
let lastBarMode = null;
let scatterChart = null;

function hasChartJs() {
  return typeof Chart !== 'undefined';
}

function showFallback(canvasId, message) {
  const canvas = document.getElementById(canvasId);
  if (!canvas || !canvas.parentElement) return;
  canvas.style.display = 'none';
  let msgEl = canvas.parentElement.querySelector('.chart-fallback');
  if (!msgEl) {
    msgEl = document.createElement('div');
    msgEl.className = 'chart-fallback';
    msgEl.style.cssText = 'display:flex;align-items:center;justify-content:center;height:100%;color:var(--text-secondary);font-size:12px';
    canvas.parentElement.appendChild(msgEl);
  }
  msgEl.textContent = message;
}

export function getChartPalette(isDark) {
  return isDark
    ? {
        text: '#cbd5e1',
        grid: 'rgba(148, 163, 184, 0.16)',
        inputBar: 'rgba(96, 165, 250, 0.85)',
        outputBar: 'rgba(52, 211, 153, 0.80)',
        refLine: 'rgba(148, 163, 184, 0.42)',
      }
    : {
        text: '#475569',
        grid: '#e2e8f0',
        inputBar: 'rgba(37, 99, 235, 0.82)',
        outputBar: 'rgba(16, 185, 129, 0.72)',
        refLine: 'rgba(100, 116, 139, 0.35)',
      };
}

export function renderBarChart(byTotal, state, isDark) {
  if (!hasChartJs()) {
    showFallback('price-chart', '차트 라이브러리(Chart.js)를 불러오지 못해 테이블만 표시합니다.');
    return;
  }
  const canvas = document.getElementById('price-chart');
  if (!canvas) return;
  const pal = getChartPalette(isDark);
  const pinned = byTotal.filter(s => state.pinnedIds.has(s.m.id));
  const chartItems = pinned.length > 0 ? pinned : byTotal.slice(0, 5);

  const isLog = state.barScale === 'log';
  const titleEl = document.getElementById('bar-chart-title');
  if (titleEl) {
    const scope = pinned.length > 0 ? `Pinned ${pinned.length}개 모델` : 'Top 5 최저가 모델';
    titleEl.textContent = isLog
      ? `${scope} — 총 비용 비교 (Log)`
      : `${scope} — Input / Output 누적 비용`;
  }

  const rawTotals = chartItems.map(({ cost }) => cost.totalCost);
  const positiveMin = rawTotals.filter(v => v > 0);
  const effectiveLog = isLog && positiveMin.length > 0;
  const minVal = positiveMin.length ? Math.min(...positiveMin) : 1;
  const logMin = Math.pow(10, Math.floor(Math.log10(minVal * 0.5)));

  const labels = chartItems.map(({ m }) => m.name);
  const datasets = effectiveLog
    ? [{
        label: 'Total Cost (Log)',
        data: rawTotals.map(v => (v > 0 ? v : null)),
        rawValues: rawTotals,
        backgroundColor: chartItems.map(({ m }) => PROVIDER_CHART_COLORS[m.provider]?.bg ?? pal.inputBar),
        borderRadius: 4,
      }]
    : [
        { label: 'Input Cost', data: chartItems.map(({ cost }) => cost.inputCost), backgroundColor: pal.inputBar, borderRadius: 3 },
        { label: 'Output Cost', data: chartItems.map(({ cost }) => cost.outputCost), backgroundColor: pal.outputBar, borderRadius: 3 },
      ];

  const desiredMode = effectiveLog ? 'log' : 'linear';
  if (barChart && lastBarMode === desiredMode) {
    barChart.data.labels = labels;
    barChart.data.datasets = datasets;
    barChart.options.scales.x.min = effectiveLog ? logMin : 0;
    barChart.options.scales.x.ticks.color = pal.text;
    barChart.options.scales.y.ticks.color = pal.text;
    barChart.options.scales.x.grid.color = pal.grid;
    barChart.options.plugins.legend.labels.color = pal.text;
    barChart.update('none');
    return;
  }

  if (barChart) {
    barChart.destroy();
    barChart = null;
  }

  lastBarMode = desiredMode;
  barChart = new Chart(canvas.getContext('2d'), {
    type: 'bar',
    data: { labels, datasets },
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      plugins: {
        legend: {
          display: true,
          position: 'top',
          align: 'end',
          labels: { color: pal.text, font: { size: 11 }, boxWidth: 10 },
        },
        tooltip: {
          callbacks: {
            label: c => {
              const actual = c.dataset.rawValues ? c.dataset.rawValues[c.dataIndex] : c.parsed.x;
              return `${c.dataset.label}: ${fmtCost(actual)}`;
            },
          },
        },
      },
      scales: {
        x: {
          stacked: !effectiveLog,
          type: effectiveLog ? 'logarithmic' : 'linear',
          min: effectiveLog ? logMin : 0,
          grid: { color: pal.grid },
          ticks: {
            color: pal.text,
            font: { size: 10 },
            maxTicksLimit: 6,
            autoSkipPadding: 14,
            callback: v => fmtCost(v),
          },
          beginAtZero: !effectiveLog,
        },
        y: {
          stacked: !effectiveLog,
          grid: { display: false },
          ticks: { color: pal.text, font: { size: 11 } },
        },
      },
    },
  });
}

export function renderScatterChart(filteredModels, state, isDark, onPointClick) {
  if (!hasChartJs()) {
    showFallback('price-scatter-chart', '차트 라이브러리(Chart.js)를 불러오지 못해 테이블만 표시합니다.');
    return;
  }
  const canvas = document.getElementById('price-scatter-chart');
  if (!canvas) return;
  if (scatterChart) { scatterChart.destroy(); scatterChart = null; }

  const pal = getChartPalette(isDark);
  const pointStyles = { anthropic: 'circle', openai: 'rect', google: 'triangle', xai: 'rectRot' };

  let minX = Infinity;
  let maxX = 0;

  const datasets = DEFAULT_DIRECT_PROVIDERS
    .filter(p => state.priceProviders.has(p))
    .map(provider => {
      const grouped = new Map();
      filteredModels
        .filter(m => m.provider === provider)
        .forEach(m => {
          const inp = state.priceShowLong && m.long_context ? m.long_context.input_price_per_mtok : m.input_price_per_mtok;
          const out = state.priceShowLong && m.long_context ? m.long_context.output_price_per_mtok : m.output_price_per_mtok;
          if (!inp || !out) return;
          minX = Math.min(minX, inp);
          maxX = Math.max(maxX, inp);
          const key = `${inp}|${out}`;
          if (!grouped.has(key)) grouped.set(key, { x: inp, y: out, names: [], ids: [] });
          grouped.get(key).names.push(m.name);
          grouped.get(key).ids.push(m.id);
        });
      const points = Array.from(grouped.values());
      if (!points.length) return null;
      const col = PROVIDER_CHART_COLORS[provider];
      return {
        label: PROVIDER_LABELS[provider],
        data: points,
        backgroundColor: col.bg,
        borderColor: col.border,
        borderWidth: 1.5,
        pointStyle: pointStyles[provider] || 'circle',
        pointRadius: 6,
        pointHoverRadius: 9,
      };
    }).filter(Boolean);

  if (minX < Infinity && maxX > 0) {
    datasets.push({
      type: 'line',
      label: 'Output = 4× Input',
      data: [{ x: minX, y: minX * 4 }, { x: maxX, y: maxX * 4 }],
      borderColor: pal.refLine,
      borderWidth: 1.5,
      borderDash: [5, 5],
      pointRadius: 0,
      pointHoverRadius: 0,
      fill: false,
      order: 10,
    });
  }

  scatterChart = new Chart(canvas.getContext('2d'), {
    type: 'scatter',
    data: { datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      onClick: (_, elements) => {
        if (!elements.length) return;
        const { datasetIndex, index } = elements[0];
        const point = scatterChart.data.datasets[datasetIndex]?.data?.[index];
        if (point?.ids?.length) onPointClick(point.ids[0]);
      },
      plugins: {
        legend: {
          display: true,
          labels: { color: pal.text, font: { size: 11 }, usePointStyle: true, boxWidth: 10 },
        },
        tooltip: {
          filter: item => item.dataset.type !== 'line',
          callbacks: {
            label: ctx => {
              const d = ctx.raw;
              const ratio = d.x > 0 ? ` (${(d.y / d.x).toFixed(1)}x)` : '';
              const price = `  In $${d.x.toFixed(3)} / Out $${d.y.toFixed(3)}${ratio}`;
              if (d.names.length === 1) return `${d.names[0]}${price}`;
              return [`${d.names.length}개 모델${price}`, ...d.names.map(n => `  • ${n}`)];
            },
          },
        },
      },
      scales: {
        x: {
          type: state.scatterScale,
          title: { display: true, text: 'Input ($/MTok)', color: pal.text, font: { size: 11 } },
          grid: { color: pal.grid },
          ticks: { color: pal.text, font: { size: 10 }, maxTicksLimit: 7, autoSkipPadding: 14, callback: v => `$${v}` },
        },
        y: {
          type: state.scatterScale,
          title: { display: true, text: 'Output ($/MTok)', color: pal.text, font: { size: 11 } },
          grid: { color: pal.grid },
          ticks: { color: pal.text, font: { size: 10 }, maxTicksLimit: 7, autoSkipPadding: 10, callback: v => `$${v}` },
        },
      },
    },
  });
}

export function hasActiveBarChart() {
  return barChart !== null;
}
