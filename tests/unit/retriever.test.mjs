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

test('HybridRetriever: synonym expansion matches download to export CSV action', async () => {
  const { retriever } = await buildRetriever();
  const res = await retriever.retrieve('怎么下载发布记录？', { intent: INTENT_TYPES.ACTION_GUIDE });
  assert.equal(res.evidenceAssessment.status, EVIDENCE_STATUS.SUFFICIENT);
  assert.equal(res.actions[0].id, 'btn-export-csv');
});

test('HybridRetriever: supports pluggable embeddingProvider with RRF fusion', async () => {
  const mockEmbed = async (texts) =>
    texts.map((t) => [t.includes('发布窗口') ? 1 : 0.1, t.includes('SLA') ? 1 : 0.1]);
  const { retriever } = await buildRetriever({ embeddingProvider: mockEmbed });
  const res = await retriever.retrieve('常规生产发布窗口是什么时候？', { intent: INTENT_TYPES.CONTENT_QA });
  assert.equal(res.evidenceAssessment.status, EVIDENCE_STATUS.SUFFICIENT);
  assert.equal(res.chunks[0].id, 'sec-release-window');
});

test('HybridRetriever: detects action ambiguity for underspecified export query', async () => {
  const { retriever } = await buildRetriever();
  const res = await retriever.retrieve('怎么导出？', { intent: INTENT_TYPES.ACTION_GUIDE });
  assert.equal(res.evidenceAssessment.status, EVIDENCE_STATUS.AMBIGUOUS);
  assert.ok(res.evidenceAssessment.candidates.length >= 2);
  const candidateIds = res.evidenceAssessment.candidates.map((c) => c.id);
  assert.ok(candidateIds.includes('btn-export-csv'));
  assert.ok(candidateIds.includes('btn-export-audit'));
});

test('HybridRetriever: detects content ambiguity for underspecified quota limit query', async () => {
  const { retriever } = await buildRetriever();
  const res = await retriever.retrieve('配额上限是多少？', { intent: INTENT_TYPES.CONTENT_QA });
  assert.equal(res.evidenceAssessment.status, EVIDENCE_STATUS.AMBIGUOUS);
  const candidateIds = res.evidenceAssessment.candidates.map((c) => c.id);
  assert.ok(candidateIds.includes('sec-api-quota'));
  assert.ok(candidateIds.includes('sec-storage-quota'));
});

test('HybridRetriever: disambiguates when modifier is specified (API quota)', async () => {
  const { retriever } = await buildRetriever();
  const res = await retriever.retrieve('API 调用配额上限是多少？', { intent: INTENT_TYPES.CONTENT_QA });
  assert.equal(res.evidenceAssessment.status, EVIDENCE_STATUS.SUFFICIENT);
  assert.equal(res.chunks[0].id, 'sec-api-quota');
});

test('HybridRetriever: identifies INSUFFICIENT_EVIDENCE when P0 SLA penalty percentage is asked', async () => {
  const { retriever } = await buildRetriever();
  const res = await retriever.retrieve('P0 故障的罚款赔付比例是多少？', { intent: INTENT_TYPES.CONTENT_QA });
  assert.equal(res.evidenceAssessment.status, EVIDENCE_STATUS.INSUFFICIENT_EVIDENCE);
  assert.ok(res.evidenceAssessment.missingFacets.some((f) => f.includes('罚款') || f.includes('赔付')));
});

test('HybridRetriever: identifies INSUFFICIENT_EVIDENCE when temporary API quota pricing is asked', async () => {
  const { retriever } = await buildRetriever();
  const res = await retriever.retrieve('API 超限后申请临时提额的收费标准是什么？', { intent: INTENT_TYPES.CONTENT_QA });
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
