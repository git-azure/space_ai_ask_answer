// @spec SCHEMA-01, SCHEMA-02, SCHEMA-03, SCHEMA-04, SCHEMA-05

export const SCHEMA_VERSION = '1.0.0';

export const CHUNK_TYPES = Object.freeze({
  HEADING_SECTION: 'heading_section',
  PARAGRAPH: 'paragraph',
  LIST: 'list',
  TABLE: 'table',
  FAQ: 'faq',
  CALLOUT: 'callout',
  FORM_DESCRIPTION: 'form_description',
  CUSTOM: 'custom'
});

export const ACTION_TYPES = Object.freeze({
  BUTTON: 'button',
  LINK: 'link',
  FORM: 'form',
  INPUT: 'input',
  SELECT: 'select',
  FILTER: 'filter',
  TAB: 'tab',
  ACCORDION: 'accordion',
  MODAL_TRIGGER: 'modal_trigger',
  CUSTOM: 'custom'
});

export const SAFETY_LEVELS = Object.freeze({
  READ_ONLY: 'read_only',
  NAVIGATION: 'navigation',
  MUTATING: 'mutating',
  DESTRUCTIVE: 'destructive'
});

export const EVIDENCE_STATUS = Object.freeze({
  SUFFICIENT: 'SUFFICIENT',
  INSUFFICIENT_EVIDENCE: 'INSUFFICIENT_EVIDENCE',
  AMBIGUOUS: 'AMBIGUOUS',
  NO_RESULT: 'NO_RESULT',
  OUT_OF_SCOPE: 'OUT_OF_SCOPE'
});

export const INTENT_TYPES = Object.freeze({
  CONTENT_QA: 'CONTENT_QA',
  ACTION_GUIDE: 'ACTION_GUIDE',
  HYBRID: 'HYBRID',
  FOLLOWUP_CLARIFY: 'FOLLOWUP_CLARIFY',
  OUT_OF_SCOPE: 'OUT_OF_SCOPE'
});

export const DEGRADATION_LEVELS = Object.freeze({
  L0: 'L0',
  L1: 'L1',
  L2: 'L2',
  L3: 'L3'
});

export function createAnchor(input = {}) {
  const quote = input.textQuote || {};
  return {
    anchorId: input.anchorId || null,
    cssSelector: input.cssSelector || null,
    textQuote: {
      exact: typeof quote.exact === 'string' ? quote.exact : '',
      prefix: typeof quote.prefix === 'string' ? quote.prefix : '',
      suffix: typeof quote.suffix === 'string' ? quote.suffix : ''
    },
    containerTabId: input.containerTabId || null,
    collapsibleId: input.collapsibleId || null
  };
}

export function createContentChunk(input = {}) {
  return {
    id: String(input.id || ''),
    title: String(input.title || ''),
    headingPath: Array.isArray(input.headingPath) ? input.headingPath.map(String) : [],
    chunkType: input.chunkType || CHUNK_TYPES.PARAGRAPH,
    text: String(input.text || ''),
    keywords: Array.isArray(input.keywords) ? input.keywords.map(String) : [],
    structuredData: input.structuredData ?? null,
    anchor: createAnchor(input.anchor),
    sourceOrder: Number.isFinite(input.sourceOrder) ? input.sourceOrder : 0,
    extensions: input.extensions && typeof input.extensions === 'object' ? { ...input.extensions } : {}
  };
}

export function createActionDescriptor(input = {}) {
  const state = input.currentState || {};
  return {
    id: String(input.id || ''),
    actionType: input.actionType || ACTION_TYPES.BUTTON,
    label: String(input.label || ''),
    description: String(input.description || ''),
    preconditions: Array.isArray(input.preconditions) ? input.preconditions.map(String) : [],
    parameters: Array.isArray(input.parameters) ? input.parameters.map((p) => ({
      name: String(p.name || ''),
      label: String(p.label || p.name || ''),
      type: String(p.type || 'string'),
      required: Boolean(p.required),
      options: Array.isArray(p.options) ? p.options.map(String) : undefined
    })) : [],
    effects: String(input.effects || ''),
    safetyLevel: input.safetyLevel || SAFETY_LEVELS.READ_ONLY,
    relatedChunkIds: Array.isArray(input.relatedChunkIds) ? input.relatedChunkIds.map(String) : [],
    currentState: {
      disabled: Boolean(state.disabled),
      value: state.value !== undefined ? state.value : null,
      checked: typeof state.checked === 'boolean' ? state.checked : undefined,
      required: typeof state.required === 'boolean' ? state.required : undefined,
      visible: state.visible !== undefined ? Boolean(state.visible) : true,
      stateReason: state.stateReason ? String(state.stateReason) : null
    },
    anchor: createAnchor(input.anchor),
    extensions: input.extensions && typeof input.extensions === 'object' ? { ...input.extensions } : {}
  };
}

export function createKnowledgeSnapshot(input = {}) {
  const pageMeta = input.pageMeta || {};
  return {
    schemaVersion: SCHEMA_VERSION,
    pageId: String(input.pageId || 'default-page'),
    url: String(input.url || ''),
    title: String(input.title || ''),
    extractedAt: input.extractedAt || new Date().toISOString(),
    contentHash: String(input.contentHash || ''),
    pageMeta: {
      description: String(pageMeta.description || ''),
      topHeadings: Array.isArray(pageMeta.topHeadings) ? pageMeta.topHeadings.map(String) : [],
      tabCount: Number(pageMeta.tabCount || 0),
      chunkCount: Number(pageMeta.chunkCount || (input.chunks ? input.chunks.length : 0)),
      actionCount: Number(pageMeta.actionCount || (input.actions ? input.actions.length : 0)),
      glossary: pageMeta.glossary && typeof pageMeta.glossary === 'object' ? { ...pageMeta.glossary } : {},
      securityFindings: Array.isArray(pageMeta.securityFindings) ? [...pageMeta.securityFindings] : []
    },
    chunks: Array.isArray(input.chunks) ? input.chunks.map(createContentChunk) : [],
    actions: Array.isArray(input.actions) ? input.actions.map(createActionDescriptor) : [],
    extensions: input.extensions && typeof input.extensions === 'object' ? { ...input.extensions } : {}
  };
}

export function createCitationRef(input = {}) {
  return {
    refIndex: Number(input.refIndex || 1),
    sourceType: input.sourceType === 'action' ? 'action' : 'chunk',
    sourceId: String(input.sourceId || ''),
    title: String(input.title || ''),
    snippet: String(input.snippet || ''),
    score: Number.isFinite(input.score) ? Number(input.score.toFixed(4)) : 0,
    anchor: createAnchor(input.anchor)
  };
}

export function createTurnRecord(input = {}) {
  return {
    turnId: String(input.turnId || `turn_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`),
    timestamp: input.timestamp || new Date().toISOString(),
    userQuery: String(input.userQuery || ''),
    rewrittenQuery: String(input.rewrittenQuery || input.userQuery || ''),
    intent: input.intent || INTENT_TYPES.CONTENT_QA,
    evidenceStatus: input.evidenceStatus || EVIDENCE_STATUS.SUFFICIENT,
    degradationLevel: input.degradationLevel || DEGRADATION_LEVELS.L0,
    answerMarkdown: String(input.answerMarkdown || ''),
    citations: Array.isArray(input.citations) ? input.citations.map(createCitationRef) : [],
    actionSteps: Array.isArray(input.actionSteps) ? input.actionSteps : [],
    clarificationOptions: Array.isArray(input.clarificationOptions) ? input.clarificationOptions : [],
    followUpSuggestions: Array.isArray(input.followUpSuggestions) ? input.followUpSuggestions.map(String) : [],
    fallbackInfo: input.fallbackInfo || null,
    diagnostics: input.diagnostics || {},
    durationMs: Number(input.durationMs || 0)
  };
}

export function validateSnapshot(snapshot) {
  const errors = [];
  if (!snapshot || typeof snapshot !== 'object') {
    return { valid: false, errors: ['Snapshot must be a non-null object.'] };
  }
  if (!snapshot.pageId) errors.push('Missing snapshot.pageId');
  if (!Array.isArray(snapshot.chunks)) errors.push('snapshot.chunks must be an array');
  if (!Array.isArray(snapshot.actions)) errors.push('snapshot.actions must be an array');
  if (Array.isArray(snapshot.chunks)) {
    for (const chunk of snapshot.chunks) {
      if (!chunk.id) errors.push('Chunk missing id');
      if (!chunk.anchor || (!chunk.anchor.anchorId && !chunk.anchor.cssSelector && !chunk.anchor.textQuote?.exact)) {
        errors.push(`Chunk ${chunk.id || '(unknown)'} missing valid anchor`);
      }
    }
  }
  if (Array.isArray(snapshot.actions)) {
    for (const action of snapshot.actions) {
      if (!action.id) errors.push('Action missing id');
      if (!action.label) errors.push(`Action ${action.id || '(unknown)'} missing label`);
    }
  }
  return { valid: errors.length === 0, errors };
}
