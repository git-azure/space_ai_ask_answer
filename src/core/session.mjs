// @spec ARCH-03, API-04, FUNC-03, SCHEMA-05
import { INTENT_TYPES } from './schema.mjs';
import { buildSynonymMap, extractSubstantivePhrases, tokenize } from './tokenizer.mjs';

const ACTION_INTENT_REGEX =
  /(?:怎么|如何|在哪|哪里|哪儿|点不了|不能点|无法点击|不可用|禁用|灰置|启用|能用|解锁|按钮|表单|下拉|筛选|过滤|导出|下载|提交|申请|创建|新建|回滚|推送|督办|催办|起草|操作|步骤|条件|点击|触发|填写)/;

const CONTENT_INTENT_REGEX =
  /(?:是什么|是多少|多少|有哪些|规定|规范|窗口|时间|sla|指标|响应|恢复|可用性|配额|上限|清单|留存|多少天|审批|要求|说明|原则|故障|罚款|赔付|口径|绩效|兑现|流转|流程|环节|场景|任务包|奖金|扣分|隐私|边界|摘要)/i;

const PRONOUN_ANAPHORA_REGEX =
  /(?:它|它们|这个按钮|这个功能|这个操作|该按钮|该功能|该操作|其中|这个|那个|上面|刚才|前面)/;

const ELLIPSIS_CUE_REGEX =
  /(?:前要检查什么|具体怎么|怎么用|在哪|需要什么条件|为什么点不了|为什么现在点不了|现在能用|能用了吗|还能|还需要)/;

const CONTINUATION_CUE_REGEX = /^(?:那|那么|那如果|如果|还有|另外|顺便|接着)/;

const ORDINAL_INDEX_MAP = new Map([
  ['1', 0], ['一', 0], ['第1', 0], ['第一', 0], ['第一个', 0], ['第1个', 0],
  ['2', 1], ['二', 1], ['第2', 1], ['第二', 1], ['第二个', 1], ['第2个', 1],
  ['3', 2], ['三', 2], ['第3', 2], ['第三', 2], ['第三个', 2], ['第3个', 2],
  ['4', 3], ['四', 3], ['第4', 3], ['第四', 3], ['第四个', 3], ['第4个', 3]
]);

export class SessionManager {
  constructor(config = {}, sessionId = null) {
    this.config = config;
    this.sessionId = sessionId || `sess_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    this.storageKey = `space_ai_session_${this.sessionId}`;
    this.turns = [];
    this.memory = {
      activeTopics: [],
      activeAction: null,
      lastCitedChunkIds: [],
      lastIntent: null,
      pendingClarification: []
    };
    this._restoreFromStorage();
  }

  _getStorage() {
    const mode = this.config.session?.persistStorage || 'none';
    if (mode !== 'sessionStorage') return null;
    try {
      if (typeof globalThis !== 'undefined' && globalThis.sessionStorage) {
        return globalThis.sessionStorage;
      }
    } catch {
      return null;
    }
    return null;
  }

  _persistToStorage() {
    const storage = this._getStorage();
    if (!storage) return;
    try {
      storage.setItem(
        this.storageKey,
        JSON.stringify({
          sessionId: this.sessionId,
          turns: this.turns,
          memory: this.memory
        })
      );
    } catch {
      // Ignore quota/storage restrictions safely
    }
  }

  _restoreFromStorage() {
    const storage = this._getStorage();
    if (!storage) return;
    try {
      const raw = storage.getItem(this.storageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.turns)) this.turns = parsed.turns;
      if (parsed.memory && typeof parsed.memory === 'object') {
        this.memory = {
          activeTopics: Array.isArray(parsed.memory.activeTopics) ? parsed.memory.activeTopics : [],
          activeAction: parsed.memory.activeAction || null,
          lastCitedChunkIds: Array.isArray(parsed.memory.lastCitedChunkIds) ? parsed.memory.lastCitedChunkIds : [],
          lastIntent: parsed.memory.lastIntent || null,
          pendingClarification: Array.isArray(parsed.memory.pendingClarification) ? parsed.memory.pendingClarification : []
        };
      }
    } catch {
      // Ignore corrupt session storage
    }
  }

  classifyIntent(query, snapshot = null, memory = this.memory) {
    const q = String(query || '').trim();
    if (memory?.pendingClarification?.length > 0 && this._matchClarificationChoice(q, memory.pendingClarification)) {
      return INTENT_TYPES.FOLLOWUP_CLARIFY;
    }

    const hasActionCue = ACTION_INTENT_REGEX.test(q);
    const hasContentCue = CONTENT_INTENT_REGEX.test(q);

    if (hasActionCue && hasContentCue) return INTENT_TYPES.HYBRID;
    if (hasActionCue) return INTENT_TYPES.ACTION_GUIDE;
    if (hasContentCue) return INTENT_TYPES.CONTENT_QA;

    // Inherit action intent if clearly continuing an action thread with anaphora or subjectless ellipsis
    if (
      (PRONOUN_ANAPHORA_REGEX.test(q) || ELLIPSIS_CUE_REGEX.test(q)) &&
      memory?.activeAction &&
      memory?.lastIntent === INTENT_TYPES.ACTION_GUIDE
    ) {
      return INTENT_TYPES.ACTION_GUIDE;
    }

    return INTENT_TYPES.CONTENT_QA;
  }

  _matchClarificationChoice(query, options = []) {
    const clean = query.trim().toLowerCase();
    if (ORDINAL_INDEX_MAP.has(clean)) {
      const idx = ORDINAL_INDEX_MAP.get(clean);
      return options[idx] || null;
    }
    for (const opt of options) {
      const labelLower = String(opt.label || '').toLowerCase();
      if (labelLower && (clean === labelLower || labelLower.includes(clean) || clean.includes(labelLower))) {
        return opt;
      }
    }
    return null;
  }

  _queryHasIndependentPageEntity(query, snapshot) {
    if (!snapshot) return false;
    const synonymMap = buildSynonymMap(this.config.synonyms, snapshot?.pageMeta?.glossary || {});
    const phrases = extractSubstantivePhrases(query, [], synonymMap);
    if (phrases.length === 0) return false;

    const allDocsText = [
      ...(snapshot.chunks || []).map((c) => `${c.title} ${c.text}`),
      ...(snapshot.actions || []).map((a) => `${a.label} ${a.description}`)
    ]
      .join(' ')
      .toLowerCase();

    const docToks = new Set(tokenize(allDocsText, { synonymMap, expandSynonyms: true }));
    for (const p of phrases) {
      const toks = p.tokens.filter((t) => !t.startsWith('syn:'));
      const hits = toks.filter((t) => docToks.has(t));
      if (toks.length > 0 && hits.length / toks.length >= 0.5) {
        return true;
      }
    }
    return false;
  }

  rewriteQuery(rawQuery, snapshot = null) {
    const originalQuery = String(rawQuery || '').trim();
    const enableRewrite = this.config.session?.enableQueryRewrite !== false;

    if (!enableRewrite || this.turns.length === 0) {
      return {
        originalQuery,
        rewrittenQuery: originalQuery,
        isFollowUp: false,
        topicShifted: false,
        resolvedEntity: null
      };
    }

    // 1. Pending clarification selection
    if (this.memory.pendingClarification?.length > 0) {
      const matched = this._matchClarificationChoice(originalQuery, this.memory.pendingClarification);
      if (matched) {
        return {
          originalQuery,
          rewrittenQuery: matched.query || `请详细介绍「${matched.label}」`,
          isFollowUp: true,
          topicShifted: false,
          resolvedEntity: matched.label,
          clarificationSelected: matched
        };
      }
    }

    const hasPronoun = PRONOUN_ANAPHORA_REGEX.test(originalQuery);
    const hasEllipsisCue = ELLIPSIS_CUE_REGEX.test(originalQuery);
    const hasContinuationCue = CONTINUATION_CUE_REGEX.test(originalQuery);
    const hasIndependentEntity = this._queryHasIndependentPageEntity(originalQuery, snapshot);

    // 2. Pronoun anaphora OR subjectless ellipsis without naming a new entity
    if ((hasPronoun || (hasEllipsisCue && !hasIndependentEntity)) && (this.memory.activeAction || this.memory.activeTopics.length > 0)) {
      const anchorLabels = [];
      if (this.memory.activeAction?.label) anchorLabels.push(this.memory.activeAction.label);
      if (this.memory.activeTopics.length > 0) anchorLabels.push(this.memory.activeTopics[0]);
      const contextPrefix = [...new Set(anchorLabels)].join(' ');
      return {
        originalQuery,
        rewrittenQuery: `${contextPrefix} ${originalQuery}`,
        isFollowUp: true,
        topicShifted: false,
        resolvedEntity: anchorLabels[0] || null
      };
    }

    // 3. Conversational continuation that names a specific target on the page (e.g. "那如果发布失败怎么回滚？")
    if (hasContinuationCue && hasIndependentEntity) {
      return {
        originalQuery,
        rewrittenQuery: originalQuery,
        isFollowUp: true,
        topicShifted: false,
        resolvedEntity: null
      };
    }

    // 4. Short elliptical follow-up with no independent entity and no new substantive topic
    const hasNewSubstantive = extractSubstantivePhrases(originalQuery, [], null).length > 0;
    if ((hasContinuationCue || (originalQuery.length <= 6 && !hasNewSubstantive)) && !hasIndependentEntity && (this.memory.activeTopics.length > 0 || this.memory.activeAction)) {
      const anchor = this.memory.activeAction?.label || this.memory.activeTopics[0];
      return {
        originalQuery,
        rewrittenQuery: `${anchor} ${originalQuery}`,
        isFollowUp: true,
        topicShifted: false,
        resolvedEntity: anchor
      };
    }

    // 5. Explicit new topic shift
    return {
      originalQuery,
      rewrittenQuery: originalQuery,
      isFollowUp: false,
      topicShifted: true,
      resolvedEntity: null
    };
  }

  appendTurn(turnRecord, contextHints = {}) {
    this.turns.push(turnRecord);
    const maxTurns = this.config.session?.maxHistoryTurns || 6;
    while (this.turns.length > maxTurns) {
      this.turns.shift();
    }

    this.memory.lastIntent = turnRecord.intent;

    if (turnRecord.clarificationOptions && turnRecord.clarificationOptions.length > 0) {
      this.memory.pendingClarification = turnRecord.clarificationOptions.map((c) => ({ ...c }));
    } else {
      this.memory.pendingClarification = [];
    }

    const citedChunkIds = (turnRecord.citations || [])
      .filter((c) => c.sourceType === 'chunk')
      .map((c) => c.sourceId);
    if (citedChunkIds.length > 0) {
      this.memory.lastCitedChunkIds = citedChunkIds;
    }

    const topicCandidates = [];
    for (const cit of turnRecord.citations || []) {
      if (cit.title) topicCandidates.push(cit.title);
    }
    if (Array.isArray(contextHints.topChunkTitles)) {
      topicCandidates.push(...contextHints.topChunkTitles);
    }
    if (topicCandidates.length > 0) {
      this.memory.activeTopics = [...new Set(topicCandidates)].slice(0, 3);
    }

    if (contextHints.primaryAction) {
      this.memory.activeAction = {
        id: contextHints.primaryAction.id,
        label: contextHints.primaryAction.label
      };
    } else if (turnRecord.actionSteps && turnRecord.actionSteps.length > 0) {
      const firstAction = turnRecord.actionSteps[0];
      this.memory.activeAction = {
        id: firstAction.actionId,
        label: firstAction.label
      };
    }

    this._persistToStorage();
  }

  getHistory(limit = null) {
    if (!limit || limit >= this.turns.length) return [...this.turns];
    return this.turns.slice(this.turns.length - limit);
  }

  reset() {
    this.turns = [];
    this.memory = {
      activeTopics: [],
      activeAction: null,
      lastCitedChunkIds: [],
      lastIntent: null,
      pendingClarification: []
    };
    const storage = this._getStorage();
    if (storage) {
      try {
        storage.removeItem(this.storageKey);
      } catch {
        // ignore
      }
    }
  }
}
