export const STORAGE_THEME_KEY = 'llmhub-color-scheme';
export const MAX_PINNED = 4;
export const TAB_ORDER = ['calculator', 'prices', 'open-models'];

export const DEFAULT_DIRECT_PROVIDERS = ['anthropic', 'openai', 'google', 'xai'];
export const CSP_PROVIDERS = ['aws', 'gcp', 'azure'];
export const OPEN_FAMILY_ORDER = ['meta', 'mistral', 'deepseek', 'qwen', 'gemma', 'grok'];

export const PROVIDER_LABELS = {
  anthropic: 'Anthropic',
  openai: 'OpenAI',
  google: 'Google',
  xai: 'xAI',
  aws: 'AWS',
  gcp: 'GCP',
  azure: 'Azure',
};

export const OPEN_FAMILY_LABELS = {
  meta: 'Meta',
  mistral: 'Mistral',
  deepseek: 'DeepSeek',
  qwen: 'Qwen',
  gemma: 'Gemma',
  grok: 'Grok',
};

export const PROVIDER_CHART_COLORS = {
  anthropic: { bg: 'rgba(217,119,87,0.85)', border: '#d97757' },
  openai:    { bg: 'rgba(16,163,127,0.85)', border: '#10a37f' },
  google:    { bg: 'rgba(66,133,244,0.85)', border: '#4285f4' },
  xai:       { bg: 'rgba(148,163,184,0.85)', border: '#94a3b8' },
  aws:       { bg: 'rgba(255,153,0,0.85)',  border: '#ff9900' },
  gcp:       { bg: 'rgba(66,133,244,0.85)', border: '#4285f4' },
  azure:     { bg: 'rgba(0,120,212,0.85)',  border: '#0078d4' },
};
