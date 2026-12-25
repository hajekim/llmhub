const STORAGE_THEME_KEY = 'llmhub-color-scheme';
const MAX_PINNED = 4;

const DEFAULT_DIRECT_PROVIDERS = ['anthropic', 'openai', 'google', 'xai'];
const CSP_PROVIDERS = ['aws', 'gcp', 'azure'];
const OPEN_FAMILY_ORDER = ['meta', 'mistral', 'deepseek', 'qwen', 'gemma', 'grok'];

const PROVIDER_LABELS = {
  anthropic: 'Anthropic',
  openai: 'OpenAI',
  google: 'Google',
  xai: 'xAI',
  aws: 'AWS',
  gcp: 'GCP',
  azure: 'Azure',
};

const OPEN_FAMILY_LABELS = {
  meta: 'Meta',
  mistral: 'Mistral',
  deepseek: 'DeepSeek',
  qwen: 'Qwen',
  gemma: 'Gemma',
  grok: 'Grok',
};

const PROVIDER_CHART_COLORS = {
  anthropic: { bg: 'rgba(217,119,87,0.85)', border: '#d97757' },
  openai:    { bg: 'rgba(16,163,127,0.85)', border: '#10a37f' },
  google:    { bg: 'rgba(66,133,244,0.85)', border: '#4285f4' },
  xai:       { bg: 'rgba(148,163,184,0.85)', border: '#94a3b8' },
  aws:       { bg: 'rgba(255,153,0,0.85)',  border: '#ff9900' },
  gcp:       { bg: 'rgba(66,133,244,0.85)', border: '#4285f4' },
  azure:     { bg: 'rgba(0,120,212,0.85)',  border: '#0078d4' },
};

const state = {
  activeTab: 'calculator',
  models: [],
  openModels: [],
  openModelsNormalized: [],

  // Calculator state
  inputMode: 'req', // 'req' | 'raw'
  inputTokens: 12_000,
  outputTokens: 1_000,
  requestCount: 10_000,
  contextMode: 'auto', // 'short' | 'auto' | 'long'
  barScale: 'linear', // 'linear' | 'log'
  pinnedIds: new Set(),
  activeProviders: new Set(DEFAULT_DIRECT_PROVIDERS),
  activeFamilies: new Set(),
  calcQuery: '',

  // API Pricing tab state
  priceProviders: new Set(DEFAULT_DIRECT_PROVIDERS),
  priceQuery: '',
  priceShowLong: false,
  priceImminentOnly: false,
  scatterScale: 'logarithmic', // 'logarithmic' | 'linear'

  // Open Models tab state
  openFamilies: new Set(OPEN_FAMILY_ORDER),
  openQuery: '',
  openBestBy: 'blended', // 'blended' | 'input' | 'output'
  openMultiCspOnly: false,
};

let chartInstance = null;
let scatterInstance = null;
let toastTimer = null;

// ── Utilities ──

function sanitize(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtCost(n) {
  if (n >= 100_000_000) return '💸 비쌈!';
  if (n === 0) return '$0.000';
  if (n < 0.001) return '$' + n.toExponential(2);
  if (n >= 100) return '$' + n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return '$' + n.toFixed(3);
}

function fmtPrice(v) {
  if (v == null) return '—';
  return '$' + (v < 0.1 ? v.toFixed(3) : v.toFixed(2));
}

function fmtNum(n) {
  return n.toLocaleString();
}

function fmtCompactTokens(n) {
  if (n >= 1_000_000_000) return (n / 1_000_000_000).toFixed(1) + 'B';
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M';
  if (n >= 1_000) return (n / 1_000).toFixed(n % 1000 === 0 ? 0 : 1) + 'K';
  return String(n);
}

function blended3to1(inp, out) {
  return (3 * inp + out) / 4;
}

function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2000);
}

function modelVersionKey(name) {
  const nums = name.match(/\d+(?:\.\d+)*/g);
  if (!nums) return [0];
  return nums[0].split('.').map(Number);
}

function compareModelVersions(a, b) {
  const va = modelVersionKey(a.name);
  const vb = modelVersionKey(b.name);
  for (let i = 0; i < Math.max(va.length, vb.length); i++) {
    const diff = (vb[i] || 0) - (va[i] || 0);
    if (diff !== 0) return diff;
  }
  return a.name.localeCompare(b.name);
}

function daysUntil(dateStr) {
  if (!dateStr) return null;
  const now = new Date();
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return null;
  const targetUtc = Date.UTC(y, m - 1, d);
  return Math.round((targetUtc - todayUtc) / 86_400_000);
}

function isModelRetired(model) {
  if (model.deprecated) return true;
  const days = daysUntil(model.shutdown_date);
  return days !== null && days < 0;
}

// ── Color Scheme (Modern Web Guidance) ──

function getSystemScheme() {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function getRenderedScheme() {
  const meta = document.querySelector('meta[name="color-scheme"]');
  const content = meta ? meta.content.trim() : 'light dark';
  if (content === 'light' || content === 'dark') return content;
  return getSystemScheme();
}

function getChartPalette() {
  const isDark = getRenderedScheme() === 'dark';
  return isDark
    ? {
        text: '#94a3b8',
        grid: 'rgba(148, 163, 184, 0.16)',
        inputBar: 'rgba(96, 165, 250, 0.85)',
        outputBar: 'rgba(52, 211, 153, 0.80)',
        refLine: 'rgba(148, 163, 184, 0.38)',
      }
    : {
        text: '#475569',
        grid: '#e2e8f0',
        inputBar: 'rgba(37, 99, 235, 0.82)',
        outputBar: 'rgba(16, 185, 129, 0.72)',
        refLine: 'rgba(100, 116, 139, 0.35)',
      };
}

function syncThemeButton() {
  const rendered = getRenderedScheme();
  const btn = document.getElementById('theme-btn');
  if (btn) btn.textContent = rendered === 'dark' ? '☀️ Light' : '🌙 Dark';
}

function applyScheme(stored) {
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.content = stored === 'light' || stored === 'dark' ? stored : 'light dark';
  }
  syncThemeButton();
  refreshChartColors();
}

function toggleTheme() {
  const target = getRenderedScheme() === 'dark' ? 'light' : 'dark';
  const system = getSystemScheme();
  try {
    if (target === system) {
      localStorage.removeItem(STORAGE_THEME_KEY);
      applyScheme(null);
    } else {
      localStorage.setItem(STORAGE_THEME_KEY, target);
      applyScheme(target);
    }
  } catch (_) {
    applyScheme(target);
  }
}

// ── URL State Sync ──

function readUrlState() {
  const p = new URLSearchParams(window.location.search);
  const view = p.get('view');
  if (view === 'calculator' || view === 'prices' || view === 'open-models') {
    state.activeTab = view;
  }
  const mode = p.get('mode');
  if (mode === 'req' || mode === 'raw') state.inputMode = mode;

  const inp = parseInt(p.get('in') || '', 10);
  const out = parseInt(p.get('out') || '', 10);
  const req = parseInt(p.get('req') || '', 10);
  if (!Number.isNaN(inp) && inp >= 0) state.inputTokens = inp;
  if (!Number.isNaN(out) && out >= 0) state.outputTokens = out;
  if (!Number.isNaN(req) && req >= 1) state.requestCount = req;

  const ctx = p.get('ctx');
  if (ctx === 'short' || ctx === 'auto' || ctx === 'long') state.contextMode = ctx;

  if (p.has('q')) state.calcQuery = p.get('q') || '';
  if (p.has('pin')) {
    p.get('pin').split(',').filter(Boolean).slice(0, MAX_PINNED).forEach(id => state.pinnedIds.add(id));
  }
}

function writeUrlState() {
  const p = new URLSearchParams();
  if (state.activeTab !== 'calculator') p.set('view', state.activeTab);
  if (state.activeTab === 'calculator') {
    if (state.inputMode !== 'req') p.set('mode', state.inputMode);
    if (state.inputTokens !== 12_000) p.set('in', String(state.inputTokens));
    if (state.outputTokens !== 1_000) p.set('out', String(state.outputTokens));
    if (state.inputMode === 'req' && state.requestCount !== 10_000) p.set('req', String(state.requestCount));
    if (state.contextMode !== 'auto') p.set('ctx', state.contextMode);
    if (state.calcQuery) p.set('q', state.calcQuery);
    if (state.pinnedIds.size > 0) p.set('pin', Array.from(state.pinnedIds).join(','));
  }
  const qs = p.toString();
  const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
  window.history.replaceState(null, '', nextUrl);
}

// ── Calculator Logic ──

function getTotalTokens() {
  const mult = state.inputMode === 'req' ? state.requestCount : 1;
  return {
    totalIn: state.inputTokens * mult,
    totalOut: state.outputTokens * mult,
  };
}

function calcCost(model) {
  let inputPrice = model.input_price_per_mtok;
  let outputPrice = model.output_price_per_mtok;
  const lc = model.long_context;
  const hasLong = lc != null && lc.input_price_per_mtok != null && lc.output_price_per_mtok != null;

  let isLongContext = false;
  if (hasLong) {
    if (state.contextMode === 'long') {
      isLongContext = true;
    } else if (state.contextMode === 'auto' && state.inputTokens > (lc.threshold_tokens || 200_000)) {
      isLongContext = true;
    }
  }

  if (isLongContext) {
    inputPrice = lc.input_price_per_mtok;
    outputPrice = lc.output_price_per_mtok;
  }
  if (inputPrice == null || outputPrice == null) return null;

  const { totalIn, totalOut } = getTotalTokens();
  const inputCost = totalIn * (inputPrice / 1_000_000);
  const outputCost = totalOut * (outputPrice / 1_000_000);
  return {
    inputCost,
    outputCost,
    totalCost: inputCost + outputCost,
    isLongContext,
    thresholdK: lc ? Math.round((lc.threshold_tokens || 200_000) / 1000) : null,
  };
}

function visibleCalcModels() {
  const q = state.calcQuery.trim().toLowerCase();
  return [...state.models, ...state.openModelsNormalized].filter(m => {
    if (isModelRetired(m)) return false;
    if (!state.activeProviders.has(m.provider)) return false;
    if (m.family && state.activeFamilies.size > 0 && !state.activeFamilies.has(m.family)) return false;
    if (q) {
      const hay = `${m.name} ${m.provider} ${PROVIDER_LABELS[m.provider] || ''} ${m.family || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function renderKpis(sorted) {
  const cheapestEl = document.getElementById('kpi-cheapest');
  const cheapestModelEl = document.getElementById('kpi-cheapest-model');
  const medianEl = document.getElementById('kpi-median');
  const spreadEl = document.getElementById('kpi-spread');

  if (!sorted.length) {
    cheapestEl.textContent = '—';
    cheapestModelEl.textContent = '조건에 맞는 모델 없음';
    medianEl.textContent = '—';
    spreadEl.textContent = '—';
    return;
  }

  const best = sorted[0];
  const worst = sorted[sorted.length - 1];
  const mid = sorted[Math.floor(sorted.length / 2)];

  cheapestEl.textContent = fmtCost(best.cost.totalCost);
  cheapestModelEl.textContent = `${best.m.name} (${PROVIDER_LABELS[best.m.provider] || best.m.provider})`;
  medianEl.textContent = fmtCost(mid.cost.totalCost);
  spreadEl.textContent = best.cost.totalCost > 0
    ? `${(worst.cost.totalCost / best.cost.totalCost).toFixed(1)}x`
    : '—';
}

function buildCalcRowHtml(item, rankIdx, minTotal, isPinned, isLastPinned) {
  const { m, cost } = item;
  const isBest = rankIdx === 0;
  const dotKey = m.family || m.provider;
  const label = m.family
    ? `${OPEN_FAMILY_LABELS[m.family] || m.family} · ${PROVIDER_LABELS[m.provider] || m.provider}`
    : (PROVIDER_LABELS[m.provider] || m.provider);
  const longBadge = cost.isLongContext
    ? `<span class="badge badge-warn">Long &gt;${cost.thresholdK}K</span>`
    : '';
  const depBadge = m.deprecated
    ? '<span class="badge badge-danger">deprecated</span>'
    : '';

  let vsBestCell = '<span class="badge badge-best">Best</span>';
  if (!isBest) {
    vsBestCell = minTotal > 0
      ? `<span class="ratio-pill">${(cost.totalCost / minTotal).toFixed(1)}x</span>`
      : '<span class="ratio-pill">—</span>';
  }

  const chatCell = m.openrouter_id
    ? `<a class="chat-link" href="https://openrouter.ai/chat?models=${encodeURIComponent(m.openrouter_id)}" target="_blank" rel="noopener">Try ↗</a>`
    : '';

  const classes = [];
  if (m.deprecated) classes.push('is-deprecated');
  if (isPinned) classes.push('is-pinned');
  if (isLastPinned) classes.push('pin-divider');
  const rowCls = classes.length ? ` class="${classes.join(' ')}"` : '';

  return `<tr${rowCls}>
    <td><button class="pin-btn${isPinned ? ' pinned' : ''}" type="button" data-pin-id="${sanitize(m.id)}" title="${isPinned ? '고정 해제' : '상단 비교 고정 (최대 4개)'}" aria-pressed="${isPinned}">${isPinned ? '★' : '☆'}</button></td>
    <td><span class="rank-num${isBest ? ' is-top' : ''}">${rankIdx + 1}</span></td>
    <td>
      <div class="model-line">
        <span class="dot dot-${sanitize(dotKey)}"></span>
        <span class="model-title">${sanitize(m.name)}</span>
        <span class="provider-tag">${sanitize(label)}</span>
        ${longBadge}${depBadge}
      </div>
    </td>
    <td class="num cost-muted">${fmtCost(cost.inputCost)}</td>
    <td class="num cost-muted">${fmtCost(cost.outputCost)}</td>
    <td class="num cost-total${isBest ? ' is-best' : ''}">${fmtCost(cost.totalCost)}</td>
    <td class="num">${vsBestCell}</td>
    <td class="num">${chatCell}</td>
  </tr>`;
}

function renderCalcTable(sorted) {
  const summaryEl = document.getElementById('table-summary');
  const countEl = document.getElementById('calc-count');
  const pinnedStatusEl = document.getElementById('pinned-status');
  const totalPool = state.models.length + state.openModelsNormalized.length;
  const { totalIn, totalOut } = getTotalTokens();

  if (countEl) countEl.textContent = `${sorted.length} / ${totalPool}`;
  if (summaryEl) {
    const modeNote = state.inputMode === 'req'
      ? `${fmtCompactTokens(state.inputTokens)} in / ${fmtCompactTokens(state.outputTokens)} out × ${fmtCompactTokens(state.requestCount)}`
      : `Total ${fmtCompactTokens(totalIn)} in / ${fmtCompactTokens(totalOut)} out`;
    summaryEl.innerHTML = `<strong>${sorted.length}</strong>개 모델 · ${modeNote}`;
  }

  const tbody = document.getElementById('model-tbody');
  if (!sorted.length) {
    if (pinnedStatusEl) pinnedStatusEl.textContent = '';
    tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;padding:24px;color:var(--text-secondary)">조건에 맞는 모델이 없습니다.</td></tr>';
    return;
  }

  const minTotal = sorted[0].cost.totalCost;
  const rankMap = new Map(sorted.map((item, idx) => [item.m.id, idx]));

  const pinnedItems = sorted.filter(item => state.pinnedIds.has(item.m.id));
  const regularItems = sorted.filter(item => !state.pinnedIds.has(item.m.id));

  if (pinnedStatusEl) {
    pinnedStatusEl.textContent = pinnedItems.length > 0 ? `★ Pinned ${pinnedItems.length}/${MAX_PINNED}` : '';
  }

  const pinnedRows = pinnedItems.map((item, idx) =>
    buildCalcRowHtml(item, rankMap.get(item.m.id), minTotal, true, idx === pinnedItems.length - 1 && regularItems.length > 0)
  );
  const regularRows = regularItems.map(item =>
    buildCalcRowHtml(item, rankMap.get(item.m.id), minTotal, false, false)
  );

  tbody.innerHTML = [...pinnedRows, ...regularRows].join('');
}

function initBarChart() {
  const ctx = document.getElementById('price-chart').getContext('2d');
  const pal = getChartPalette();

  chartInstance = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: [],
      datasets: [
        { label: 'Input Cost', data: [], backgroundColor: pal.inputBar, borderRadius: 3 },
        { label: 'Output Cost', data: [], backgroundColor: pal.outputBar, borderRadius: 3 },
      ],
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: true,
          position: 'top',
          align: 'end',
          labels: { color: pal.text, font: { size: 11 }, boxWidth: 10 },
        },
        tooltip: {
          callbacks: {
            label: c => `${c.dataset.label}: ${fmtCost(c.parsed.x)}`,
          },
        },
      },
      scales: {
        x: {
          stacked: true,
          type: 'linear',
          grid: { color: pal.grid },
          ticks: { color: pal.text, font: { size: 10 }, callback: v => fmtCost(v) },
          beginAtZero: true,
        },
        y: {
          stacked: true,
          grid: { display: false },
          ticks: { color: pal.text, font: { size: 11 } },
        },
      },
    },
  });
}

function updateBarChart(sorted) {
  const canvas = document.getElementById('price-chart');
  if (!canvas) return;
  const pal = getChartPalette();
  const pinned = sorted.filter(s => state.pinnedIds.has(s.m.id));
  const chartItems = pinned.length > 0 ? pinned : sorted.slice(0, 5);

  const titleEl = document.getElementById('bar-chart-title');
  if (titleEl) {
    titleEl.textContent = pinned.length > 0
      ? `Pinned ${pinned.length}개 모델 — Input / Output 누적 비용`
      : 'Top 5 최저가 모델 — Input / Output 누적 비용';
  }

  const isLog = state.barScale === 'log';
  if (chartInstance) {
    chartInstance.destroy();
    chartInstance = null;
  }

  const totals = chartItems.map(({ cost }) => Math.max(cost.totalCost, 1e-6));
  const minVal = totals.length ? Math.min(...totals) : 1;
  const logMin = Math.pow(10, Math.floor(Math.log10(minVal * 0.5)));

  const datasets = isLog
    ? [{
        label: 'Total Cost (Log)',
        data: totals,
        backgroundColor: chartItems.map(({ m }) => PROVIDER_CHART_COLORS[m.provider]?.bg ?? pal.inputBar),
        borderRadius: 4,
      }]
    : [
        { label: 'Input Cost', data: chartItems.map(({ cost }) => cost.inputCost), backgroundColor: pal.inputBar, borderRadius: 3 },
        { label: 'Output Cost', data: chartItems.map(({ cost }) => cost.outputCost), backgroundColor: pal.outputBar, borderRadius: 3 },
      ];

  chartInstance = new Chart(canvas.getContext('2d'), {
    type: 'bar',
    data: {
      labels: chartItems.map(({ m }) => m.name),
      datasets,
    },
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
            label: c => `${c.dataset.label}: ${fmtCost(c.parsed.x)}`,
          },
        },
      },
      scales: {
        x: {
          stacked: !isLog,
          type: isLog ? 'logarithmic' : 'linear',
          min: isLog ? logMin : 0,
          grid: { color: pal.grid },
          ticks: {
            color: pal.text,
            font: { size: 10 },
            maxTicksLimit: 6,
            autoSkipPadding: 14,
            callback: v => fmtCost(v),
          },
          beginAtZero: !isLog,
        },
        y: {
          stacked: !isLog,
          grid: { display: false },
          ticks: { color: pal.text, font: { size: 11 } },
        },
      },
    },
  });
}

function updateTokenBadges(sorted) {
  const minInput = sorted.length ? Math.min(...sorted.map(s => s.cost.inputCost)) : 0;
  const minOutput = sorted.length ? Math.min(...sorted.map(s => s.cost.outputCost)) : 0;
  document.getElementById('input-display').textContent = minInput >= 100_000_000 ? '💸 비쌈!' : fmtNum(state.inputTokens);
  document.getElementById('output-display').textContent = minOutput >= 100_000_000 ? '💸 비쌈!' : fmtNum(state.outputTokens);

  const volEl = document.getElementById('volume-display');
  if (volEl) volEl.textContent = fmtNum(state.requestCount);

  const { totalIn, totalOut } = getTotalTokens();
  const totalTextEl = document.getElementById('volume-total-text');
  if (totalTextEl) totalTextEl.textContent = `${fmtCompactTokens(totalIn)} in / ${fmtCompactTokens(totalOut)} out`;

  const mobileSummary = document.getElementById('mobile-calc-summary');
  if (mobileSummary) {
    mobileSummary.textContent = state.inputMode === 'req'
      ? `${fmtCompactTokens(state.inputTokens)} in / ${fmtCompactTokens(state.outputTokens)} out × ${fmtCompactTokens(state.requestCount)}`
      : `Total: ${fmtCompactTokens(totalIn)} in / ${fmtCompactTokens(totalOut)} out`;
  }
}

function renderCalculator() {
  if (!state.models.length) return;
  const sorted = visibleCalcModels()
    .map(m => ({ m, cost: calcCost(m) }))
    .filter(({ cost }) => cost !== null)
    .sort((a, b) => a.cost.totalCost - b.cost.totalCost);

  renderKpis(sorted);
  renderCalcTable(sorted);
  updateBarChart(sorted);
  updateTokenBadges(sorted);
  writeUrlState();
}

// ── API Pricing Tab ──

function renderShutdownBadge(dateStr) {
  if (!dateStr) return '<span style="color:var(--text-muted)">—</span>';
  const days = daysUntil(dateStr);
  if (days === null) return sanitize(dateStr);
  if (days < 0) return `<span class="badge badge-danger" style="opacity:0.75">Ended · ${sanitize(dateStr)}</span>`;
  if (days <= 30) return `<span class="badge badge-danger">D-${days} · ${sanitize(dateStr)}</span>`;
  if (days <= 90) return `<span class="badge badge-warn">D-${days} · ${sanitize(dateStr)}</span>`;
  return `<span class="badge badge-muted">${sanitize(dateStr)}</span>`;
}

function updateShutdownBanner() {
  const imminent = state.models.filter(m => {
    const d = daysUntil(m.shutdown_date);
    return d !== null && d >= 0 && d <= 30;
  });
  const banner = document.getElementById('shutdown-banner');
  const text = document.getElementById('shutdown-banner-text');
  const btn = document.getElementById('shutdown-banner-btn');
  if (!banner) return;

  if (imminent.length > 0) {
    banner.classList.add('visible');
    text.textContent = `30일 이내 종료 예정 모델 ${imminent.length}개 (${imminent.map(m => m.name).join(', ')})`;
    btn.textContent = state.priceImminentOnly ? '전체 모델 보기' : '임박 모델만 보기';
  } else {
    banner.classList.remove('visible');
  }
}

function scrollToPriceRow(modelId) {
  const row = document.querySelector(`#price-ref-tbody tr[data-model-id="${CSS.escape(modelId)}"]`);
  if (!row) return;
  row.scrollIntoView({ behavior: 'smooth', block: 'center' });
  row.classList.remove('row-highlight');
  void row.offsetWidth;
  row.classList.add('row-highlight');
}

function renderPriceScatter() {
  const canvas = document.getElementById('price-scatter-chart');
  if (!canvas) return;
  if (scatterInstance) { scatterInstance.destroy(); scatterInstance = null; }

  const pal = getChartPalette();
  const pointStyles = { anthropic: 'circle', openai: 'rect', google: 'triangle', xai: 'rectRot' };

  let minX = Infinity;
  let maxX = 0;

  const datasets = DEFAULT_DIRECT_PROVIDERS
    .filter(p => state.priceProviders.has(p))
    .map(provider => {
      const grouped = new Map();
      state.models
        .filter(m => m.provider === provider && !m.deprecated)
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

  // Diagonal reference line: Output = 4x Input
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

  scatterInstance = new Chart(canvas.getContext('2d'), {
    type: 'scatter',
    data: { datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      onClick: (_, elements) => {
        if (!elements.length) return;
        const { datasetIndex, index } = elements[0];
        const point = scatterInstance.data.datasets[datasetIndex]?.data?.[index];
        if (point?.ids?.length) scrollToPriceRow(point.ids[0]);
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

function renderPriceTable() {
  const tbody = document.getElementById('price-ref-tbody');
  const countEl = document.getElementById('prices-count');
  if (!tbody) return;

  updateShutdownBanner();
  const q = state.priceQuery.trim().toLowerCase();

  const filtered = state.models
    .filter(m => {
      if (isModelRetired(m)) return false;
      if (!state.priceProviders.has(m.provider)) return false;
      if (state.priceImminentOnly) {
        const d = daysUntil(m.shutdown_date);
        if (d === null || d < 0 || d > 30) return false;
      }
      if (q) {
        const hay = `${m.name} ${m.provider} ${PROVIDER_LABELS[m.provider] || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      const pi = DEFAULT_DIRECT_PROVIDERS.indexOf(a.provider) - DEFAULT_DIRECT_PROVIDERS.indexOf(b.provider);
      if (pi !== 0) return pi;
      return compareModelVersions(a, b);
    });

  if (countEl) countEl.textContent = `${filtered.length} / ${state.models.length}`;

  if (!filtered.length) {
    tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:24px;color:var(--text-secondary)">조건에 맞는 API 모델이 없습니다.</td></tr>';
    return;
  }

  tbody.innerHTML = filtered.map(m => {
    const lc = m.long_context;
    const useLong = state.priceShowLong && lc != null;
    const inp = useLong ? lc.input_price_per_mtok : m.input_price_per_mtok;
    const out = useLong ? lc.output_price_per_mtok : m.output_price_per_mtok;
    const blend = blended3to1(inp, out);

    const longCell = lc
      ? `<span class="long-inline">&gt;${Math.round(lc.threshold_tokens / 1000)}K · $${lc.input_price_per_mtok.toFixed(2)} / $${lc.output_price_per_mtok.toFixed(2)}</span>`
      : '<span style="color:var(--text-muted)">—</span>';

    const depBadge = m.deprecated ? '<span class="badge badge-danger">deprecated</span>' : '';
    const chatCell = m.openrouter_id
      ? `<a class="chat-link" href="https://openrouter.ai/chat?models=${encodeURIComponent(m.openrouter_id)}" target="_blank" rel="noopener">Try ↗</a>`
      : '<span style="color:var(--text-muted)">—</span>';

    return `<tr data-model-id="${sanitize(m.id)}"${m.deprecated ? ' class="is-deprecated"' : ''}>
      <td>
        <div class="model-line">
          <span class="dot dot-${sanitize(m.provider)}"></span>
          <span class="model-title">${sanitize(m.name)}</span>
          <span class="provider-tag">${sanitize(PROVIDER_LABELS[m.provider] || m.provider)}</span>
          ${depBadge}
        </div>
      </td>
      <td class="num" data-label="Input ($/MTok)">${fmtPrice(inp)}</td>
      <td class="num" data-label="Output ($/MTok)">${fmtPrice(out)}</td>
      <td class="num cost-muted" data-label="Blended (3:1)">${fmtPrice(blend)}</td>
      <td class="num" data-label="Long Context">${longCell}</td>
      <td class="num" data-label="Shutdown">${renderShutdownBadge(m.shutdown_date)}</td>
      <td class="num" data-label="Test">${chatCell}</td>
    </tr>`;
  }).join('');
}

// ── Open Models CSP Matrix Tab ──

function cspMetric(data, bestBy) {
  if (!data) return null;
  if (bestBy === 'input') return data.input;
  if (bestBy === 'output') return data.output;
  return blended3to1(data.input, data.output);
}

function renderOpenModelsMatrix() {
  const tbody = document.getElementById('open-models-tbody');
  const countEl = document.getElementById('open-count');
  if (!tbody) return;

  const q = state.openQuery.trim().toLowerCase();
  const filtered = state.openModels
    .filter(m => {
      if (!state.openFamilies.has(m.family)) return false;
      const availableCount = CSP_PROVIDERS.filter(k => m[k] != null).length;
      if (state.openMultiCspOnly && availableCount < 2) return false;
      if (q) {
        const notes = CSP_PROVIDERS.map(k => m[k]?.note || '').join(' ');
        const hay = `${m.name} ${m.family} ${OPEN_FAMILY_LABELS[m.family] || ''} ${notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      const fi = OPEN_FAMILY_ORDER.indexOf(a.family) - OPEN_FAMILY_ORDER.indexOf(b.family);
      if (fi !== 0) return fi;
      return compareModelVersions(a, b);
    });

  if (countEl) countEl.textContent = `${filtered.length} / ${state.openModels.length}`;

  if (!filtered.length) {
    tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:24px;color:var(--text-secondary)">조건에 맞는 오픈 모델이 없습니다.</td></tr>';
    return;
  }

  const defaultMeta = { aws: 'us-east-1', gcp: 'Vertex AI', azure: 'Global' };
  const cspTitles = { aws: 'AWS Bedrock', gcp: 'GCP Model Garden', azure: 'Azure AI Foundry' };

  tbody.innerHTML = filtered.map(m => {
    const scored = CSP_PROVIDERS
      .map(k => ({ key: k, val: cspMetric(m[k], state.openBestBy) }))
      .filter(s => s.val !== null);

    const minVal = scored.length >= 2 ? Math.min(...scored.map(s => s.val)) : null;
    const maxVal = scored.length >= 2 ? Math.max(...scored.map(s => s.val)) : null;
    const winners = minVal !== null
      ? scored.filter(s => Math.abs(s.val - minVal) < 1e-9).map(s => s.key)
      : [];

    const cells = CSP_PROVIDERS.map(k => {
      const d = m[k];
      if (!d) {
        return `<td class="csp-cell is-na" data-label="${cspTitles[k]}" aria-label="Not available">—</td>`;
      }
      const isWinner = winners.includes(k);
      const metaText = d.note ? d.note : defaultMeta[k];
      const bestTag = isWinner ? '<span class="badge badge-best" style="padding:0 5px">Best</span>' : '';
      return `<td class="csp-cell${isWinner ? ' is-best' : ''}" data-label="${cspTitles[k]}">
        <div>
          <div class="csp-price">${fmtPrice(d.input)} / ${fmtPrice(d.output)}</div>
          <div class="csp-meta">${bestTag}<span>${sanitize(metaText)}</span></div>
        </div>
      </td>`;
    }).join('');

    let bestSummary = '<span class="badge badge-muted">Single CSP</span>';
    if (scored.length >= 2) {
      if (winners.length === scored.length) {
        bestSummary = '<span class="badge badge-muted">Tie</span>';
      } else {
        const names = winners.map(k => PROVIDER_LABELS[k]).join(' / ');
        const savePct = maxVal > 0 ? Math.round((1 - minVal / maxVal) * 100) : 0;
        const pctLabel = savePct > 0 ? ` · -${savePct}%` : '';
        bestSummary = `<span class="badge badge-best">${sanitize(names)}${pctLabel}</span>`;
      }
    }

    return `<tr>
      <td>
        <div class="model-line">
          <span class="dot dot-${sanitize(m.family)}"></span>
          <span class="model-title">${sanitize(m.name)}</span>
          <span class="provider-tag">${sanitize(OPEN_FAMILY_LABELS[m.family] || m.family)}</span>
        </div>
      </td>
      ${cells}
      <td class="num" data-label="Best CSP">${bestSummary}</td>
    </tr>`;
  }).join('');
}

// ── Tabs & Chart Refresh ──

function switchTab(tab) {
  state.activeTab = tab;
  ['calculator', 'prices', 'open-models'].forEach(t => {
    document.getElementById(`tab-${t}`)?.classList.toggle('active', t === tab);
    document.getElementById(`tab-btn-${t}`)?.classList.toggle('active', t === tab);
  });
  if (tab === 'prices') {
    renderPriceScatter();
    renderPriceTable();
  }
  if (tab === 'open-models') {
    renderOpenModelsMatrix();
  }
  writeUrlState();
}

function refreshChartColors() {
  if (chartInstance && state.models.length) {
    renderCalculator();
  }
  if (state.activeTab === 'prices') {
    renderPriceScatter();
  }
}

// ── Event Handlers ──

function syncCalcControls() {
  const isReq = state.inputMode === 'req';
  document.getElementById('mode-req').classList.toggle('active', isReq);
  document.getElementById('mode-raw').classList.toggle('active', !isReq);
  document.getElementById('input-label').textContent = isReq ? 'Input / Request' : 'Total Input Tokens';
  document.getElementById('output-label').textContent = isReq ? 'Output / Request' : 'Total Output Tokens';
  document.getElementById('volume-field').style.display = isReq ? '' : 'none';

  document.getElementById('input-tokens').value = state.inputTokens;
  document.getElementById('output-tokens').value = state.outputTokens;
  document.getElementById('request-count').value = state.requestCount;
  document.getElementById('calc-search').value = state.calcQuery;

  document.querySelectorAll('.vol-btn').forEach(btn => {
    btn.classList.toggle('active', parseInt(btn.dataset.vol, 10) === state.requestCount);
  });

  ['short', 'auto', 'long'].forEach(m => {
    document.getElementById(`ctx-${m}`)?.classList.toggle('active', state.contextMode === m);
  });

  document.getElementById('bar-scale-linear').classList.toggle('active', state.barScale === 'linear');
  document.getElementById('bar-scale-log').classList.toggle('active', state.barScale === 'log');

  document.querySelectorAll('.chip[data-provider]').forEach(chip => {
    chip.classList.toggle('chip-off', !state.activeProviders.has(chip.dataset.provider));
  });
  document.querySelectorAll('.chip[data-family]').forEach(chip => {
    chip.classList.toggle('chip-off', !state.activeFamilies.has(chip.dataset.family));
  });
}

function resetCalculator() {
  state.inputMode = 'req';
  state.inputTokens = 12_000;
  state.outputTokens = 1_000;
  state.requestCount = 10_000;
  state.contextMode = 'auto';
  state.barScale = 'linear';
  state.pinnedIds.clear();
  state.activeProviders = new Set(DEFAULT_DIRECT_PROVIDERS);
  state.activeFamilies = new Set();
  state.calcQuery = '';
  document.querySelectorAll('.preset-btn').forEach(b => b.classList.remove('active'));
  syncCalcControls();
  renderCalculator();
}

function bindEvents() {
  document.getElementById('theme-btn').addEventListener('click', toggleTheme);

  window.addEventListener('storage', e => {
    if (e.key === STORAGE_THEME_KEY) applyScheme(e.newValue);
  });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    syncThemeButton();
    refreshChartColors();
  });

  document.getElementById('share-btn').addEventListener('click', async () => {
    writeUrlState();
    try {
      await navigator.clipboard.writeText(window.location.href);
      showToast('현재 상태 링크를 복사했습니다.');
    } catch (_) {
      showToast('URL이 주소창에 반영되었습니다.');
    }
  });

  // Mobile collapsible calculator rail toggle
  document.getElementById('mobile-calc-toggle').addEventListener('click', e => {
    const rail = document.getElementById('control-rail');
    const collapsed = rail.classList.toggle('mobile-collapsed');
    e.currentTarget.textContent = collapsed ? 'Edit Inputs' : 'Done';
  });

  // Global '/' shortcut to focus active tab's search input
  document.addEventListener('keydown', e => {
    if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    e.preventDefault();
    const map = { calculator: 'calc-search', prices: 'prices-search', 'open-models': 'open-search' };
    document.getElementById(map[state.activeTab])?.focus();
  });

  // Tabs
  document.getElementById('tab-btn-calculator').addEventListener('click', () => switchTab('calculator'));
  document.getElementById('tab-btn-prices').addEventListener('click', () => switchTab('prices'));
  document.getElementById('tab-btn-open-models').addEventListener('click', () => switchTab('open-models'));

  // Dual Input Mode (Per Req vs Raw Total)
  document.getElementById('mode-req').addEventListener('click', () => {
    if (state.inputMode === 'req') return;
    state.inputMode = 'req';
    state.contextMode = 'auto';
    syncCalcControls();
    renderCalculator();
  });

  document.getElementById('mode-raw').addEventListener('click', () => {
    if (state.inputMode === 'raw') return;
    state.inputMode = 'raw';
    if (state.contextMode === 'auto') state.contextMode = 'short';
    syncCalcControls();
    renderCalculator();
  });

  // Calculator inputs & presets
  document.getElementById('input-tokens').addEventListener('input', e => {
    const val = parseInt(e.target.value, 10);
    if (!Number.isNaN(val) && val >= 0) {
      state.inputTokens = val;
      document.querySelectorAll('.preset-btn').forEach(b => b.classList.remove('active'));
      renderCalculator();
    }
  });

  document.getElementById('output-tokens').addEventListener('input', e => {
    const val = parseInt(e.target.value, 10);
    if (!Number.isNaN(val) && val >= 0) {
      state.outputTokens = val;
      document.querySelectorAll('.preset-btn').forEach(b => b.classList.remove('active'));
      renderCalculator();
    }
  });

  document.getElementById('request-count').addEventListener('input', e => {
    const val = parseInt(e.target.value, 10);
    if (!Number.isNaN(val) && val >= 1) {
      state.requestCount = val;
      document.querySelectorAll('.vol-btn').forEach(b => {
        b.classList.toggle('active', parseInt(b.dataset.vol, 10) === val);
      });
      renderCalculator();
    }
  });

  document.querySelectorAll('.vol-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      state.requestCount = parseInt(btn.dataset.vol, 10);
      syncCalcControls();
      renderCalculator();
    });
  });

  document.querySelectorAll('.preset-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const inp = parseInt(btn.dataset.in, 10);
      const out = parseInt(btn.dataset.out, 10);
      state.inputMode = 'req';
      state.inputTokens = inp;
      state.outputTokens = out;
      state.contextMode = 'auto';
      document.querySelectorAll('.preset-btn').forEach(b => b.classList.toggle('active', b === btn));
      syncCalcControls();
      renderCalculator();
    });
  });

  ['short', 'auto', 'long'].forEach(mode => {
    document.getElementById(`ctx-${mode}`).addEventListener('click', () => {
      state.contextMode = mode;
      syncCalcControls();
      renderCalculator();
    });
  });

  // Bar chart scale toggle
  document.getElementById('bar-scale-linear').addEventListener('click', () => {
    state.barScale = 'linear';
    syncCalcControls();
    renderCalculator();
  });
  document.getElementById('bar-scale-log').addEventListener('click', () => {
    state.barScale = 'log';
    syncCalcControls();
    renderCalculator();
  });

  // Pin delegation on calculator tbody
  document.getElementById('model-tbody').addEventListener('click', e => {
    const btn = e.target.closest('.pin-btn');
    if (!btn) return;
    const id = btn.dataset.pinId;
    if (state.pinnedIds.has(id)) {
      state.pinnedIds.delete(id);
    } else if (state.pinnedIds.size >= MAX_PINNED) {
      showToast(`최대 ${MAX_PINNED}개 모델까지 고정할 수 있습니다.`);
      return;
    } else {
      state.pinnedIds.add(id);
    }
    renderCalculator();
  });

  document.getElementById('calc-search').addEventListener('input', e => {
    state.calcQuery = e.target.value;
    renderCalculator();
  });

  document.getElementById('calc-reset').addEventListener('click', resetCalculator);

  document.querySelectorAll('.chip[data-provider]').forEach(chip => {
    chip.addEventListener('click', () => {
      const p = chip.dataset.provider;
      if (state.activeProviders.has(p)) {
        if (state.activeProviders.size > 1) state.activeProviders.delete(p);
      } else {
        state.activeProviders.add(p);
      }
      syncCalcControls();
      renderCalculator();
    });
  });

  document.querySelectorAll('.chip[data-family]').forEach(chip => {
    chip.addEventListener('click', () => {
      const f = chip.dataset.family;
      if (state.activeFamilies.has(f)) {
        state.activeFamilies.delete(f);
      } else {
        state.activeFamilies.add(f);
      }
      if (state.activeFamilies.size > 0) {
        CSP_PROVIDERS.forEach(p => state.activeProviders.add(p));
      } else {
        CSP_PROVIDERS.forEach(p => state.activeProviders.delete(p));
      }
      syncCalcControls();
      renderCalculator();
    });
  });

  // API Pricing controls
  document.getElementById('prices-search').addEventListener('input', e => {
    state.priceQuery = e.target.value;
    renderPriceTable();
  });

  document.getElementById('scatter-scale-log').addEventListener('click', () => {
    state.scatterScale = 'logarithmic';
    document.getElementById('scatter-scale-log').classList.add('active');
    document.getElementById('scatter-scale-linear').classList.remove('active');
    renderPriceScatter();
  });

  document.getElementById('scatter-scale-linear').addEventListener('click', () => {
    state.scatterScale = 'linear';
    document.getElementById('scatter-scale-linear').classList.add('active');
    document.getElementById('scatter-scale-log').classList.remove('active');
    renderPriceScatter();
  });

  document.querySelectorAll('.chip[data-price-provider]').forEach(chip => {
    chip.addEventListener('click', () => {
      const p = chip.dataset.priceProvider;
      if (state.priceProviders.has(p)) {
        if (state.priceProviders.size > 1) state.priceProviders.delete(p);
      } else {
        state.priceProviders.add(p);
      }
      document.querySelectorAll('.chip[data-price-provider]').forEach(c => {
        c.classList.toggle('chip-off', !state.priceProviders.has(c.dataset.priceProvider));
      });
      renderPriceScatter();
      renderPriceTable();
    });
  });

  document.getElementById('prices-long-toggle').addEventListener('click', e => {
    state.priceShowLong = !state.priceShowLong;
    e.currentTarget.classList.toggle('chip-off', !state.priceShowLong);
    e.currentTarget.classList.toggle('chip-toggle-active', state.priceShowLong);
    renderPriceScatter();
    renderPriceTable();
  });

  document.getElementById('shutdown-banner-btn').addEventListener('click', () => {
    state.priceImminentOnly = !state.priceImminentOnly;
    renderPriceTable();
  });

  // Open Models controls
  document.getElementById('open-search').addEventListener('input', e => {
    state.openQuery = e.target.value;
    renderOpenModelsMatrix();
  });

  document.querySelectorAll('.chip[data-open-family]').forEach(chip => {
    chip.addEventListener('click', () => {
      const f = chip.dataset.openFamily;
      if (state.openFamilies.has(f)) {
        if (state.openFamilies.size > 1) state.openFamilies.delete(f);
      } else {
        state.openFamilies.add(f);
      }
      document.querySelectorAll('.chip[data-open-family]').forEach(c => {
        c.classList.toggle('chip-off', !state.openFamilies.has(c.dataset.openFamily));
      });
      renderOpenModelsMatrix();
    });
  });

  document.querySelectorAll('.ctx-btn[data-best-by]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.openBestBy = btn.dataset.bestBy;
      document.querySelectorAll('.ctx-btn[data-best-by]').forEach(b => {
        b.classList.toggle('active', b === btn);
      });
      renderOpenModelsMatrix();
    });
  });

  document.getElementById('multi-csp-toggle').addEventListener('click', e => {
    state.openMultiCspOnly = !state.openMultiCspOnly;
    e.currentTarget.classList.toggle('chip-off', !state.openMultiCspOnly);
    e.currentTarget.classList.toggle('chip-toggle-active', state.openMultiCspOnly);
    renderOpenModelsMatrix();
  });
}

// ── Init ──

async function init() {
  readUrlState();
  syncThemeButton();
  bindEvents();
  syncCalcControls();
  initBarChart();

  try {
    const [pricesRes, openRes] = await Promise.all([
      fetch('prices.json', { cache: 'no-cache' }),
      fetch('open-models.json', { cache: 'no-cache' }),
    ]);
    if (!pricesRes.ok) throw new Error(`HTTP ${pricesRes.status}`);
    const [data, openData] = await Promise.all([
      pricesRes.json(),
      openRes.ok ? openRes.json() : Promise.resolve(null),
    ]);

    state.models = (data.models || []).filter(m => !isModelRetired(m));
    document.getElementById('last-updated').textContent = 'Data: ' + (data.last_updated || '').slice(0, 10);

    if (openData && Array.isArray(openData.models)) {
      state.openModels = openData.models;
      state.openModelsNormalized = [];
      for (const m of openData.models) {
        for (const csp of CSP_PROVIDERS) {
          if (m[csp]) {
            state.openModelsNormalized.push({
              id: `${m.id}-${csp}`,
              name: `${m.name} (${PROVIDER_LABELS[csp]})`,
              provider: csp,
              family: m.family,
              input_price_per_mtok: m[csp].input,
              output_price_per_mtok: m[csp].output,
              deprecated: false,
            });
          }
        }
      }
    }

    renderCalculator();
    if (state.activeTab !== 'calculator') {
      switchTab(state.activeTab);
    }
  } catch (e) {
    const tbody = document.getElementById('model-tbody');
    if (tbody) {
      tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;padding:24px;color:var(--danger-fg)">가격 데이터를 불러오지 못했습니다. (${sanitize(e.message)})</td></tr>`;
    }
  }
}

document.addEventListener('DOMContentLoaded', init);
