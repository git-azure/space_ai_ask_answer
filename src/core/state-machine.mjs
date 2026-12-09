// @spec STATE-01, STATE-02, STATE-03
import { DEGRADATION_LEVELS, EVIDENCE_STATUS } from './schema.mjs';

export const TURN_STATES = Object.freeze({
  UNINITIALIZED: 'UNINITIALIZED',
  INDEXING: 'INDEXING',
  IDLE: 'IDLE',
  REWRITING: 'REWRITING',
  RETRIEVING: 'RETRIEVING',
  EVALUATING_EVIDENCE: 'EVALUATING_EVIDENCE',
  GENERATING: 'GENERATING',
  CLARIFYING: 'CLARIFYING',
  OUT_OF_SCOPE: 'OUT_OF_SCOPE',
  FALLBACK_LOCAL: 'FALLBACK_LOCAL',
  VERIFYING_CITATIONS: 'VERIFYING_CITATIONS',
  COMPLETED: 'COMPLETED',
  ERROR: 'ERROR',
  CANCELLED: 'CANCELLED'
});

export const TURN_TRANSITIONS = Object.freeze({
  [TURN_STATES.UNINITIALIZED]: [TURN_STATES.INDEXING, TURN_STATES.ERROR],
  [TURN_STATES.INDEXING]: [TURN_STATES.IDLE, TURN_STATES.ERROR],
  [TURN_STATES.IDLE]: [TURN_STATES.INDEXING, TURN_STATES.REWRITING, TURN_STATES.ERROR],
  [TURN_STATES.REWRITING]: [TURN_STATES.RETRIEVING, TURN_STATES.CANCELLED, TURN_STATES.ERROR],
  [TURN_STATES.RETRIEVING]: [TURN_STATES.EVALUATING_EVIDENCE, TURN_STATES.OUT_OF_SCOPE, TURN_STATES.CANCELLED, TURN_STATES.ERROR],
  [TURN_STATES.EVALUATING_EVIDENCE]: [
    TURN_STATES.GENERATING,
    TURN_STATES.CLARIFYING,
    TURN_STATES.OUT_OF_SCOPE,
    TURN_STATES.FALLBACK_LOCAL,
    TURN_STATES.CANCELLED,
    TURN_STATES.ERROR
  ],
  [TURN_STATES.GENERATING]: [
    TURN_STATES.VERIFYING_CITATIONS,
    TURN_STATES.FALLBACK_LOCAL,
    TURN_STATES.CANCELLED,
    TURN_STATES.ERROR
  ],
  [TURN_STATES.FALLBACK_LOCAL]: [TURN_STATES.VERIFYING_CITATIONS, TURN_STATES.COMPLETED, TURN_STATES.ERROR],
  [TURN_STATES.CLARIFYING]: [TURN_STATES.COMPLETED, TURN_STATES.IDLE, TURN_STATES.ERROR],
  [TURN_STATES.OUT_OF_SCOPE]: [TURN_STATES.COMPLETED, TURN_STATES.IDLE, TURN_STATES.ERROR],
  [TURN_STATES.VERIFYING_CITATIONS]: [TURN_STATES.COMPLETED, TURN_STATES.ERROR],
  [TURN_STATES.COMPLETED]: [TURN_STATES.IDLE, TURN_STATES.INDEXING, TURN_STATES.REWRITING],
  [TURN_STATES.CANCELLED]: [TURN_STATES.IDLE, TURN_STATES.REWRITING],
  [TURN_STATES.ERROR]: [TURN_STATES.IDLE, TURN_STATES.INDEXING, TURN_STATES.REWRITING]
});

export class TurnStateMachine {
  constructor(initialState = TURN_STATES.UNINITIALIZED) {
    this.state = initialState;
    this.history = [{ from: null, to: initialState, reason: 'init', at: Date.now() }];
  }

  canTransition(nextState) {
    const allowed = TURN_TRANSITIONS[this.state] || [];
    return allowed.includes(nextState);
  }

  transition(nextState, reason = '') {
    if (!this.canTransition(nextState)) {
      const err = new Error(`Illegal turn state transition: ${this.state} -> ${nextState}`);
      err.code = 'ERR_ILLEGAL_STATE_TRANSITION';
      throw err;
    }
    const prev = this.state;
    this.state = nextState;
    this.history.push({ from: prev, to: nextState, reason, at: Date.now() });
    if (this.history.length > 60) {
      this.history.shift();
    }
    return this.state;
  }

  reset(targetState = TURN_STATES.IDLE) {
    this.state = targetState;
    this.history.push({ from: null, to: targetState, reason: 'reset', at: Date.now() });
  }
}

export const LOCATOR_STATES = Object.freeze({
  IDLE: 'IDLE',
  LOCATE_REQUESTED: 'LOCATE_REQUESTED',
  REVEALING_HIDDEN_CONTAINER: 'REVEALING_HIDDEN_CONTAINER',
  RESOLVING_ANCHOR: 'RESOLVING_ANCHOR',
  SCROLLING: 'SCROLLING',
  HIGHLIGHTING: 'HIGHLIGHTING',
  LOCATED: 'LOCATED',
  LOCATE_DEGRADED: 'LOCATE_DEGRADED'
});

export const LOCATOR_TRANSITIONS = Object.freeze({
  [LOCATOR_STATES.IDLE]: [LOCATOR_STATES.LOCATE_REQUESTED],
  [LOCATOR_STATES.LOCATE_REQUESTED]: [
    LOCATOR_STATES.REVEALING_HIDDEN_CONTAINER,
    LOCATOR_STATES.RESOLVING_ANCHOR,
    LOCATOR_STATES.LOCATE_DEGRADED
  ],
  [LOCATOR_STATES.REVEALING_HIDDEN_CONTAINER]: [
    LOCATOR_STATES.RESOLVING_ANCHOR,
    LOCATOR_STATES.LOCATE_DEGRADED
  ],
  [LOCATOR_STATES.RESOLVING_ANCHOR]: [
    LOCATOR_STATES.SCROLLING,
    LOCATOR_STATES.LOCATE_DEGRADED
  ],
  [LOCATOR_STATES.SCROLLING]: [
    LOCATOR_STATES.HIGHLIGHTING,
    LOCATOR_STATES.LOCATE_DEGRADED
  ],
  [LOCATOR_STATES.HIGHLIGHTING]: [
    LOCATOR_STATES.LOCATED,
    LOCATOR_STATES.LOCATE_DEGRADED
  ],
  [LOCATOR_STATES.LOCATED]: [LOCATOR_STATES.LOCATE_REQUESTED, LOCATOR_STATES.IDLE],
  [LOCATOR_STATES.LOCATE_DEGRADED]: [LOCATOR_STATES.LOCATE_REQUESTED, LOCATOR_STATES.IDLE]
});

export class LocatorStateMachine {
  constructor() {
    this.state = LOCATOR_STATES.IDLE;
    this.history = [];
  }

  transition(nextState, reason = '') {
    const allowed = LOCATOR_TRANSITIONS[this.state] || [];
    if (!allowed.includes(nextState)) {
      const err = new Error(`Illegal locator state transition: ${this.state} -> ${nextState}`);
      err.code = 'ERR_ILLEGAL_STATE_TRANSITION';
      throw err;
    }
    const prev = this.state;
    this.state = nextState;
    this.history.push({ from: prev, to: nextState, reason, at: Date.now() });
    return this.state;
  }

  reset() {
    this.state = LOCATOR_STATES.IDLE;
  }
}

export function resolveDegradationLevel(context = {}) {
  const {
    modelMode = 'local_grounded',
    modelAvailable = true,
    modelErrorCode = null,
    evidenceStatus = EVIDENCE_STATUS.SUFFICIENT,
    snapshotChunkCount = 1,
    snapshotActionCount = 0
  } = context;

  if (snapshotChunkCount === 0 && snapshotActionCount === 0) {
    return {
      level: DEGRADATION_LEVELS.L3,
      reason: 'ERR_INDEX_EMPTY',
      strategy: 'no_index_fallback'
    };
  }

  if (evidenceStatus === EVIDENCE_STATUS.NO_RESULT || evidenceStatus === EVIDENCE_STATUS.OUT_OF_SCOPE) {
    return {
      level: DEGRADATION_LEVELS.L2,
      reason: 'ERR_RETRIEVAL_EMPTY',
      strategy: 'out_of_scope_refusal_with_suggestions'
    };
  }

  if (modelMode === 'openai_compatible' && (!modelAvailable || modelErrorCode)) {
    return {
      level: DEGRADATION_LEVELS.L1,
      reason: modelErrorCode || 'ERR_MODEL_UNAVAILABLE',
      strategy: 'local_grounded_fallback'
    };
  }

  return {
    level: DEGRADATION_LEVELS.L0,
    reason: 'OK',
    strategy: modelMode === 'openai_compatible' ? 'remote_llm_grounded' : 'local_grounded_primary'
  };
}
