// @spec CONFIG-01, FALLBACK-01

export const DEFAULT_CONFIG = Object.freeze({
  mountContainer: null,
  contentRootSelector: 'main, #workspace-content, body',
  ignoreSelectors: ['#space-ai-assistant-root', '[data-ai-ignore="true"]', 'script', 'style', 'noscript'],
  title: '空间 AI 助手',
  welcomeMessage: '你好！我是空间 AI 助手。你可以向我提问当前页面的内容规则，或询问按钮、表单、筛选器等功能的具体用法。',
  position: 'bottom-right',
  retrieval: {
    topKChunks: 5,
    topKActions: 4,
    minScore: 0.75,
    sufficiencyThreshold: 0.62,
    ambiguityMargin: 0.22,
    rrfK: 60
  },
  session: {
    maxHistoryTurns: 6,
    persistStorage: 'sessionStorage',
    enableQueryRewrite: true
  },
  model: {
    mode: 'local_grounded',
    endpoint: '',
    modelName: 'gpt-4o-mini',
    apiKey: '',
    timeoutMs: 12000,
    maxContextTokens: 4096,
    temperature: 0.2,
    useProxy: true,
    proxyPath: '/api/llm-proxy',
    simulateStreaming: false
  },
  locator: {
    highlightDurationMs: 3200,
    scrollBehavior: 'smooth',
    autoExpandHidden: true
  },
  security: {
    redactPII: true,
    redactSecrets: true,
    allowAutoExecuteActions: false,
    blockPromptInjection: true
  },
  synonyms: {},
  manifest: null,
  copywriting: {},
  onTelemetry: null,
  embeddingProvider: null,
  reindexDebounceMs: 400
});

function createConfigError(message) {
  const err = new Error(message);
  err.code = 'ERR_INVALID_CONFIG';
  return err;
}

function deepMerge(base, override) {
  const out = { ...base };
  for (const [key, val] of Object.entries(override || {})) {
    if (
      val !== null &&
      typeof val === 'object' &&
      !Array.isArray(val) &&
      typeof base[key] === 'object' &&
      base[key] !== null &&
      !Array.isArray(base[key]) &&
      typeof val !== 'function'
    ) {
      out[key] = deepMerge(base[key], val);
    } else if (val !== undefined) {
      out[key] = Array.isArray(val) ? [...val] : val;
    }
  }
  return out;
}

export function resolveConfig(userConfig = {}) {
  if (userConfig !== null && typeof userConfig !== 'object') {
    throw createConfigError('Config must be an object.');
  }

  const merged = deepMerge(DEFAULT_CONFIG, userConfig || {});

  if (
    userConfig?.model?.useProxy === undefined &&
    typeof globalThis !== 'undefined' &&
    typeof globalThis.location?.hostname === 'string' &&
    !['localhost', '127.0.0.1', ''].includes(globalThis.location.hostname)
  ) {
    merged.model.useProxy = false;
  }

  if (!['local_grounded', 'openai_compatible'].includes(merged.model.mode)) {
    throw createConfigError(`Unsupported model.mode: ${merged.model.mode}`);
  }
  if (!Number.isFinite(merged.retrieval.topKChunks) || merged.retrieval.topKChunks < 1) {
    throw createConfigError('retrieval.topKChunks must be >= 1');
  }
  if (!Number.isFinite(merged.retrieval.topKActions) || merged.retrieval.topKActions < 1) {
    throw createConfigError('retrieval.topKActions must be >= 1');
  }
  if (!Number.isFinite(merged.retrieval.minScore) || merged.retrieval.minScore < 0) {
    throw createConfigError('retrieval.minScore must be >= 0');
  }
  if (!Number.isFinite(merged.retrieval.sufficiencyThreshold) || merged.retrieval.sufficiencyThreshold <= 0 || merged.retrieval.sufficiencyThreshold > 1) {
    throw createConfigError('retrieval.sufficiencyThreshold must be in (0, 1]');
  }
  if (!Number.isFinite(merged.retrieval.ambiguityMargin) || merged.retrieval.ambiguityMargin < 0 || merged.retrieval.ambiguityMargin > 1) {
    throw createConfigError('retrieval.ambiguityMargin must be in [0, 1]');
  }
  if (!Number.isFinite(merged.session.maxHistoryTurns) || merged.session.maxHistoryTurns < 1) {
    throw createConfigError('session.maxHistoryTurns must be >= 1');
  }
  if (!Number.isFinite(merged.model.timeoutMs) || merged.model.timeoutMs < 100) {
    throw createConfigError('model.timeoutMs must be >= 100');
  }
  if (!Number.isFinite(merged.model.maxContextTokens) || merged.model.maxContextTokens < 512) {
    throw createConfigError('model.maxContextTokens must be >= 512');
  }
  if (!Number.isFinite(merged.locator.highlightDurationMs) || merged.locator.highlightDurationMs < 200) {
    throw createConfigError('locator.highlightDurationMs must be >= 200');
  }
  if (!['none', 'sessionStorage', 'memory'].includes(merged.session.persistStorage)) {
    throw createConfigError(`Unsupported session.persistStorage: ${merged.session.persistStorage}`);
  }

  return merged;
}
