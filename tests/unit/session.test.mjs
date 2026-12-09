// @spec ARCH-03, API-04, FUNC-03, SCHEMA-05, ACCEPT-03
import test from 'node:test';
import assert from 'node:assert/strict';
import { SessionManager } from '../../src/core/session.mjs';
import { PageExtractor } from '../../src/core/extractor.mjs';
import { resolveConfig } from '../../src/sdk/config.mjs';
import { createTurnRecord, INTENT_TYPES } from '../../src/core/schema.mjs';
import { SAMPLE_WORKSPACE_DATA } from '../fixtures/sample-workspace.mjs';

const config = resolveConfig({ session: { maxHistoryTurns: 3, persistStorage: 'memory' } });
const snapshot = new PageExtractor(config).extractFromData(SAMPLE_WORKSPACE_DATA, config);

test('SessionManager: handles 3-turn follow-up chain with anaphora resolution', () => {
  const session = new SessionManager(config, 'test-chain');

  // Turn 1
  const rw1 = session.rewriteQuery('生产环境的发布窗口是什么时候？', snapshot);
  assert.equal(rw1.isFollowUp, false);
  session.appendTurn(
    createTurnRecord({
      userQuery: '生产环境的发布窗口是什么时候？',
      rewrittenQuery: rw1.rewrittenQuery,
      intent: INTENT_TYPES.CONTENT_QA,
      answerMarkdown: '每周二、周四 14:00-17:00 [1]',
      citations: [{ refIndex: 1, sourceType: 'chunk', sourceId: 'sec-release-window', title: '常规生产发布窗口与审批规范' }]
    })
  );

  // Turn 2: conversational continuation naming rollback
  const rw2 = session.rewriteQuery('那如果发布失败怎么回滚？', snapshot);
  assert.equal(rw2.isFollowUp, true);
  assert.equal(rw2.topicShifted, false);
  session.appendTurn(
    createTurnRecord({
      userQuery: '那如果发布失败怎么回滚？',
      rewrittenQuery: rw2.rewrittenQuery,
      intent: INTENT_TYPES.HYBRID,
      answerMarkdown: '请确认检查清单并点击批量回滚 [1]',
      citations: [{ refIndex: 1, sourceType: 'chunk', sourceId: 'details-rollback-checklist', title: '紧急回滚操作检查清单' }],
      actionSteps: [{ actionId: 'btn-batch-rollback', label: '批量回滚选中版本' }]
    })
  );

  // Turn 3: pronoun anaphora "这个操作前要检查什么？"
  const rw3 = session.rewriteQuery('这个操作前要检查什么？', snapshot);
  assert.equal(rw3.isFollowUp, true);
  assert.ok(rw3.rewrittenQuery.includes('批量回滚选中版本') || rw3.rewrittenQuery.includes('紧急回滚操作检查清单'));
});

test('SessionManager: resolves pending clarification by ordinal or label', () => {
  const session = new SessionManager(config, 'test-clarify');
  session.appendTurn(
    createTurnRecord({
      userQuery: '怎么导出？',
      intent: INTENT_TYPES.FOLLOWUP_CLARIFY,
      clarificationOptions: [
        { id: 'btn-export-csv', type: 'action', label: '导出发布记录（CSV）', query: '「导出发布记录（CSV）」怎么操作？' },
        { id: 'btn-export-audit', type: 'action', label: '导出合规审计报告（PDF）', query: '「导出合规审计报告（PDF）」怎么操作？' }
      ]
    })
  );

  const rw = session.rewriteQuery('第一个', snapshot);
  assert.equal(rw.isFollowUp, true);
  assert.equal(rw.resolvedEntity, '导出发布记录（CSV）');
  assert.ok(rw.rewrittenQuery.includes('导出发布记录（CSV）'));
});

test('SessionManager: detects explicit topic shift without polluting new query', () => {
  const session = new SessionManager(config, 'test-shift');
  session.appendTurn(
    createTurnRecord({
      userQuery: '批量回滚按钮怎么用？',
      intent: INTENT_TYPES.ACTION_GUIDE,
      actionSteps: [{ actionId: 'btn-batch-rollback', label: '批量回滚选中版本' }]
    })
  );

  const rw = session.rewriteQuery('API 调用限流配额是多少？', snapshot);
  assert.equal(rw.topicShifted, true);
  assert.equal(rw.rewrittenQuery, 'API 调用限流配额是多少？');
});

test('SessionManager: enforces sliding window maxHistoryTurns limit', () => {
  const session = new SessionManager(config, 'test-window');
  for (let i = 1; i <= 5; i++) {
    session.appendTurn(createTurnRecord({ userQuery: `Q${i}`, answerMarkdown: `A${i}` }));
  }
  const hist = session.getHistory();
  assert.equal(hist.length, 3);
  assert.equal(hist[0].userQuery, 'Q3');
  assert.equal(hist[2].userQuery, 'Q5');
});
