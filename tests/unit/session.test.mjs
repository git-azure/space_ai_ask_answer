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
  const rw1 = session.rewriteQuery('2026 年度的任务包计划总绩效是多少？', snapshot);
  assert.equal(rw1.isFollowUp, false);
  session.appendTurn(
    createTurnRecord({
      userQuery: '2026 年度的任务包计划总绩效是多少？',
      rewrittenQuery: rw1.rewrittenQuery,
      intent: INTENT_TYPES.CONTENT_QA,
      answerMarkdown: '2026 年度 25 项目 140 个任务包计划总绩效 1,735.2 万元，当前整体兑现率 28.1% [1]',
      citations: [{ refIndex: 1, sourceType: 'chunk', sourceId: 'sec-plan-caliber', title: '任务包计划绩效口径（项目与任务包维度）' }]
    })
  );

  // Turn 2: conversational continuation naming supervision
  const rw2 = session.rewriteQuery('那如果出现低兑现或滞后超期怎么督办？', snapshot);
  assert.equal(rw2.isFollowUp, true);
  assert.equal(rw2.topicShifted, false);
  session.appendTurn(
    createTurnRecord({
      userQuery: '那如果出现低兑现或滞后超期怎么督办？',
      rewrittenQuery: rw2.rewrittenQuery,
      intent: INTENT_TYPES.HYBRID,
      answerMarkdown: '可在预警中心查看 416 单滞后工单并在工单台账勾选后推送飞书群督办 [1]',
      citations: [{ refIndex: 1, sourceType: 'chunk', sourceId: 'sec-alerts-supervision', title: '经营预警指标与 PMO 智能催办机制' }],
      actionSteps: [{ actionId: 'btn-feishu-supervise', label: '推送飞书群督办' }]
    })
  );

  // Turn 3: pronoun anaphora "这个操作前需要满足什么条件？"
  const rw3 = session.rewriteQuery('这个操作前需要满足什么条件？', snapshot);
  assert.equal(rw3.isFollowUp, true);
  assert.ok(rw3.rewrittenQuery.includes('推送飞书群督办') || rw3.rewrittenQuery.includes('经营预警指标与 PMO 智能催办机制'));
});

test('SessionManager: resolves pending clarification by ordinal or label', () => {
  const session = new SessionManager(config, 'test-clarify');
  session.appendTurn(
    createTurnRecord({
      userQuery: '怎么导出？',
      intent: INTENT_TYPES.FOLLOWUP_CLARIFY,
      clarificationOptions: [
        { id: 'btn-export-orders-csv', type: 'action', label: '导出工单台账（CSV）', query: '「导出工单台账（CSV）」怎么操作？' },
        { id: 'btn-export-rag-zip', type: 'action', label: '导出双仓 RAG 资料包（ZIP）', query: '「导出双仓 RAG 资料包（ZIP）」怎么操作？' }
      ]
    })
  );

  const rw = session.rewriteQuery('第一个', snapshot);
  assert.equal(rw.isFollowUp, true);
  assert.equal(rw.resolvedEntity, '导出工单台账（CSV）');
  assert.ok(rw.rewrittenQuery.includes('导出工单台账（CSV）'));
});

test('SessionManager: detects explicit topic shift without polluting new query', () => {
  const session = new SessionManager(config, 'test-shift');
  session.appendTurn(
    createTurnRecord({
      userQuery: '推送飞书群督办按钮怎么用？',
      intent: INTENT_TYPES.ACTION_GUIDE,
      actionSteps: [{ actionId: 'btn-feishu-supervise', label: '推送飞书群督办' }]
    })
  );

  const rw = session.rewriteQuery('双仓 RAG 语料库收录了多少条文档？', snapshot);
  assert.equal(rw.topicShifted, true);
  assert.equal(rw.rewrittenQuery, '双仓 RAG 语料库收录了多少条文档？');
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
