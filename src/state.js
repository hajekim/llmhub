import {
  CSP_PROVIDERS,
  DEFAULT_DIRECT_PROVIDERS,
  MAX_PINNED,
  OPEN_FAMILY_LABELS,
  OPEN_FAMILY_ORDER,
  PROVIDER_LABELS,
  TAB_ORDER,
} from './constants.js';

export function createInitialState() {
  return {
    activeTab: 'calculator',
    models: [],
    openModels: [],
    openModelsNormalized: [],
    openDataDate: null,
    openDataAgeDays: null,

    // Calculator state
    inputMode: 'req', // 'req' | 'raw'
    inputTokens: 12_000,
    outputTokens: 1_000,
    requestCount: 10_000,
    cacheHitRate: 0, // 0..90 (%)
    batchMode: false,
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
    scatterScale: 'logarithmic',

    // Open Models tab state
    openFamilies: new Set(OPEN_FAMILY_ORDER),
    openQuery: '',
    openBestBy: 'blended', // 'blended' | 'input' | 'output'
    openMultiCspOnly: false,
    openSort: { key: 'default', dir: 'asc' },
  };
}

export function applySearchParamsToState(state, searchStr) {
  const p = new URLSearchParams(searchStr);
  const view = p.get('view');
  if (TAB_ORDER.includes(view)) state.activeTab = view;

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
  if (p.get('batch') === '1') state.batchMode = true;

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
    if (state.activeFamilies.size > 0 && !p.has('p')) {
      CSP_PROVIDERS.forEach(c => state.activeProviders.add(c));
    }
  }
  if (p.has('q')) state.calcQuery = p.get('q') || '';
  if (p.has('pin')) {
    p.get('pin').split(',').filter(Boolean).slice(0, MAX_PINNED).forEach(id => state.pinnedIds.add(id));
  }

  if (p.has('pp')) {
    const validP = p.get('pp').split(',').filter(v => DEFAULT_DIRECT_PROVIDERS.includes(v));
    if (validP.length) state.priceProviders = new Set(validP);
  }
  if (p.get('plong') === '1') state.priceShowLong = true;
  if (p.get('imminent') === '1') state.priceImminentOnly = true;
  const sscale = p.get('sscale');
  if (sscale === 'linear' || sscale === 'logarithmic') state.scatterScale = sscale;
  if (p.has('pq')) state.priceQuery = p.get('pq') || '';
  if (p.has('psort')) {
    const [sk, sd] = p.get('psort').split(':');
    if (['input', 'output', 'cache', 'blended'].includes(sk) && (sd === 'asc' || sd === 'desc')) {
      state.priceSort = { key: sk, dir: sd };
    }
  }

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

export function serializeStateToQuery(state) {
  const p = new URLSearchParams();
  if (state.activeTab !== 'calculator') p.set('view', state.activeTab);

  if (state.activeTab === 'calculator') {
    if (state.inputMode !== 'req') p.set('mode', state.inputMode);
    if (state.inputTokens !== 12_000) p.set('in', String(state.inputTokens));
    if (state.outputTokens !== 1_000) p.set('out', String(state.outputTokens));
    if (state.inputMode === 'req' && state.requestCount !== 10_000) p.set('req', String(state.requestCount));
    if (state.cacheHitRate > 0) p.set('cache', String(state.cacheHitRate));
    if (state.batchMode) p.set('batch', '1');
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
    if (state.priceImminentOnly) p.set('imminent', '1');
    if (state.scatterScale !== 'logarithmic') p.set('sscale', state.scatterScale);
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

  return p.toString();
}
