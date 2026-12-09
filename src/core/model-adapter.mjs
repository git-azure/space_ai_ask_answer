// @spec ARCH-04, API-05, FUNC-01, FUNC-02, PROMPT-03, PROMPT-04, ARCH-06
import {
  DEGRADATION_LEVELS,
  EVIDENCE_STATUS,
  INTENT_TYPES,
  createCitationRef,
  createTurnRecord
} from './schema.mjs';
import {
  ERROR_CODES,
  buildAmbiguityPayload,
  buildInsufficientEvidencePayload,
  buildModelDegradedNotice,
  buildOutOfScopePayload,
  buildSuggestedTopicsFromSnapshot
} from './fallback.mjs';
import { assemblePromptContext } from './prompt-builder.mjs';
import { checkActionExecutionPermission } from './security.mjs';
import { TURN_STATES, TurnStateMachine, resolveDegradationLevel } from './state-machine.mjs';
import { buildSynonymMap, tokenize } from './tokenizer.mjs';
import { ASSISTANT_EVENTS } from '../sdk/event-bus.mjs';

export function verifyAndNormalizeCitations(answerMarkdown, citationCatalog = []) {
  const raw = String(answerMarkdown || '');
  const catalogByIndex = new Map(citationCatalog.map((c) => [c.refIndex, c]));
  const indexMap = new Map();
  const normalizedCitations = [];
  const removedInvalidRefs = [];

  const normalizedMarkdown = raw.replace(/\[(\d+)\]/g, (full, numStr) => {
    const origIdx = Number(numStr);
    const catalogEntry = catalogByIndex.get(origIdx);
    if (!catalogEntry) {
      removedInvalidRefs.push(origIdx);
      return '';
    }
    if (!indexMap.has(origIdx)) {
      const nextIdx = normalizedCitations.length + 1;
      indexMap.set(origIdx, nextIdx);
      normalizedCitations.push(
        createCitationRef({
          ...catalogEntry,
          refIndex: nextIdx
        })
      );
    }
    return `[${indexMap.get(origIdx)}]`;
  });

  return {
    markdown: normalizedMarkdown.replace(/[ \t]+\n/g, '\n').trim(),
    citations: normalizedCitations,
    removedInvalidRefs
  };
}

function splitChunkSentences(chunkText) {
  return String(chunkText || '')
    .split(/\n+/)
    .flatMap((line) => line.split(/(?<=[。！？；;])\s*/))
    .map((s) => s.trim())
    .filter((s) => s.length >= 4);
}

function isRedundantHeadingLine(line, title) {
  if (!title) return false;
  return line === title || (line.startsWith(title) && line.length <= title.length + 10);
}

function scoreLinesForQuery(query, chunk, synonymMap) {
  const qToks = new Set(tokenize(query, { synonymMap, expandSynonyms: true }));
  const lines = splitChunkSentences(chunk.text).filter((line) => !isRedundantHeadingLine(line, chunk.title));
  const hasFullSentences = lines.some((line) => line.length >= 16);

  const candidateLines = hasFullSentences
    ? lines.filter((line) => line.length >= 12 || /[\d：:|]/.test(line))
    : lines;

  const scored = (candidateLines.length > 0 ? candidateLines : lines).map((line, order) => {
    const lToks = tokenize(line, { synonymMap, expandSynonyms: true });
    let overlap = 0;
    for (const tok of lToks) {
      if (qToks.has(tok)) overlap += 1;
    }
    const bonus = /\d+|：|:|\|/.test(line) ? 0.35 : 0;
    return {
      line,
      order,
      score: overlap + bonus
    };
  });

  scored.sort((a, b) => b.score - a.score || a.order - b.order);
  const best = scored.filter((s) => s.score > 0.5).slice(0, 4);
  if (best.length === 0) {
    return (candidateLines.length > 0 ? candidateLines : lines).slice(0, 3);
  }
  best.sort((a, b) => a.order - b.order);
  return best.map((b) => b.line);
}

function buildActionStepModel(action, refIndex, securityPolicy) {
  const perm = checkActionExecutionPermission(action, securityPolicy);
  return {
    actionId: action.id,
    label: action.label,
    actionType: action.actionType,
    safetyLevel: action.safetyLevel,
    disabled: Boolean(action.currentState?.disabled),
    stateReason: action.currentState?.stateReason || null,
    preconditions: action.preconditions || [],
    parameters: action.parameters || [],
    effects: action.effects || '',
    canAutoExecute: perm.canAutoExecute,
    requiresConfirmation: perm.requiresConfirmation,
    permissionNote: perm.reason,
    refIndex,
    anchor: action.anchor
  };
}

export class LocalGroundedAdapter {
  constructor(config = {}) {
    this.config = config;
    this.name = 'local_grounded';
  }

  async generate({ query, rewriteInfo, intent, snapshot, retrieval, citationCatalog, onDelta }) {
    const synonymMap = buildSynonymMap(this.config.synonyms, snapshot?.pageMeta?.glossary || {});
    const assessment = retrieval.evidenceAssessment;
    const copywriting = this.config.copywriting || {};

    if (assessment.status === EVIDENCE_STATUS.NO_RESULT || assessment.status === EVIDENCE_STATUS.OUT_OF_SCOPE) {
      return buildOutOfScopePayload({
        query,
        snapshot,
        copywriting,
        reasonCode:
          (snapshot?.chunks?.length || 0) === 0 ? ERROR_CODES.ERR_INDEX_EMPTY : ERROR_CODES.ERR_RETRIEVAL_EMPTY
      });
    }

    if (assessment.status === EVIDENCE_STATUS.AMBIGUOUS) {
      return buildAmbiguityPayload({
        query,
        candidates: assessment.candidates,
        copywriting
      });
    }

    // Build lookup maps to find citation index quickly
    const chunkRefMap = new Map();
    const actionRefMap = new Map();
    for (const entry of citationCatalog) {
      if (entry.sourceType === 'chunk') chunkRefMap.set(entry.sourceId, entry.refIndex);
      if (entry.sourceType === 'action') actionRefMap.set(entry.sourceId, entry.refIndex);
    }

    if (assessment.status === EVIDENCE_STATUS.INSUFFICIENT_EVIDENCE) {
      const topChunk = retrieval.chunks[0];
      const topAction = retrieval.actions[0];
      let partialSummary = '';
      if (topChunk) {
        const refIdx = chunkRefMap.get(topChunk.id);
        const lines = scoreLinesForQuery(rewriteInfo?.rewrittenQuery || query, topChunk, synonymMap);
        partialSummary = `- **${topChunk.title}**：${lines.join('；')}${refIdx ? ` [${refIdx}]` : ''}`;
      } else if (topAction) {
        const refIdx = actionRefMap.get(topAction.id);
        partialSummary = `- **${topAction.label}**：${topAction.description || topAction.effects}${refIdx ? ` [${refIdx}]` : ''}`;
      }

      const verified = verifyAndNormalizeCitations(partialSummary, citationCatalog);
      const payload = buildInsufficientEvidencePayload({
        query,
        partialSummary: verified.markdown,
        missingFacets: assessment.missingFacets,
        citations: verified.citations,
        copywriting
      });
      payload.intent = intent;
      return payload;
    }

    // SUFFICIENT path
    const effectiveQuery = rewriteInfo?.rewrittenQuery || query;
    const lines = [];
    const actionSteps = [];
    const topAction = retrieval.actions[0];
    const topChunks = retrieval.chunks.slice(0, 2);

    const chunkDominatesHybrid =
      intent === INTENT_TYPES.HYBRID &&
      topChunks[0] &&
      (!topAction || topChunks[0]._score > topAction._score * 1.15);

    const includeActionGuidance =
      (intent === INTENT_TYPES.ACTION_GUIDE || (intent === INTENT_TYPES.HYBRID && !chunkDominatesHybrid)) &&
      Boolean(topAction);

    if (includeActionGuidance) {
      const actionRef = actionRefMap.get(topAction.id);
      const stepModel = buildActionStepModel(topAction, actionRef, this.config.security);
      actionSteps.push(stepModel);

      if (topAction.currentState?.disabled) {
        lines.push(`### 操作指引：「${topAction.label}」${actionRef ? ` [${actionRef}]` : ''}`);
        lines.push(
          `- **当前实时状态**：**不可用（已禁用）** —— ${topAction.currentState.stateReason || '尚未满足前置启用条件'}。`
        );
      } else {
        lines.push(`### 操作指引：「${topAction.label}」${actionRef ? ` [${actionRef}]` : ''}`);
        lines.push(`- **当前实时状态**：**可用（已启用）**，可以直接点击操作。`);
      }

      if (topAction.description) {
        lines.push(`- **功能说明**：${topAction.description}${actionRef ? ` [${actionRef}]` : ''}`);
      }

      if (topAction.preconditions?.length > 0) {
        lines.push(`- **前置条件**：`);
        topAction.preconditions.forEach((p, idx) => {
          lines.push(`  ${idx + 1}. ${p}${actionRef ? ` [${actionRef}]` : ''}`);
        });
      }

      if (topAction.parameters?.length > 0) {
        const paramNames = topAction.parameters.map((p) => `${p.label}${p.required ? '（必填）' : ''}`).join('、');
        lines.push(`- **涉及参数/字段**：${paramNames}`);
      }

      if (topAction.effects) {
        lines.push(`- **预期结果**：${topAction.effects}${actionRef ? ` [${actionRef}]` : ''}`);
      }

      // Include related chunks or high-relevance procedural chunks
      const relatedSet = new Set(topAction.relatedChunkIds || []);
      const primaryChunkScore = topChunks[0]?._rawScore || 0;
      const supportingChunks = topChunks.filter(
        (c) => relatedSet.has(c.id) || (intent === INTENT_TYPES.HYBRID && c._rawScore >= Math.max(2.2, primaryChunkScore * 0.45))
      );
      if (supportingChunks.length > 0) {
        lines.push('', '### 页面关联规范与检查要点');
        for (const chunk of supportingChunks) {
          const cRef = chunkRefMap.get(chunk.id);
          const bestLines = scoreLinesForQuery(effectiveQuery, chunk, synonymMap);
          for (const l of bestLines) {
            if (l === chunk.title) continue;
            lines.push(`- ${l}${cRef ? ` [${cRef}]` : ''}`);
          }
        }
      }
    } else {
      // CONTENT_QA (or chunk-dominant HYBRID)
      if (topChunks.length > 0) {
        const primary = topChunks[0];
        const pRef = chunkRefMap.get(primary.id);
        const bestLines = scoreLinesForQuery(effectiveQuery, primary, synonymMap);
        lines.push(`根据页面「**${primary.title}**」的说明${pRef ? ` [${pRef}]` : ''}：`);
        for (const l of bestLines) {
          if (l === primary.title) continue;
          lines.push(`- ${l}${pRef ? ` [${pRef}]` : ''}`);
        }

        // Add secondary supporting chunk only if score is strong and relevant
        if (topChunks[1] && topChunks[1]._rawScore >= primary._rawScore * 0.55) {
          const secondary = topChunks[1];
          const sRef = chunkRefMap.get(secondary.id);
          const secLines = scoreLinesForQuery(effectiveQuery, secondary, synonymMap).filter((l) => l !== secondary.title);
          if (secLines.length > 0) {
            lines.push('', `补充参考（**${secondary.title}**）：`);
            for (const l of secLines.slice(0, 2)) {
              lines.push(`- ${l}${sRef ? ` [${sRef}]` : ''}`);
            }
          }
        }
      }

      if (topAction && topAction._rawScore >= (this.config.retrieval?.minScore || 0.75) * 1.4) {
        const aRef = actionRefMap.get(topAction.id);
        actionSteps.push(buildActionStepModel(topAction, aRef, this.config.security));
      }
    }

    const rawMarkdown = lines.join('\n');
    const verified = verifyAndNormalizeCitations(rawMarkdown, citationCatalog);

    // Ensure actionSteps reference normalized refIndex
    const finalActionSteps = actionSteps.map((step) => {
      const matchedCit = verified.citations.find((c) => c.sourceType === 'action' && c.sourceId === step.actionId);
      const addedCit =
        matchedCit ||
        (() => {
          const orig = citationCatalog.find((c) => c.sourceType === 'action' && c.sourceId === step.actionId);
          if (!orig) return null;
          const appended = createCitationRef({ ...orig, refIndex: verified.citations.length + 1 });
          verified.citations.push(appended);
          return appended;
        })();
      return {
        ...step,
        refIndex: addedCit ? addedCit.refIndex : null
      };
    });

    if (typeof onDelta === 'function' && this.config.model?.simulateStreaming) {
      const tokens = verified.markdown.split(/(\s+)/);
      for (const tok of tokens) {
        onDelta(tok);
      }
    }

    const followUps = [];
    if (includeActionGuidance && topAction) {
      if (topAction.currentState?.disabled) {
        followUps.push(`满足条件后「${topAction.label}」会带来什么结果？`);
      } else {
        followUps.push(`执行「${topAction.label}」前需要注意什么？`);
      }
    }
    const extraTopics = buildSuggestedTopicsFromSnapshot(snapshot, 3).filter(
      (t) => !topChunks.some((c) => t.includes(c.title))
    );
    followUps.push(...extraTopics.slice(0, 2));

    return {
      intent,
      evidenceStatus: EVIDENCE_STATUS.SUFFICIENT,
      degradationLevel: DEGRADATION_LEVELS.L0,
      answerMarkdown: verified.markdown,
      citations: verified.citations,
      actionSteps: finalActionSteps,
      clarificationOptions: [],
      followUpSuggestions: [...new Set(followUps)].slice(0, 3),
      fallbackInfo: null,
      removedInvalidRefs: verified.removedInvalidRefs
    };
  }
}

export class OpenAICompatibleAdapter {
  constructor(config = {}, fetchImpl = null) {
    this.config = config;
    this.name = 'openai_compatible';
    this.fetchImpl = fetchImpl || (typeof globalThis.fetch === 'function' ? globalThis.fetch.bind(globalThis) : null);
  }

  async generate({ messages, citationCatalog, retrieval, intent, snapshot, onDelta }) {
    const modelCfg = this.config.model || {};
    if (!modelCfg.endpoint) {
      const err = new Error('Missing model.endpoint for openai_compatible mode');
      err.code = ERROR_CODES.ERR_MODEL_UNAVAILABLE;
      throw err;
    }
    if (!this.fetchImpl) {
      const err = new Error('Fetch implementation unavailable');
      err.code = ERROR_CODES.ERR_MODEL_UNAVAILABLE;
      throw err;
    }

    const controller = new AbortController();
    const timeoutMs = modelCfg.timeoutMs || 12000;
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const targetUrl = modelCfg.useProxy ? modelCfg.proxyPath || '/api/llm-proxy' : modelCfg.endpoint;
      const headers = { 'Content-Type': 'application/json' };
      let payload;
      if (modelCfg.useProxy) {
        payload = {
          endpoint: modelCfg.endpoint,
          apiKey: modelCfg.apiKey,
          model: modelCfg.modelName,
          messages,
          temperature: modelCfg.temperature ?? 0.2,
          timeoutMs
        };
      } else {
        if (modelCfg.apiKey) headers.Authorization = `Bearer ${modelCfg.apiKey}`;
        payload = {
          model: modelCfg.modelName,
          messages,
          temperature: modelCfg.temperature ?? 0.2
        };
      }

      const resp = await this.fetchImpl(targetUrl, {
        method: 'POST',
        headers,
        signal: controller.signal,
        body: JSON.stringify(payload)
      });

      if (!resp.ok) {
        const code = resp.status === 429 ? ERROR_CODES.ERR_MODEL_RATE_LIMIT : ERROR_CODES.ERR_MODEL_UNAVAILABLE;
        const err = new Error(`LLM HTTP ${resp.status}`);
        err.code = code;
        throw err;
      }

      const data = await resp.json();
      const rawContent = data?.choices?.[0]?.message?.content;
      if (!rawContent || typeof rawContent !== 'string') {
        const err = new Error('Empty or invalid LLM response payload');
        err.code = ERROR_CODES.ERR_MODEL_UNAVAILABLE;
        throw err;
      }

      if (typeof onDelta === 'function') {
        onDelta(rawContent);
      }

      const verified = verifyAndNormalizeCitations(rawContent, citationCatalog);
      const actionSteps = [];
      if (intent === INTENT_TYPES.ACTION_GUIDE || intent === INTENT_TYPES.HYBRID) {
        const topAction = retrieval?.actions?.[0];
        if (topAction) {
          const cit = verified.citations.find((c) => c.sourceType === 'action' && c.sourceId === topAction.id);
          actionSteps.push(buildActionStepModel(topAction, cit?.refIndex || null, this.config.security));
        }
      }

      return {
        intent,
        evidenceStatus: retrieval.evidenceAssessment.status,
        degradationLevel: DEGRADATION_LEVELS.L0,
        answerMarkdown: verified.markdown,
        citations: verified.citations,
        actionSteps,
        clarificationOptions: [],
        followUpSuggestions: buildSuggestedTopicsFromSnapshot(snapshot, 2),
        fallbackInfo: null,
        removedInvalidRefs: verified.removedInvalidRefs
      };
    } catch (err) {
      if (err?.name === 'AbortError') {
        const timeoutErr = new Error('Remote LLM request timed out');
        timeoutErr.code = ERROR_CODES.ERR_MODEL_TIMEOUT;
        throw timeoutErr;
      }
      if (!err.code) {
        err.code = ERROR_CODES.ERR_MODEL_UNAVAILABLE;
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }
}

export class ModelOrchestrator {
  constructor({ config, retriever, session, eventBus, telemetry, fetchImpl = null }) {
    this.config = config;
    this.retriever = retriever;
    this.session = session;
    this.eventBus = eventBus;
    this.telemetry = telemetry;
    this.stateMachine = new TurnStateMachine(TURN_STATES.IDLE);
    this.localAdapter = new LocalGroundedAdapter(config);
    this.remoteAdapter = new OpenAICompatibleAdapter(config, fetchImpl);
  }

  async runTurn({ query, snapshot, onDelta }) {
    const startTime = Date.now();
    const cleanQuery = String(query || '').trim();
    if (!cleanQuery) {
      throw new Error('Query cannot be empty.');
    }

    if (this.stateMachine.state !== TURN_STATES.IDLE) {
      this.stateMachine.reset(TURN_STATES.IDLE);
    }

    this.eventBus.emit(ASSISTANT_EVENTS.TURN_STARTED, { query: cleanQuery, sessionId: this.session.sessionId });

    // 1. Query Rewrite & Intent
    this.stateMachine.transition(TURN_STATES.REWRITING, 'rewrite_query');
    const rewriteInfo = this.session.rewriteQuery(cleanQuery, snapshot);
    const intent = this.session.classifyIntent(rewriteInfo.rewrittenQuery, snapshot, this.session.memory);

    // 2. Retrieve
    this.stateMachine.transition(TURN_STATES.RETRIEVING, 'hybrid_retrieve');
    const retrieval = await this.retriever.retrieve(rewriteInfo.rewrittenQuery, {
      intent,
      boostChunkIds: rewriteInfo.isFollowUp ? this.session.memory.lastCitedChunkIds : [],
      boostActionIds: rewriteInfo.isFollowUp && this.session.memory.activeAction ? [this.session.memory.activeAction.id] : []
    });

    this.eventBus.emit(ASSISTANT_EVENTS.TURN_RETRIEVED, {
      query: cleanQuery,
      rewrittenQuery: rewriteInfo.rewrittenQuery,
      intent,
      evidenceStatus: retrieval.evidenceAssessment.status,
      chunkCount: retrieval.chunks.length,
      actionCount: retrieval.actions.length
    });

    // 3. Evaluate Evidence & Assemble Context
    this.stateMachine.transition(TURN_STATES.EVALUATING_EVIDENCE, 'evaluate_evidence');
    const assembled = assemblePromptContext({
      query: cleanQuery,
      rewriteInfo,
      intent,
      snapshot,
      retrieval,
      session: this.session,
      config: this.config
    });

    const assessment = retrieval.evidenceAssessment;
    let result;
    const isOutOfScope =
      assessment.status === EVIDENCE_STATUS.NO_RESULT || assessment.status === EVIDENCE_STATUS.OUT_OF_SCOPE;
    const isAmbiguous = assessment.status === EVIDENCE_STATUS.AMBIGUOUS;

    if (isOutOfScope) {
      this.stateMachine.transition(TURN_STATES.OUT_OF_SCOPE, 'no_evidence');
      result = await this.localAdapter.generate({
        query: cleanQuery,
        rewriteInfo,
        intent,
        snapshot,
        retrieval,
        citationCatalog: assembled.citationCatalog,
        onDelta
      });
    } else if (isAmbiguous) {
      this.stateMachine.transition(TURN_STATES.CLARIFYING, 'ambiguous_query');
      result = await this.localAdapter.generate({
        query: cleanQuery,
        rewriteInfo,
        intent,
        snapshot,
        retrieval,
        citationCatalog: assembled.citationCatalog,
        onDelta
      });
    } else {
      this.stateMachine.transition(TURN_STATES.GENERATING, 'generate_answer');
      const useRemote = this.config.model?.mode === 'openai_compatible';
      const degradationPreview = resolveDegradationLevel({
        modelMode: this.config.model?.mode,
        modelAvailable: true,
        evidenceStatus: assessment.status,
        snapshotChunkCount: snapshot?.chunks?.length || 0,
        snapshotActionCount: snapshot?.actions?.length || 0
      });

      if (useRemote && degradationPreview.level === DEGRADATION_LEVELS.L0) {
        try {
          result = await this.remoteAdapter.generate({
            messages: assembled.messages,
            citationCatalog: assembled.citationCatalog,
            retrieval,
            intent,
            snapshot,
            onDelta: (delta) => {
              this.eventBus.emit(ASSISTANT_EVENTS.TURN_STREAM_DELTA, { delta });
              if (typeof onDelta === 'function') onDelta(delta);
            }
          });
        } catch (err) {
          this.stateMachine.transition(TURN_STATES.FALLBACK_LOCAL, err.code || 'remote_failed');
          const notice = buildModelDegradedNotice(err.code, this.config.copywriting);
          this.eventBus.emit(ASSISTANT_EVENTS.TURN_FALLBACK, notice);
          result = await this.localAdapter.generate({
            query: cleanQuery,
            rewriteInfo,
            intent,
            snapshot,
            retrieval,
            citationCatalog: assembled.citationCatalog,
            onDelta
          });
          result.degradationLevel = DEGRADATION_LEVELS.L1;
          result.fallbackInfo = notice;
        }
      } else {
        result = await this.localAdapter.generate({
          query: cleanQuery,
          rewriteInfo,
          intent,
          snapshot,
          retrieval,
          citationCatalog: assembled.citationCatalog,
          onDelta: (delta) => {
            this.eventBus.emit(ASSISTANT_EVENTS.TURN_STREAM_DELTA, { delta });
            if (typeof onDelta === 'function') onDelta(delta);
          }
        });
      }

      this.stateMachine.transition(TURN_STATES.VERIFYING_CITATIONS, 'verify_citations');
    }

    this.stateMachine.transition(TURN_STATES.COMPLETED, 'turn_completed');
    const durationMs = Date.now() - startTime;

    const turnRecord = createTurnRecord({
      userQuery: cleanQuery,
      rewrittenQuery: rewriteInfo.rewrittenQuery,
      intent: result.intent || intent,
      evidenceStatus: result.evidenceStatus,
      degradationLevel: result.degradationLevel,
      answerMarkdown: result.answerMarkdown,
      citations: result.citations,
      actionSteps: result.actionSteps || [],
      clarificationOptions: result.clarificationOptions || [],
      followUpSuggestions: result.followUpSuggestions || [],
      fallbackInfo: result.fallbackInfo || null,
      durationMs,
      diagnostics: {
        rewriteInfo,
        evidenceAssessment: assessment,
        tokenBudgetReport: assembled.tokenBudgetReport,
        stateTrace: this.stateMachine.history.slice(-8).map((h) => h.to),
        removedInvalidRefs: result.removedInvalidRefs || []
      }
    });

    this.session.appendTurn(turnRecord, {
      topChunkTitles: retrieval.chunks.slice(0, 2).map((c) => c.title),
      primaryAction:
        turnRecord.actionSteps?.length > 0 ||
        turnRecord.intent === INTENT_TYPES.ACTION_GUIDE ||
        turnRecord.intent === INTENT_TYPES.HYBRID
          ? retrieval.actions[0] || null
          : null
    });

    this.telemetry?.recordTurn(turnRecord);
    this.eventBus.emit(ASSISTANT_EVENTS.TURN_COMPLETED, turnRecord);

    this.stateMachine.transition(TURN_STATES.IDLE, 'ready_next');
    return turnRecord;
  }
}
