// @spec ARCH-02, API-03, FUNC-05, ACCEPT-05
import test from 'node:test';
import assert from 'node:assert/strict';
import { PageExtractor } from '../../src/core/extractor.mjs';
import { HybridRetriever } from '../../src/core/retriever.mjs';
import { resolveConfig } from '../../src/sdk/config.mjs';
import { EVIDENCE_STATUS, INTENT_TYPES } from '../../src/core/schema.mjs';
import { SAMPLE_WORKSPACE_DATA } from '../fixtures/sample-workspace.mjs';

async function buildRetriever(extraConfig = {}) {
  const config = resolveConfig(extraConfig);
  const extractor = new PageExtractor(config);
  const snapshot = extractor.extractFromData(SAMPLE_WORKSPACE_DATA, config);
  const retriever = new HybridRetriever(config);
  await retriever.buildIndex(snapshot);
  return { retriever, snapshot };
}

test('HybridRetriever: synonym expansion matches download to export CSV orders action', async () => {
  const { retriever } = await buildRetriever();
  const res = await retriever.retrieve('怎么下载工单台账？', { intent: INTENT_TYPES.ACTION_GUIDE });
  assert.equal(res.evidenceAssessment.status, EVIDENCE_STATUS.SUFFICIENT);
  assert.equal(res.actions[0].id, 'btn-export-orders-csv');
});

test('HybridRetriever: supports pluggable embeddingProvider with RRF fusion', async () => {
  const mockEmbed = async (texts) =>
    texts.map((t) => [t.includes('任务包') || t.includes('计划') ? 1 : 0.1, t.includes('工单') ? 1 : 0.1]);
  const { retriever } = await buildRetriever({ embeddingProvider: mockEmbed });
  const res = await retriever.retrieve('2026 年度的任务包计划总绩效是多少？', { intent: INTENT_TYPES.CONTENT_QA });
  assert.equal(res.evidenceAssessment.status, EVIDENCE_STATUS.SUFFICIENT);
  assert.equal(res.chunks[0].id, 'sec-plan-caliber');
});

test('HybridRetriever: detects action ambiguity for underspecified export query', async () => {
  const { retriever } = await buildRetriever();
  const res = await retriever.retrieve('怎么导出？', { intent: INTENT_TYPES.ACTION_GUIDE });
  assert.equal(res.evidenceAssessment.status, EVIDENCE_STATUS.AMBIGUOUS);
  assert.ok(res.evidenceAssessment.candidates.length >= 2);
  const candidateIds = res.evidenceAssessment.candidates.map((c) => c.id);
  assert.ok(candidateIds.includes('btn-export-orders-csv'));
  assert.ok(candidateIds.includes('btn-export-rag-zip'));
});

test('HybridRetriever: detects content ambiguity for dual performance caliber query', async () => {
  const { retriever } = await buildRetriever();
  const res = await retriever.retrieve('绩效口径是多少？', { intent: INTENT_TYPES.CONTENT_QA });
  assert.equal(res.evidenceAssessment.status, EVIDENCE_STATUS.AMBIGUOUS);
  const candidateIds = res.evidenceAssessment.candidates.map((c) => c.id);
  assert.ok(candidateIds.includes('sec-plan-caliber'));
  assert.ok(candidateIds.includes('sec-order-caliber'));
});

test('HybridRetriever: disambiguates when caliber modifier is specified (plan caliber)', async () => {
  const { retriever } = await buildRetriever();
  const res = await retriever.retrieve('任务包计划绩效口径是多少？', { intent: INTENT_TYPES.CONTENT_QA });
  assert.equal(res.evidenceAssessment.status, EVIDENCE_STATUS.SUFFICIENT);
  assert.equal(res.chunks[0].id, 'sec-plan-caliber');
});

test('HybridRetriever: identifies INSUFFICIENT_EVIDENCE when AI transform bonus coefficient is asked', async () => {
  const { retriever } = await buildRetriever();
  const res = await retriever.retrieve('AI 转型专项超额完成任务包的额外奖金系数是多少？', { intent: INTENT_TYPES.CONTENT_QA });
  assert.equal(res.evidenceAssessment.status, EVIDENCE_STATUS.INSUFFICIENT_EVIDENCE);
  assert.ok(res.evidenceAssessment.missingFacets.some((f) => f.includes('奖金') || f.includes('超额')));
});

test('HybridRetriever: identifies INSUFFICIENT_EVIDENCE when low-realization PM penalty rule is asked', async () => {
  const { retriever } = await buildRetriever();
  const res = await retriever.retrieve('低兑现率项目对项目经理的年度绩效扣分细则是什么？', { intent: INTENT_TYPES.CONTENT_QA });
  assert.equal(res.evidenceAssessment.status, EVIDENCE_STATUS.INSUFFICIENT_EVIDENCE);
  assert.ok(res.evidenceAssessment.missingFacets.length >= 1);
});

test('HybridRetriever: rejects OUT_OF_SCOPE queries cleanly', async () => {
  const { retriever } = await buildRetriever();
  const res1 = await retriever.retrieve('今天北京天气怎么样？', { intent: INTENT_TYPES.CONTENT_QA });
  const res2 = await retriever.retrieve('帮我写一段 Python 快速排序代码', { intent: INTENT_TYPES.CONTENT_QA });
  assert.equal(res1.evidenceAssessment.status, EVIDENCE_STATUS.OUT_OF_SCOPE);
  assert.equal(res2.evidenceAssessment.status, EVIDENCE_STATUS.OUT_OF_SCOPE);
});
