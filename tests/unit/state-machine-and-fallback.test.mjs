// @spec STATE-01, STATE-02, STATE-03, FALLBACK-01, FALLBACK-02, FALLBACK-03, FALLBACK-04, FALLBACK-05, CONFIG-01
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LOCATOR_STATES,
  LocatorStateMachine,
  TURN_STATES,
  TurnStateMachine,
  resolveDegradationLevel
} from '../../src/core/state-machine.mjs';
import {
  ERROR_CODES,
  buildAmbiguityPayload,
  buildInsufficientEvidencePayload,
  buildLocateFailedNotice,
  buildModelDegradedNotice,
  buildOutOfScopePayload
} from '../../src/core/fallback.mjs';
import { resolveConfig } from '../../src/sdk/config.mjs';
import { DEGRADATION_LEVELS, EVIDENCE_STATUS } from '../../src/core/schema.mjs';
import { SAMPLE_WORKSPACE_DATA } from '../fixtures/sample-workspace.mjs';

test('TurnStateMachine: allows valid flow and rejects illegal state jumps', () => {
  const sm = new TurnStateMachine(TURN_STATES.IDLE);
  sm.transition(TURN_STATES.REWRITING);
  sm.transition(TURN_STATES.RETRIEVING);
  sm.transition(TURN_STATES.EVALUATING_EVIDENCE);
  sm.transition(TURN_STATES.GENERATING);
  sm.transition(TURN_STATES.VERIFYING_CITATIONS);
  sm.transition(TURN_STATES.COMPLETED);
  sm.transition(TURN_STATES.IDLE);

  assert.throws(
    () => sm.transition(TURN_STATES.VERIFYING_CITATIONS),
    (err) => err.code === 'ERR_ILLEGAL_STATE_TRANSITION'
  );
});

test('LocatorStateMachine: enforces valid locate sequence', () => {
  const lm = new LocatorStateMachine();
  lm.transition(LOCATOR_STATES.LOCATE_REQUESTED);
  lm.transition(LOCATOR_STATES.REVEALING_HIDDEN_CONTAINER);
  lm.transition(LOCATOR_STATES.RESOLVING_ANCHOR);
  lm.transition(LOCATOR_STATES.SCROLLING);
  lm.transition(LOCATOR_STATES.HIGHLIGHTING);
  lm.transition(LOCATOR_STATES.LOCATED);
  assert.equal(lm.state, LOCATOR_STATES.LOCATED);
});

test('resolveDegradationLevel: covers L0, L1, L2, and L3 accurately', () => {
  assert.equal(resolveDegradationLevel({ snapshotChunkCount: 0, snapshotActionCount: 0 }).level, DEGRADATION_LEVELS.L3);
  assert.equal(resolveDegradationLevel({ evidenceStatus: EVIDENCE_STATUS.OUT_OF_SCOPE }).level, DEGRADATION_LEVELS.L2);
  assert.equal(
    resolveDegradationLevel({ modelMode: 'openai_compatible', modelAvailable: false, modelErrorCode: ERROR_CODES.ERR_MODEL_TIMEOUT }).level,
    DEGRADATION_LEVELS.L1
  );
  assert.equal(resolveDegradationLevel({ evidenceStatus: EVIDENCE_STATUS.SUFFICIENT }).level, DEGRADATION_LEVELS.L0);
});

test('FallbackManager: exposes all 10 standard ERROR_CODES and copywriting payloads', () => {
  assert.equal(Object.keys(ERROR_CODES).length, 10);

  const oos = buildOutOfScopePayload({ query: '今天天气？', snapshot: SAMPLE_WORKSPACE_DATA });
  assert.equal(oos.citations.length, 0);
  assert.equal(oos.fallbackInfo.code, ERROR_CODES.ERR_RETRIEVAL_EMPTY);
  assert.ok(oos.followUpSuggestions.length > 0);

  const ins = buildInsufficientEvidencePayload({
    query: 'P0 罚款？',
    partialSummary: '15分钟响应 [1]',
    missingFacets: ['罚款赔付比例']
  });
  assert.equal(ins.evidenceStatus, EVIDENCE_STATUS.INSUFFICIENT_EVIDENCE);
  assert.ok(ins.answerMarkdown.includes('罚款赔付比例'));

  const amb = buildAmbiguityPayload({
    query: '怎么导出？',
    candidates: [{ id: 'a1', type: 'action', label: '导出 CSV' }, { id: 'a2', type: 'action', label: '导出 PDF' }]
  });
  assert.equal(amb.clarificationOptions.length, 2);

  assert.equal(buildModelDegradedNotice(ERROR_CODES.ERR_MODEL_TIMEOUT).degradationLevel, DEGRADATION_LEVELS.L1);
  assert.equal(buildLocateFailedNotice().code, ERROR_CODES.ERR_CITATION_NOT_FOUND);
});

test('Config: validates invalid config fields with ERR_INVALID_CONFIG', () => {
  assert.throws(
    () => resolveConfig({ model: { mode: 'unknown_mode' } }),
    (err) => err.code === ERROR_CODES.ERR_INVALID_CONFIG
  );
  assert.throws(
    () => resolveConfig({ retrieval: { topKChunks: 0 } }),
    (err) => err.code === ERROR_CODES.ERR_INVALID_CONFIG
  );
});
