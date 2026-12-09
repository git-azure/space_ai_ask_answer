// @spec ARCH-06, FALLBACK-01, FALLBACK-02, FALLBACK-03, FALLBACK-04, FALLBACK-05, FUNC-05
import { DEGRADATION_LEVELS, EVIDENCE_STATUS, INTENT_TYPES } from './schema.mjs';

export const ERROR_CODES = Object.freeze({
  ERR_INDEX_EMPTY: 'ERR_INDEX_EMPTY',
  ERR_RETRIEVAL_EMPTY: 'ERR_RETRIEVAL_EMPTY',
  ERR_EVIDENCE_INSUFFICIENT: 'ERR_EVIDENCE_INSUFFICIENT',
  ERR_QUERY_AMBIGUOUS: 'ERR_QUERY_AMBIGUOUS',
  ERR_MODEL_TIMEOUT: 'ERR_MODEL_TIMEOUT',
  ERR_MODEL_RATE_LIMIT: 'ERR_MODEL_RATE_LIMIT',
  ERR_MODEL_UNAVAILABLE: 'ERR_MODEL_UNAVAILABLE',
  ERR_CITATION_NOT_FOUND: 'ERR_CITATION_NOT_FOUND',
  ERR_CONTENT_BLOCKED: 'ERR_CONTENT_BLOCKED',
  ERR_INVALID_CONFIG: 'ERR_INVALID_CONFIG'
});

export const DEFAULT_COPYWRITING = Object.freeze({
  indexEmpty: '当前页面尚未提取到可问答的文本或功能索引，请点击「重新索引」或检查页面内容区域配置。',
  outOfScopePrefix: '当前页面内容中未检索到与该问题相关的依据，因此无法给出可靠回答。',
  outOfScopeGuide: '你可以围绕当前工作空间页面包含的以下主题或功能继续提问：',
  insufficientPrefix: '当前页面仅包含部分相关信息，尚不足以完整回答你的问题：',
  insufficientMissingLabel: '页面未涵盖或缺少以下依据：',
  ambiguousPrefix: '你的问题可能指向页面中的多个对象，请先确认你要了解哪一项：',
  modelDegradedNotice: '远端大模型响应异常或超时，已自动降级为「本地证据抽取引擎（L1）」继续为你提供基于原文的回答。',
  locateFailedNotice: '该引用对应的页面元素可能已被动态移除或折叠，当前无法精确定位，请尝试点击「重新索引」。',
  contentBlockedNotice: '检测到该问题涉及受保护的敏感字段或越权指令，已由安全策略拦截保护。'
});

function mergeCopywriting(customCopy = {}) {
  return { ...DEFAULT_COPYWRITING, ...(customCopy || {}) };
}

export function buildSuggestedTopicsFromSnapshot(snapshot, limit = 3) {
  const suggestions = [];
  const seen = new Set();

  for (const chunk of snapshot?.chunks || []) {
    if (!chunk.title || seen.has(chunk.title)) continue;
    seen.add(chunk.title);
    suggestions.push(`介绍一下「${chunk.title}」的具体规则`);
    if (suggestions.length >= Math.max(1, limit - 1)) break;
  }

  for (const action of snapshot?.actions || []) {
    if (action.actionType === 'tab') continue;
    if (!action.label || seen.has(action.label)) continue;
    seen.add(action.label);
    suggestions.push(`「${action.label}」如何使用？`);
    if (suggestions.length >= limit) break;
  }

  return suggestions.slice(0, limit);
}

export function buildOutOfScopePayload({ query, snapshot, copywriting = {}, reasonCode = ERROR_CODES.ERR_RETRIEVAL_EMPTY }) {
  const copy = mergeCopywriting(copywriting);
  const topics = buildSuggestedTopicsFromSnapshot(snapshot, 3);
  const lines = [
    copy.outOfScopePrefix,
    '',
    `- **问题**：${query}`,
    `- **说明**：该问题超出了当前静态页面「${snapshot?.title || '工作空间'}」所涵盖的内容与功能范围。`
  ];

  if (topics.length > 0) {
    lines.push('', copy.outOfScopeGuide);
    for (const topic of topics) {
      lines.push(`- ${topic}`);
    }
  }

  return {
    intent: INTENT_TYPES.OUT_OF_SCOPE,
    evidenceStatus: reasonCode === ERROR_CODES.ERR_INDEX_EMPTY ? EVIDENCE_STATUS.NO_RESULT : EVIDENCE_STATUS.OUT_OF_SCOPE,
    degradationLevel: reasonCode === ERROR_CODES.ERR_INDEX_EMPTY ? DEGRADATION_LEVELS.L3 : DEGRADATION_LEVELS.L2,
    answerMarkdown: lines.join('\n'),
    citations: [],
    actionSteps: [],
    clarificationOptions: [],
    followUpSuggestions: topics,
    fallbackInfo: {
      code: reasonCode,
      message: reasonCode === ERROR_CODES.ERR_INDEX_EMPTY ? copy.indexEmpty : copy.outOfScopePrefix
    }
  };
}

export function buildInsufficientEvidencePayload({
  query,
  partialSummary,
  missingFacets = [],
  citations = [],
  followUpSuggestions = [],
  copywriting = {}
}) {
  const copy = mergeCopywriting(copywriting);
  const lines = [copy.insufficientPrefix];

  if (partialSummary) {
    lines.push('', '**当前页面已查到的部分信息：**', partialSummary);
  }

  if (missingFacets.length > 0) {
    lines.push('', `**${copy.insufficientMissingLabel}**`);
    for (const facet of missingFacets) {
      lines.push(`- 未在当前页面中找到关于「${facet}」的说明或数据。`);
    }
  }

  lines.push('', '如需进一步确认，你可以补充更具体的页面章节名称，或确认是否只需要查看页面已列出的现有规则。');

  return {
    evidenceStatus: EVIDENCE_STATUS.INSUFFICIENT_EVIDENCE,
    degradationLevel: DEGRADATION_LEVELS.L0,
    answerMarkdown: lines.join('\n'),
    citations,
    actionSteps: [],
    clarificationOptions: [],
    followUpSuggestions: followUpSuggestions.length > 0
      ? followUpSuggestions
      : ['当前页面已有哪些相关规则？', '该页面还提供哪些关联操作？'],
    fallbackInfo: {
      code: ERROR_CODES.ERR_EVIDENCE_INSUFFICIENT,
      missingFacets
    }
  };
}

export function buildAmbiguityPayload({ query, candidates = [], copywriting = {} }) {
  const copy = mergeCopywriting(copywriting);
  const lines = [copy.ambiguousPrefix, ''];

  const options = candidates.slice(0, 4).map((cand, idx) => {
    const label = cand.label || cand.title || `候选项 ${idx + 1}`;
    const desc = cand.summary || cand.description || '';
    lines.push(`${idx + 1}. **${label}**${desc ? `：${desc}` : ''}`);
    return {
      id: cand.id,
      type: cand.type || 'chunk',
      label,
      query: cand.suggestedQuery || `请详细说明「${label}」`
    };
  });

  lines.push('', '请点击下方任意选项继续，或补充更具体的限定词。');

  return {
    intent: INTENT_TYPES.FOLLOWUP_CLARIFY,
    evidenceStatus: EVIDENCE_STATUS.AMBIGUOUS,
    degradationLevel: DEGRADATION_LEVELS.L0,
    answerMarkdown: lines.join('\n'),
    citations: [],
    actionSteps: [],
    clarificationOptions: options,
    followUpSuggestions: options.map((o) => o.query),
    fallbackInfo: {
      code: ERROR_CODES.ERR_QUERY_AMBIGUOUS,
      originalQuery: query,
      candidateCount: options.length
    }
  };
}

export function buildModelDegradedNotice(errorCode, copywriting = {}) {
  const copy = mergeCopywriting(copywriting);
  return {
    code: errorCode || ERROR_CODES.ERR_MODEL_UNAVAILABLE,
    degradationLevel: DEGRADATION_LEVELS.L1,
    message: copy.modelDegradedNotice
  };
}

export function buildLocateFailedNotice(errorCode = ERROR_CODES.ERR_CITATION_NOT_FOUND, copywriting = {}) {
  const copy = mergeCopywriting(copywriting);
  return {
    code: errorCode,
    message: copy.locateFailedNotice
  };
}
