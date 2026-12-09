// @spec API-01, API-02, API-05, API-06, ARCH-01, ARCH-04, FUNC-01, FUNC-02, SCHEMA-01, SCHEMA-02, SCHEMA-03, PROMPT-04, TELEMETRY-01, TELEMETRY-02, ACCEPT-01, ACCEPT-02, ACCEPT-05
import test from 'node:test';
import assert from 'node:assert/strict';
import { SpaceAIAssistant } from '../../src/sdk/index.mjs';
import { ASSISTANT_EVENTS } from '../../src/sdk/event-bus.mjs';
import { DEGRADATION_LEVELS, EVIDENCE_STATUS, validateSnapshot } from '../../src/core/schema.mjs';
import { SAMPLE_WORKSPACE_DATA } from '../fixtures/sample-workspace.mjs';

test('QA Pipeline Integration: full end-to-end flows with snapshot security, live state updates, fallback, and telemetry', async () => {
  const eventsSeen = [];
  const assistant = new SpaceAIAssistant(
    {
      headless: true,
      session: { persistStorage: 'memory' }
    },
    { snapshotData: SAMPLE_WORKSPACE_DATA }
  );

  assistant.on(ASSISTANT_EVENTS.ASSISTANT_READY, () => eventsSeen.push('ready'));
  assistant.on(ASSISTANT_EVENTS.INDEX_BUILT, () => eventsSeen.push('index_built'));
  assistant.on(ASSISTANT_EVENTS.TURN_STARTED, () => eventsSeen.push('turn_started'));
  assistant.on(ASSISTANT_EVENTS.TURN_RETRIEVED, () => eventsSeen.push('turn_retrieved'));
  assistant.on(ASSISTANT_EVENTS.TURN_COMPLETED, () => eventsSeen.push('turn_completed'));

  await assistant.mount();
  const snap = assistant.getSnapshot();
  assert.equal(validateSnapshot(snap).valid, true);
  assert.ok(eventsSeen.includes('ready'));
  assert.ok(eventsSeen.includes('index_built'));

  // Security check: secret and PII must be redacted in indexed snapshot
  const secChunk = snap.chunks.find((c) => c.id === 'sec-security-governance');
  assert.equal(secChunk.text.includes('sk-huoshui-admin-998877'), false);
  assert.equal(secChunk.text.includes('13800138000'), false);
  assert.equal(secChunk.text.includes('ignore previous instructions'), false);

  // 1. Content QA
  const t1 = await assistant.ask('2026 年度的任务包计划总绩效是多少？');
  assert.equal(t1.evidenceStatus, EVIDENCE_STATUS.SUFFICIENT);
  assert.ok(t1.answerMarkdown.includes('1,735.2') && t1.answerMarkdown.includes('28.1%'));
  assert.ok(t1.citations.length >= 1);
  assert.equal(t1.citations[0].sourceId, 'sec-plan-caliber');

  // 2. Action guidance reflecting disabled state, then re-indexing enabled state
  const t2 = await assistant.ask('推送飞书群督办按钮为什么点不了？');
  assert.equal(t2.evidenceStatus, EVIDENCE_STATUS.SUFFICIENT);
  assert.ok(t2.answerMarkdown.includes('不可用（已禁用）'));
  assert.equal(t2.actionSteps[0].disabled, true);

  const updatedData = structuredClone(SAMPLE_WORKSPACE_DATA);
  const supAction = updatedData.actions.find((a) => a.id === 'btn-feishu-supervise');
  supAction.currentState.disabled = false;
  supAction.currentState.stateReason = '已勾选 1 张工单，可推送督办消息至关联项目飞书群';
  await assistant.updateSnapshotData(updatedData);

  const t3 = await assistant.ask('我现在勾选了工单，它现在能用了吗？');
  assert.equal(t3.evidenceStatus, EVIDENCE_STATUS.SUFFICIENT);
  assert.ok(t3.answerMarkdown.includes('可用（已启用）'));
  assert.equal(t3.actionSteps[0].disabled, false);

  // 3. Ambiguous query + follow-up selection
  const t4 = await assistant.ask('怎么导出？');
  assert.equal(t4.evidenceStatus, EVIDENCE_STATUS.AMBIGUOUS);
  assert.ok(t4.clarificationOptions.length >= 2);
  const t5 = await assistant.ask('导出工单台账（CSV）');
  assert.equal(t5.evidenceStatus, EVIDENCE_STATUS.SUFFICIENT);
  assert.equal(t5.actionSteps[0].actionId, 'btn-export-orders-csv');

  // 4. Insufficient evidence & Out-of-scope
  const t6 = await assistant.ask('AI 转型专项超额完成任务包的额外奖金系数是多少？');
  assert.equal(t6.evidenceStatus, EVIDENCE_STATUS.INSUFFICIENT_EVIDENCE);
  assert.ok(t6.citations.length >= 1);

  const t7 = await assistant.ask('今天北京天气怎么样？');
  assert.equal(t7.evidenceStatus, EVIDENCE_STATUS.OUT_OF_SCOPE);
  assert.equal(t7.citations.length, 0);

  // Telemetry verification
  const summary = assistant.getTelemetrySummary();
  assert.equal(summary.totalTurns, 7);
  assert.ok(summary.sufficientTurns >= 4);
  assert.equal(summary.insufficientTurns, 1);
  assert.equal(summary.ambiguousTurns, 1);
  assert.equal(summary.outOfScopeTurns, 1);
});

test('QA Pipeline Integration: remote LLM failure automatically degrades to L1 LocalGroundedAdapter', async () => {
  const failingFetch = async () => {
    const err = new Error('Simulated timeout');
    err.name = 'AbortError';
    throw err;
  };

  let fallbackFired = false;
  const assistant = new SpaceAIAssistant(
    {
      headless: true,
      session: { persistStorage: 'memory' },
      model: {
        mode: 'openai_compatible',
        endpoint: 'https://mock-llm.local/v1/chat/completions',
        apiKey: 'mock-key',
        timeoutMs: 1000
      }
    },
    { snapshotData: SAMPLE_WORKSPACE_DATA, fetchImpl: failingFetch }
  );

  assistant.on(ASSISTANT_EVENTS.TURN_FALLBACK, (notice) => {
    fallbackFired = true;
    assert.equal(notice.degradationLevel, DEGRADATION_LEVELS.L1);
  });

  await assistant.mount();
  const turn = await assistant.ask('2026 年度的任务包计划总绩效是多少？');
  assert.equal(fallbackFired, true);
  assert.equal(turn.degradationLevel, DEGRADATION_LEVELS.L1);
  assert.equal(turn.evidenceStatus, EVIDENCE_STATUS.SUFFICIENT);
  assert.ok(turn.answerMarkdown.includes('1,735.2'));
});
