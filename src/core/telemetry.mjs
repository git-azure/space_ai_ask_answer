// @spec TELEMETRY-01, TELEMETRY-02
import { DEGRADATION_LEVELS, EVIDENCE_STATUS } from './schema.mjs';

export class TelemetryCollector {
  constructor(onTelemetry = null) {
    this.onTelemetry = typeof onTelemetry === 'function' ? onTelemetry : null;
    this.events = [];
    this.stats = {
      totalTurns: 0,
      sufficientTurns: 0,
      insufficientTurns: 0,
      ambiguousTurns: 0,
      outOfScopeTurns: 0,
      degradedTurns: 0,
      citationClicks: 0,
      locateSuccessCount: 0,
      locateFailureCount: 0,
      totalDurationMs: 0
    };
  }

  emit(eventName, payload = {}) {
    const entry = {
      timestamp: new Date().toISOString(),
      eventName,
      payload
    };
    this.events.push(entry);
    if (this.events.length > 200) {
      this.events.shift();
    }
    if (this.onTelemetry) {
      try {
        this.onTelemetry(entry);
      } catch {
        // Never allow telemetry callback errors to interrupt assistant
      }
    }
    return entry;
  }

  recordTurn(turnRecord) {
    this.stats.totalTurns += 1;
    this.stats.totalDurationMs += Number(turnRecord.durationMs || 0);

    if (turnRecord.evidenceStatus === EVIDENCE_STATUS.SUFFICIENT) {
      this.stats.sufficientTurns += 1;
    } else if (turnRecord.evidenceStatus === EVIDENCE_STATUS.INSUFFICIENT_EVIDENCE) {
      this.stats.insufficientTurns += 1;
    } else if (turnRecord.evidenceStatus === EVIDENCE_STATUS.AMBIGUOUS) {
      this.stats.ambiguousTurns += 1;
    } else {
      this.stats.outOfScopeTurns += 1;
    }

    if (turnRecord.degradationLevel && turnRecord.degradationLevel !== DEGRADATION_LEVELS.L0) {
      this.stats.degradedTurns += 1;
    }

    return this.emit('assistant_turn_recorded', {
      turnId: turnRecord.turnId,
      intent: turnRecord.intent,
      evidenceStatus: turnRecord.evidenceStatus,
      degradationLevel: turnRecord.degradationLevel,
      citationCount: turnRecord.citations?.length || 0,
      durationMs: turnRecord.durationMs
    });
  }

  recordLocate(ok, matchMethod = null) {
    this.stats.citationClicks += 1;
    if (ok) {
      this.stats.locateSuccessCount += 1;
    } else {
      this.stats.locateFailureCount += 1;
    }
    return this.emit('citation_locate_recorded', { ok, matchMethod });
  }

  getMetricsSummary() {
    const total = this.stats.totalTurns;
    const clicks = this.stats.citationClicks;
    return {
      ...this.stats,
      groundedAnswerRate: total > 0 ? Number((this.stats.sufficientTurns / total).toFixed(4)) : 0,
      locateSuccessRate: clicks > 0 ? Number((this.stats.locateSuccessCount / clicks).toFixed(4)) : 1,
      avgDurationMs: total > 0 ? Math.round(this.stats.totalDurationMs / total) : 0
    };
  }

  getRecentEvents(limit = 15) {
    return this.events.slice(-limit);
  }
}
