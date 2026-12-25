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
  cacheHitRate: 0, // 0..90 (%)
  contextMode: 'auto', // 'short' | 'auto' | 'long'
  barScale: 'linear', // 'linear' | 'log'
  calcSort: { key: 'total', dir: 'asc' },
  pinnedIds: new Set(),
  activeProviders: new Set(DEFAULT_DIRECT_PROVIDERS),
  manualCsps: new Set(),
  activeFamilies: new Set(),
  calcQuery: '',

  // API Pricing tab state
  priceProviders: new Set(DEFAULT_DIRECT_PROVIDERS),
  priceQuery: '',
  priceShowLong: false,
  priceImminentOnly: false,
  priceSort: { key: 'default', dir: 'asc' },
  scatterScale: 'logarithmic', // 'logarithmic' | 'linear'

  // Open Models tab state
  openFamilies: new Set(OPEN_FAMILY_ORDER),
  openQuery: '',
  openBestBy: 'blended', // 'blended' | 'input' | 'output'
  openMultiCspOnly: false,
  openSort: { key: 'default', dir: 'asc' },
};

let chartInstance = null;
let lastBarScale = null;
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
  if (n >= 1_000_000_000) return '$' + (n / 1_000_000_000).toFixed(2) + 'B';
  if (n >= 1_000_000) return '$' + (n / 1_000_000).toFixed(2) + 'M';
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
  // Handle unnumbered Gemini 4-generation codenames (Helium, Titanium) alongside Gemini 4
  if (/^gemini\s+(helium|titanium)/i.test(name)) return [4, 0];
  const verMatch = name.match(/\d+(?:\.\d+)*/g);
  if (!verMatch) return [0];
  const base = verMatch[0].split('.').map(Number);
  // Secondary numeric token (e.g. parameter size: Qwen3 235B vs 80B vs 32B)
  const paramMatch = name.match(/(\d+(?:\.\d+)?)B\b/i);
  if (paramMatch) base.push(parseFloat(paramMatch[1]));
  return base;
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

function hasChartJs() {
  return typeof Chart !== 'undefined';
}

function showChartFallback(canvasId, message) {
  const canvas = document.getElementById(canvasId);
  if (!canvas || !canvas.parentElement) return;
  canvas.parentElement.innerHTML = `<div style="display:flex;align-items:center;justify-content:center;height:100%;color:var(--text-secondary);font-size:12px">${sanitize(message)}</div>`;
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

// ── Complete URL State Sync (All 3 Tabs) ──

function readUrlState() {
  const p = new URLSearchParams(window.location.search);
  const view = p.get('view');
  if (view === 'calculator' || view === 'prices' || view === 'open-models') {
    state.activeTab = view;
  }

  // Calculator params
  const mode = p.get('mode');
  if (mode === 'req' || mode === 'raw') state.inputMode = mode;

  const inp = parseInt(p.get('in') || '', 10);
  const out = parseInt(p.get('out') || '', 10);
  const req = parseInt(p.get('req') || '', 10);
  const cache = parseInt(p.get('cache') || '', 10);
  if (!Number.isNaN(inp) && inp >= 0) state.inputTokens = inp;
  if (!Number.isNaN(out) && out >= 0) state.outputTokens = out;
  if (!Number.isNaN(req) && req >= 1) state.requestCount = req;
  if (!Number.isNaN(cache) && cache >= 0 && cache <= 90) state.cacheHitRate = cache;

  const ctx = p.get('ctx');
  if (ctx === 'short' || ctx === 'auto' || ctx === 'long') state.contextMode = ctx;
  if (state.inputMode === 'raw' && state.contextMode === 'auto') state.contextMode = 'short';

  const scale = p.get('scale');
  if (scale === 'linear' || scale === 'log') state.barScale = scale;

  const sort = p.get('sort');
  if (sort) {
    const [sk, sd] = sort.split(':');
    if (['total', 'input', 'output', 'name'].includes(sk) && (sd === 'asc' || sd === 'desc')) {
      state.calcSort = { key: sk, dir: sd };
    }
  }

  if (p.has('p')) {
    const valid = p.get('p').split(',').filter(v => v in PROVIDER_LABELS);
    if (valid.length) {
      state.activeProviders = new Set(valid);
      state.manualCsps = new Set(valid.filter(v => CSP_PROVIDERS.includes(v)));
    }
  }
  if (p.has('f')) {
    const validF = p.get('f').split(',').filter(v => v in OPEN_FAMILY_LABELS);
    state.activeFamilies = new Set(validF);
  }
  if (p.has('q')) state.calcQuery = p.get('q') || '';
  if (p.has('pin')) {
    p.get('pin').split(',').filter(Boolean).slice(0, MAX_PINNED).forEach(id => state.pinnedIds.add(id));
  }

  // API Pricing params
  if (p.has('pp')) {
    const validP = p.get('pp').split(',').filter(v => DEFAULT_DIRECT_PROVIDERS.includes(v));
    if (validP.length) state.priceProviders = new Set(validP);
  }
  if (p.get('plong') === '1') state.priceShowLong = true;
  if (p.has('pq')) state.priceQuery = p.get('pq') || '';
  if (p.has('psort')) {
    const [sk, sd] = p.get('psort').split(':');
    if (['input', 'output', 'cache', 'blended'].includes(sk) && (sd === 'asc' || sd === 'desc')) {
      state.priceSort = { key: sk, dir: sd };
    }
  }

  // Open Models params
  if (p.has('of')) {
    const validOF = p.get('of').split(',').filter(v => OPEN_FAMILY_ORDER.includes(v));
    if (validOF.length) state.openFamilies = new Set(validOF);
  }
  const obest = p.get('obest');
  if (obest === 'blended' || obest === 'input' || obest === 'output') state.openBestBy = obest;
  if (p.get('omulti') === '1') state.openMultiCspOnly = true;
  if (p.has('oq')) state.openQuery = p.get('oq') || '';
  if (p.has('osort')) {
    const [sk, sd] = p.get('osort').split(':');
    if (['aws', 'gcp', 'azure', 'best'].includes(sk) && (sd === 'asc' || sd === 'desc')) {
      state.openSort = { key: sk, dir: sd };
    }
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
    if (state.cacheHitRate > 0) p.set('cache', String(state.cacheHitRate));
    if (state.contextMode !== (state.inputMode === 'req' ? 'auto' : 'short')) p.set('ctx', state.contextMode);
    if (state.barScale !== 'linear') p.set('scale', state.barScale);
    if (state.calcSort.key !== 'total' || state.calcSort.dir !== 'asc') {
      p.set('sort', `${state.calcSort.key}:${state.calcSort.dir}`);
    }

    const provList = Array.from(state.activeProviders).sort();
    const defProv = [...DEFAULT_DIRECT_PROVIDERS].sort();
    if (provList.join(',') !== defProv.join(',')) p.set('p', provList.join(','));
    if (state.activeFamilies.size > 0) p.set('f', Array.from(state.activeFamilies).sort().join(','));
    if (state.calcQuery) p.set('q', state.calcQuery);
    if (state.pinnedIds.size > 0) p.set('pin', Array.from(state.pinnedIds).join(','));
  } else if (state.activeTab === 'prices') {
    if (state.priceProviders.size < DEFAULT_DIRECT_PROVIDERS.length) {
      p.set('pp', Array.from(state.priceProviders).sort().join(','));
    }
    if (state.priceShowLong) p.set('plong', '1');
    if (state.priceQuery) p.set('pq', state.priceQuery);
    if (state.priceSort.key !== 'default') p.set('psort', `${state.priceSort.key}:${state.priceSort.dir}`);
  } else if (state.activeTab === 'open-models') {
    if (state.openFamilies.size < OPEN_FAMILY_ORDER.length) {
      p.set('of', Array.from(state.openFamilies).sort().join(','));
    }
    if (state.openBestBy !== 'blended') p.set('obest', state.openBestBy);
    if (state.openMultiCspOnly) p.set('omulti', '1');
    if (state.openQuery) p.set('oq', state.openQuery);
    if (state.openSort.key !== 'default') p.set('osort', `${state.openSort.key}:${state.openSort.dir}`);
  }

  const qs = p.toString();
  const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
  window.history.replaceState(null, '', nextUrl);
}

// ── Sort Header Helper ──

function updateSortIndicators(attrName, sortState) {
  document.querySelectorAll(`th[${attrName}]`).forEach(th => {
    const key = th.getAttribute(attrName);
    const ind = th.querySelector('.sort-ind');
    if (key === sortState.key && key !== 'default') {
      th.setAttribute('aria-sort', sortState.dir === 'asc' ? 'ascending' : 'descending');
      if (ind) ind.textContent = sortState.dir === 'asc' ? '↑' : '↓';
    } else {
      th.setAttribute('aria-sort', 'none');
      if (ind) ind.textContent = '';
    }
  });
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

  // Auto context threshold applies ONLY in Per Request mode (not Raw Total)
  let isLongContext = false;
  if (hasLong) {
    if (state.contextMode === 'long') {
      isLongContext = true;
    } else if (
      state.contextMode === 'auto'
      && state.inputMode === 'req'
      && state.inputTokens > (lc.threshold_tokens || 200_000)
    ) {
      isLongContext = true;
    }
  }

  if (isLongContext) {
    inputPrice = lc.input_price_per_mtok;
    outputPrice = lc.output_price_per_mtok;
  }
  if (inputPrice == null || outputPrice == null) return null;

  // Prompt Cache Hit Rate adjustment: use Long cache price if available, else scale proportionally
  const hitRatio = state.cacheHitRate / 100;
  let cachePrice = model.cache_read_price_per_mtok;
  if (isLongContext && cachePrice != null) {
    if (lc.cache_read_price_per_mtok != null) {
      cachePrice = lc.cache_read_price_per_mtok;
    } else if (model.input_price_per_mtok > 0) {
      cachePrice = cachePrice * (lc.input_price_per_mtok / model.input_price_per_mtok);
    }
  }
  const hasCache = cachePrice != null;
  const effectiveInputPrice = (hitRatio > 0 && hasCache)
    ? inputPrice * (1 - hitRatio) + cachePrice * hitRatio
    : inputPrice;

  const { totalIn, totalOut } = getTotalTokens();
  const inputCost = totalIn * (effectiveInputPrice / 1_000_000);
  const outputCost = totalOut * (outputPrice / 1_000_000);
  return {
    inputCost,
    outputCost,
    totalCost: inputCost + outputCost,
    isLongContext,
    usedCache: hitRatio > 0 && hasCache,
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

function sortCalcItems(items) {
  const { key, dir } = state.calcSort;
  const sign = dir === 'asc' ? 1 : -1;
  return [...items].sort((a, b) => {
    if (key === 'name') return sign * a.m.name.localeCompare(b.m.name);
    if (key === 'input') return sign * (a.cost.inputCost - b.cost.inputCost);
    if (key === 'output') return sign * (a.cost.outputCost - b.cost.outputCost);
    return sign * (a.cost.totalCost - b.cost.totalCost);
  });
}

function renderKpis(byTotal) {
  const cheapestEl = document.getElementById('kpi-cheapest');
  const cheapestModelEl = document.getElementById('kpi-cheapest-model');
  const medianEl = document.getElementById('kpi-median');
  const spreadEl = document.getElementById('kpi-spread');

  if (!byTotal.length) {
    cheapestEl.textContent = '—';
    cheapestModelEl.textContent = '조건에 맞는 모델 없음';
    medianEl.textContent = '—';
    spreadEl.textContent = '—';
    return;
  }

  const best = byTotal[0];
  const worst = byTotal[byTotal.length - 1];
  const midIdx = Math.floor(byTotal.length / 2);
  const medianVal = byTotal.length % 2 === 1
    ? byTotal[midIdx].cost.totalCost
    : (byTotal[midIdx - 1].cost.totalCost + byTotal[midIdx].cost.totalCost) / 2;

  cheapestEl.textContent = fmtCost(best.cost.totalCost);
  cheapestModelEl.textContent = `${best.m.name} (${PROVIDER_LABELS[best.m.provider] || best.m.provider})`;
  medianEl.textContent = fmtCost(medianVal);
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
  const cacheBadge = cost.usedCache
    ? `<span class="badge badge-muted">Cache ${state.cacheHitRate}%</span>`
    : '';

  let vsBestCell = '<span class="badge badge-best">Best</span>';
  if (!isBest) {
    vsBestCell = minTotal > 0
      ? `<span class="ratio-pill">${(cost.totalCost / minTotal).toFixed(1)}x</span>`
      : '<span class="ratio-pill">—</span>';
  }

  const chatCell = m.openrouter_id
    ? `<a class="chat-link" href="https://openrouter.ai/chat?models=${encodeURIComponent(m.openrouter_id)}" target="_blank" rel="noopener">Try ↗</a>`
    : '<span style="color:var(--text-muted)">—</span>';

  const classes = [];
  if (isPinned) classes.push('is-pinned');
  if (isLastPinned) classes.push('pin-divider');
  const rowCls = classes.length ? ` class="${classes.join(' ')}"` : '';

  return `<tr${rowCls}>
    <td data-label="Pin"><button class="pin-btn${isPinned ? ' pinned' : ''}" type="button" data-pin-id="${sanitize(m.id)}" title="${isPinned ? '고정 해제' : '상단 비교 고정 (최대 4개)'}" aria-pressed="${isPinned}">${isPinned ? '★' : '☆'}</button></td>
    <td data-label="Rank"><span class="rank-num${isBest ? ' is-top' : ''}">${rankIdx + 1}</span></td>
    <td class="card-header-cell">
      <div class="model-line">
        <span class="dot dot-${sanitize(dotKey)}"></span>
        <span class="model-title">${sanitize(m.name)}</span>
        <span class="provider-tag">${sanitize(label)}</span>
        ${longBadge}${cacheBadge}
      </div>
    </td>
    <td class="num cost-muted" data-label="Input">${fmtCost(cost.inputCost)}</td>
    <td class="num cost-muted" data-label="Output">${fmtCost(cost.outputCost)}</td>
    <td class="num cost-total${isBest ? ' is-best' : ''}" data-label="Total">${fmtCost(cost.totalCost)}</td>
    <td class="num" data-label="vs Best">${vsBestCell}</td>
    <td class="num" data-label="Test">${chatCell}</td>
  </tr>`;
}

function renderCalcTable(byTotal) {
  const summaryEl = document.getElementById('table-summary');
  const countEl = document.getElementById('calc-count');
  const pinnedStatusEl = document.getElementById('pinned-status');
  const sortLabelEl = document.getElementById('calc-sort-label');
  const totalPool = state.models.length + state.openModelsNormalized.length;
  const { totalIn, totalOut } = getTotalTokens();

  if (countEl) countEl.textContent = `${byTotal.length} / ${totalPool}`;
  if (summaryEl) {
    const modeNote = state.inputMode === 'req'
      ? `${fmtCompactTokens(state.inputTokens)} in / ${fmtCompactTokens(state.outputTokens)} out × ${fmtCompactTokens(state.requestCount)}`
      : `Total ${fmtCompactTokens(totalIn)} in / ${fmtCompactTokens(totalOut)} out`;
    const cacheNote = state.cacheHitRate > 0 ? ` · Cache ${state.cacheHitRate}%` : '';
    summaryEl.innerHTML = `<strong>${byTotal.length}</strong>개 모델 · ${modeNote}${cacheNote}`;
  }

  const sortNames = { total: '총 비용', input: '입력 비용', output: '출력 비용', name: '모델명' };
  if (sortLabelEl) {
    sortLabelEl.textContent = `${sortNames[state.calcSort.key] || '총 비용'} ${state.calcSort.dir === 'asc' ? '오름차순 ↑' : '내림차순 ↓'}`;
  }
  updateSortIndicators('data-calc-sort', state.calcSort);

  const tbody = document.getElementById('model-tbody');
  if (!byTotal.length) {
    if (pinnedStatusEl) pinnedStatusEl.textContent = '';
    tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;padding:24px;color:var(--text-secondary)">조건에 맞는 모델이 없습니다.</td></tr>';
    return;
  }

  const minTotal = byTotal[0].cost.totalCost;
  const rankMap = new Map(byTotal.map((item, idx) => [item.m.id, idx]));
  const displaySorted = sortCalcItems(byTotal);

  const pinnedItems = displaySorted.filter(item => state.pinnedIds.has(item.m.id));
  const regularItems = displaySorted.filter(item => !state.pinnedIds.has(item.m.id));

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

function updateBarChart(byTotal) {
  if (!hasChartJs()) {
    showChartFallback('price-chart', '차트 라이브러리(Chart.js)를 불러오지 못해 테이블만 표시합니다.');
    return;
  }
  const canvas = document.getElementById('price-chart');
  if (!canvas) return;
  const pal = getChartPalette();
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
  const totals = chartItems.map(({ cost }) => Math.max(cost.totalCost, 1e-6));
  const minVal = totals.length ? Math.min(...totals) : 1;
  const logMin = Math.pow(10, Math.floor(Math.log10(minVal * 0.5)));

  const labels = chartItems.map(({ m }) => m.name);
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

  // Reuse existing Chart instance unless axis scale type changed
  if (chartInstance && lastBarScale === state.barScale) {
    chartInstance.data.labels = labels;
    chartInstance.data.datasets = datasets;
    chartInstance.options.scales.x.min = isLog ? logMin : 0;
    chartInstance.options.scales.x.ticks.color = pal.text;
    chartInstance.options.scales.y.ticks.color = pal.text;
    chartInstance.options.scales.x.grid.color = pal.grid;
    chartInstance.options.plugins.legend.labels.color = pal.text;
    chartInstance.update('none');
    return;
  }

  if (chartInstance) {
    chartInstance.destroy();
    chartInstance = null;
  }

  lastBarScale = state.barScale;
  chartInstance = new Chart(canvas.getContext('2d'), {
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

function updateTokenBadges() {
  document.getElementById('input-display').textContent = fmtNum(state.inputTokens);
  document.getElementById('output-display').textContent = fmtNum(state.outputTokens);

  const volEl = document.getElementById('volume-display');
  if (volEl) volEl.textContent = fmtNum(state.requestCount);

  const cacheEl = document.getElementById('cache-hit-display');
  if (cacheEl) cacheEl.textContent = `${state.cacheHitRate}%`;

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
  const byTotal = visibleCalcModels()
    .map(m => ({ m, cost: calcCost(m) }))
    .filter(({ cost }) => cost !== null)
    .sort((a, b) => a.cost.totalCost - b.cost.totalCost);

  renderKpis(byTotal);
  renderCalcTable(byTotal);
  updateBarChart(byTotal);
  updateTokenBadges();
  writeUrlState();
}

// ── API Pricing Tab ──

function renderShutdownBadge(dateStr) {
  if (!dateStr) return '<span style="color:var(--text-muted)">—</span>';
  const days = daysUntil(dateStr);
  if (days === null) return sanitize(dateStr);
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

function getFilteredPriceModels() {
  const q = state.priceQuery.trim().toLowerCase();
  return state.models.filter(m => {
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
  });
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
  if (!hasChartJs()) {
    showChartFallback('price-scatter-chart', '차트 라이브러리(Chart.js)를 불러오지 못해 테이블만 표시합니다.');
    return;
  }
  const canvas = document.getElementById('price-scatter-chart');
  if (!canvas) return;
  if (scatterInstance) { scatterInstance.destroy(); scatterInstance = null; }

  const pal = getChartPalette();
  const pointStyles = { anthropic: 'circle', openai: 'rect', google: 'triangle', xai: 'rectRot' };
  const filtered = getFilteredPriceModels();

  let minX = Infinity;
  let maxX = 0;

  const datasets = DEFAULT_DIRECT_PROVIDERS
    .filter(p => state.priceProviders.has(p))
    .map(provider => {
      const grouped = new Map();
      filtered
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
  updateSortIndicators('data-price-sort', state.priceSort);

  const getEffIn = m => (state.priceShowLong && m.long_context ? m.long_context.input_price_per_mtok : m.input_price_per_mtok);
  const getEffOut = m => (state.priceShowLong && m.long_context ? m.long_context.output_price_per_mtok : m.output_price_per_mtok);

  const { key, dir } = state.priceSort;
  const sign = dir === 'asc' ? 1 : -1;

  const filtered = getFilteredPriceModels().sort((a, b) => {
    if (key === 'input') return sign * (getEffIn(a) - getEffIn(b));
    if (key === 'output') return sign * (getEffOut(a) - getEffOut(b));
    if (key === 'cache') {
      const ca = a.cache_read_price_per_mtok ?? Infinity;
      const cb = b.cache_read_price_per_mtok ?? Infinity;
      return sign * (ca - cb);
    }
    if (key === 'blended') {
      return sign * (blended3to1(getEffIn(a), getEffOut(a)) - blended3to1(getEffIn(b), getEffOut(b)));
    }
    const pi = DEFAULT_DIRECT_PROVIDERS.indexOf(a.provider) - DEFAULT_DIRECT_PROVIDERS.indexOf(b.provider);
    if (pi !== 0) return pi;
    return compareModelVersions(a, b);
  });

  if (countEl) countEl.textContent = `${filtered.length} / ${state.models.length}`;

  if (!filtered.length) {
    tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;padding:24px;color:var(--text-secondary)">조건에 맞는 API 모델이 없습니다.</td></tr>';
    return;
  }

  tbody.innerHTML = filtered.map(m => {
    const lc = m.long_context;
    const inp = getEffIn(m);
    const out = getEffOut(m);
    const blend = blended3to1(inp, out);
    const cacheCell = m.cache_read_price_per_mtok != null
      ? fmtPrice(m.cache_read_price_per_mtok)
      : '<span style="color:var(--text-muted)">—</span>';

    const longCell = lc
      ? `<span class="long-inline">&gt;${Math.round(lc.threshold_tokens / 1000)}K · ${fmtPrice(lc.input_price_per_mtok)} / ${fmtPrice(lc.output_price_per_mtok)}</span>`
      : '<span style="color:var(--text-muted)">—</span>';

    const chatCell = m.openrouter_id
      ? `<a class="chat-link" href="https://openrouter.ai/chat?models=${encodeURIComponent(m.openrouter_id)}" target="_blank" rel="noopener">Try ↗</a>`
      : '<span style="color:var(--text-muted)">—</span>';

    return `<tr data-model-id="${sanitize(m.id)}">
      <td class="card-header-cell">
        <div class="model-line">
          <span class="dot dot-${sanitize(m.provider)}"></span>
          <span class="model-title">${sanitize(m.name)}</span>
          <span class="provider-tag">${sanitize(PROVIDER_LABELS[m.provider] || m.provider)}</span>
        </div>
      </td>
      <td class="num" data-label="Input ($/MTok)">${fmtPrice(inp)}</td>
      <td class="num" data-label="Output ($/MTok)">${fmtPrice(out)}</td>
      <td class="num cost-muted" data-label="Cache Read">${cacheCell}</td>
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

  updateSortIndicators('data-open-sort', state.openSort);
  const q = state.openQuery.trim().toLowerCase();
  const { key, dir } = state.openSort;
  const sign = dir === 'asc' ? 1 : -1;

  const bestVal = m => {
    const vals = CSP_PROVIDERS.map(k => cspMetric(m[k], state.openBestBy)).filter(v => v !== null);
    return vals.length ? Math.min(...vals) : Infinity;
  };

  const filtered = state.openModels
    .filter(m => {
      if (m.deprecated) return false;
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
      if (key === 'aws' || key === 'gcp' || key === 'azure') {
        const va = cspMetric(a[key], state.openBestBy) ?? Infinity;
        const vb = cspMetric(b[key], state.openBestBy) ?? Infinity;
        return sign * (va - vb);
      }
      if (key === 'best') return sign * (bestVal(a) - bestVal(b));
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
      <td class="card-header-cell">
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
    const active = t === tab;
    document.getElementById(`tab-${t}`)?.classList.toggle('active', active);
    const btn = document.getElementById(`tab-btn-${t}`);
    if (btn) {
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    }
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

  // Auto context is disabled in Raw Total mode to prevent miscalculation
  const autoBtn = document.getElementById('ctx-auto');
  if (autoBtn) {
    autoBtn.disabled = !isReq;
    autoBtn.style.opacity = isReq ? '' : '0.4';
    autoBtn.title = isReq ? '' : 'Raw Total 모드에서는 Short 또는 Long을 직접 선택하세요.';
  }

  document.getElementById('input-tokens').value = state.inputTokens;
  document.getElementById('output-tokens').value = state.outputTokens;
  document.getElementById('request-count').value = state.requestCount;
  document.getElementById('cache-hit-rate').value = state.cacheHitRate;
  document.getElementById('calc-search').value = state.calcQuery;

  document.querySelectorAll('.vol-btn').forEach(btn => {
    const active = parseInt(btn.dataset.vol, 10) === state.requestCount;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  ['short', 'auto', 'long'].forEach(m => {
    const btn = document.getElementById(`ctx-${m}`);
    if (btn) {
      const active = state.contextMode === m;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    }
  });

  document.getElementById('bar-scale-linear').classList.toggle('active', state.barScale === 'linear');
  document.getElementById('bar-scale-log').classList.toggle('active', state.barScale === 'log');

  document.querySelectorAll('.chip[data-provider]').forEach(chip => {
    const on = state.activeProviders.has(chip.dataset.provider);
    chip.classList.toggle('chip-off', !on);
    chip.setAttribute('aria-pressed', String(on));
  });
  document.querySelectorAll('.chip[data-family]').forEach(chip => {
    const on = state.activeFamilies.has(chip.dataset.family);
    chip.classList.toggle('chip-off', !on);
    chip.setAttribute('aria-pressed', String(on));
  });
}

function syncOtherTabControls() {
  document.getElementById('prices-search').value = state.priceQuery;
  document.querySelectorAll('.chip[data-price-provider]').forEach(c => {
    const on = state.priceProviders.has(c.dataset.priceProvider);
    c.classList.toggle('chip-off', !on);
    c.setAttribute('aria-pressed', String(on));
  });
  const longBtn = document.getElementById('prices-long-toggle');
  longBtn.classList.toggle('chip-off', !state.priceShowLong);
  longBtn.classList.toggle('chip-toggle-active', state.priceShowLong);
  longBtn.setAttribute('aria-pressed', String(state.priceShowLong));

  document.getElementById('open-search').value = state.openQuery;
  document.querySelectorAll('.chip[data-open-family]').forEach(c => {
    const on = state.openFamilies.has(c.dataset.openFamily);
    c.classList.toggle('chip-off', !on);
    c.setAttribute('aria-pressed', String(on));
  });
  document.querySelectorAll('.ctx-btn[data-best-by]').forEach(b => {
    const active = b.dataset.bestBy === state.openBestBy;
    b.classList.toggle('active', active);
    b.setAttribute('aria-pressed', String(active));
  });
  const multiBtn = document.getElementById('multi-csp-toggle');
  multiBtn.classList.toggle('chip-off', !state.openMultiCspOnly);
  multiBtn.classList.toggle('chip-toggle-active', state.openMultiCspOnly);
  multiBtn.setAttribute('aria-pressed', String(state.openMultiCspOnly));
}

function resetCalculator() {
  state.inputMode = 'req';
  state.inputTokens = 12_000;
  state.outputTokens = 1_000;
  state.requestCount = 10_000;
  state.cacheHitRate = 0;
  state.contextMode = 'auto';
  state.barScale = 'linear';
  state.calcSort = { key: 'total', dir: 'asc' };
  state.pinnedIds.clear();
  state.activeProviders = new Set(DEFAULT_DIRECT_PROVIDERS);
  state.manualCsps.clear();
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
    e.currentTarget.setAttribute('aria-expanded', String(!collapsed));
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
      document.querySelectorAll('.vol-btn').forEach(btn => {
        const active = parseInt(btn.dataset.vol, 10) === val;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-pressed', String(active));
      });
      renderCalculator();
    }
  });

  document.getElementById('cache-hit-rate').addEventListener('input', e => {
    const val = parseInt(e.target.value, 10);
    if (!Number.isNaN(val) && val >= 0 && val <= 90) {
      state.cacheHitRate = val;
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
      if (mode === 'auto' && state.inputMode === 'raw') return;
      state.contextMode = mode;
      syncCalcControls();
      renderCalculator();
    });
  });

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

  // Sortable headers helper (click + Enter/Space keyboard support)
  function bindSortable(selector, onTrigger) {
    document.querySelectorAll(selector).forEach(th => {
      th.addEventListener('click', () => onTrigger(th));
      th.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onTrigger(th);
        }
      });
    });
  }

  bindSortable('th[data-calc-sort]', th => {
    const key = th.dataset.calcSort;
    if (state.calcSort.key === key) {
      state.calcSort.dir = state.calcSort.dir === 'asc' ? 'desc' : 'asc';
    } else {
      state.calcSort = { key, dir: 'asc' };
    }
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
        if (state.activeProviders.size > 1) {
          state.activeProviders.delete(p);
          state.manualCsps.delete(p);
        }
      } else {
        state.activeProviders.add(p);
        if (CSP_PROVIDERS.includes(p)) state.manualCsps.add(p);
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
        // Preserve manually selected CSPs and never leave activeProviders empty
        CSP_PROVIDERS.forEach(p => {
          if (!state.manualCsps.has(p) && state.activeProviders.size > 1) {
            state.activeProviders.delete(p);
          }
        });
      }
      syncCalcControls();
      renderCalculator();
    });
  });

  // API Pricing controls
  document.getElementById('prices-search').addEventListener('input', e => {
    state.priceQuery = e.target.value;
    renderPriceScatter();
    renderPriceTable();
    writeUrlState();
  });

  bindSortable('th[data-price-sort]', th => {
    const key = th.dataset.priceSort;
    if (key === 'default') {
      state.priceSort = { key: 'default', dir: 'asc' };
    } else if (state.priceSort.key === key) {
      state.priceSort.dir = state.priceSort.dir === 'asc' ? 'desc' : 'asc';
    } else {
      state.priceSort = { key, dir: 'asc' };
    }
    renderPriceTable();
    writeUrlState();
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
      syncOtherTabControls();
      renderPriceScatter();
      renderPriceTable();
      writeUrlState();
    });
  });

  document.getElementById('prices-long-toggle').addEventListener('click', () => {
    state.priceShowLong = !state.priceShowLong;
    syncOtherTabControls();
    renderPriceScatter();
    renderPriceTable();
    writeUrlState();
  });

  document.getElementById('shutdown-banner-btn').addEventListener('click', () => {
    state.priceImminentOnly = !state.priceImminentOnly;
    renderPriceScatter();
    renderPriceTable();
  });

  // Open Models controls
  document.getElementById('open-search').addEventListener('input', e => {
    state.openQuery = e.target.value;
    renderOpenModelsMatrix();
    writeUrlState();
  });

  bindSortable('th[data-open-sort]', th => {
    const key = th.dataset.openSort;
    if (key === 'default') {
      state.openSort = { key: 'default', dir: 'asc' };
    } else if (state.openSort.key === key) {
      state.openSort.dir = state.openSort.dir === 'asc' ? 'desc' : 'asc';
    } else {
      state.openSort = { key, dir: 'asc' };
    }
    renderOpenModelsMatrix();
    writeUrlState();
  });

  document.querySelectorAll('.chip[data-open-family]').forEach(chip => {
    chip.addEventListener('click', () => {
      const f = chip.dataset.openFamily;
      if (state.openFamilies.has(f)) {
        if (state.openFamilies.size > 1) state.openFamilies.delete(f);
      } else {
        state.openFamilies.add(f);
      }
      syncOtherTabControls();
      renderOpenModelsMatrix();
      writeUrlState();
    });
  });

  document.querySelectorAll('.ctx-btn[data-best-by]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.openBestBy = btn.dataset.bestBy;
      syncOtherTabControls();
      renderOpenModelsMatrix();
      writeUrlState();
    });
  });

  document.getElementById('multi-csp-toggle').addEventListener('click', () => {
    state.openMultiCspOnly = !state.openMultiCspOnly;
    syncOtherTabControls();
    renderOpenModelsMatrix();
    writeUrlState();
  });
}

// ── Init ──

async function init() {
  readUrlState();
  syncThemeButton();
  bindEvents();
  syncCalcControls();
  syncOtherTabControls();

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
      const openBadge = document.getElementById('open-last-updated');
      if (openBadge && openData.last_updated) {
        openBadge.textContent = 'Open Data: ' + openData.last_updated.slice(0, 10);
      }
      state.openModels = openData.models.filter(m => !m.deprecated);
      state.openModelsNormalized = [];
      for (const m of state.openModels) {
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
