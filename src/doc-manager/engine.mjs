// @spec ARCH-02, ARCH-07, SEC-02, SEC-03
import { redactSensitiveText, sanitizeUntrustedPageText } from '../core/security.mjs';
import { buildSynonymMap, tokenize } from '../core/tokenizer.mjs';
import {
  BUSINESS_LINES,
  DOC_CATEGORIES,
  inferMetadataFromContent,
  LIFECYCLE_STATUSES,
  suggestArchivePath,
  suggestStandardName,
  validateDocName
} from './standard.mjs';

const DOC_SYNONYMS = {
  大模型: ['llm', '算力', '模型治理', 'ai底座', 'deepseek', '火山方舟'],
  等保: ['等级保护', '等保三级', '等保2.0', '安全合规', '政务云安全'],
  督办: ['催办', '预警', '低兑现', '滞后工单', '周例会'],
  提示词: ['prompt', '龙虾', '智能交付启动包', '复用模板'],
  归档: ['入库', '重命名', '命名标准', '规范化', '目录树'],
  复盘: ['关账', '总结', '绩效口径', '兑现率'],
  成熟度: ['对标', '央企', 'dcmm', '数字化转型'],
  生态: ['联想', '生态赋能', '联合方案', '一体机'],
  知识图谱: ['语义底座', '同义词', 'rag', '切片', '双仓']
};

const RESTRICTED_ADMIN_REGEX = /(?:ADMIN_PASSWORD\s*[:=]|成员发言排行明细原文|原始群聊消息原文明细|\/admin\s*(?:后台导出(?:口令|原文)|原始群聊导出[:：]))/i;

const STATUS_WEIGHT = {
  ARCHIVED: 1.25,
  FINAL: 1.15,
  REVIEW: 1.0,
  DRAFT: 0.85
};

function sliceDocumentContent(text = '', maxSliceLen = 320) {
  const paragraphs = String(text || '')
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  if (paragraphs.length === 0) return [];
  const slices = [];
  paragraphs.forEach((p, idx) => {
    if (p.length <= maxSliceLen) {
      slices.push({ sliceIndex: slices.length + 1, text: p });
    } else {
      for (let start = 0; start < p.length; start += maxSliceLen - 40) {
        slices.push({
          sliceIndex: slices.length + 1,
          text: p.slice(start, start + maxSliceLen)
        });
      }
    }
  });
  return slices;
}

export class DocIntelligenceEngine {
  constructor(initialDocs = []) {
    this.synonymMap = buildSynonymMap(DOC_SYNONYMS, {});
    this.documents = [];
    this.blockedAuditLog = [];
    this.reuseLookupCount = 0;
    this.df = new Map();
    this.docVectors = new Map();
    this.avgDocLen = 1;

    if (Array.isArray(initialDocs) && initialDocs.length > 0) {
      this.indexCorpus(initialDocs);
    }
  }

  _sanitizeDocument(rawDoc) {
    const rawCombined = `${rawDoc.title || ''}\n${rawDoc.summary || ''}\n${rawDoc.content || ''}`;
    if (rawDoc.securityTier === 'S4' || RESTRICTED_ADMIN_REGEX.test(rawCombined)) {
      return {
        blocked: true,
        reason: '命中 S4 红线规则（/admin 原始群聊全文、发言排行或受保护凭据），已阻止进入公共文档索引库。'
      };
    }

    const titleSec = redactSensitiveText(sanitizeUntrustedPageText(rawDoc.title || '').sanitizedText);
    const summarySec = redactSensitiveText(sanitizeUntrustedPageText(rawDoc.summary || '').sanitizedText);
    const contentSec = redactSensitiveText(sanitizeUntrustedPageText(rawDoc.content || '').sanitizedText);

    return {
      blocked: false,
      redactedCount: titleSec.redactedCount + summarySec.redactedCount + contentSec.redactedCount,
      title: titleSec.text,
      summary: summarySec.text,
      content: contentSec.text
    };
  }

  indexCorpus(rawDocs = []) {
    this.documents = [];
    for (const raw of rawDocs) {
      const check = this._sanitizeDocument(raw);
      if (check.blocked) {
        this.blockedAuditLog.push({
          fileName: raw.fileName || raw.title || 'unknown',
          reason: check.reason,
          timestamp: new Date().toISOString()
        });
        continue;
      }

      const inferred = inferMetadataFromContent(raw.fileName, check.content, raw);
      const fileName = raw.fileName || inferred.suggestedFileName;
      const validation = validateDocName(fileName);
      const docRecord = {
        docId: raw.docId || `DOC-${Date.now()}-${this.documents.length + 1}`,
        fileName,
        title: check.title || inferred.title,
        warehouse: raw.warehouse || inferred.warehouse,
        businessLineCode: raw.businessLineCode || inferred.businessLineCode,
        projectOrOrderId: raw.projectOrOrderId || inferred.projectOrOrderId,
        catalogL1: raw.catalogL1 || inferred.catalogL1,
        docCategoryCode: raw.docCategoryCode || inferred.docCategoryCode,
        version: raw.version || inferred.version,
        lifecycleStatus: LIFECYCLE_STATUSES.includes(raw.lifecycleStatus) ? raw.lifecycleStatus : 'ARCHIVED',
        securityTier: raw.securityTier || inferred.securityTier || 'S2',
        owner: raw.owner || inferred.owner || '张明',
        createdAt: raw.createdAt || '2026-12-01',
        updatedAt: raw.updatedAt || '2026-12-09',
        sourceChannel: raw.sourceChannel || inferred.sourceChannel || '智能文档中心',
        tags: Array.isArray(raw.tags) && raw.tags.length > 0 ? raw.tags : [BUSINESS_LINES[inferred.businessLineCode]?.name || '部门管理', DOC_CATEGORIES[inferred.docCategoryCode]?.name || '方案'],
        summary: check.summary || check.content.slice(0, 140),
        content: check.content,
        redactedCount: check.redactedCount,
        validation,
        suggestedFileName: validation.compliant ? fileName : suggestStandardName({ ...inferred, ...raw, title: check.title }),
        archivePath: suggestArchivePath({ ...inferred, ...raw }),
        slices: sliceDocumentContent(check.content)
      };

      this.documents.push(docRecord);
    }

    this._rebuildIndex();
    return this.getStats();
  }

  _rebuildIndex() {
    this.df = new Map();
    this.docVectors = new Map();
    let totalLen = 0;

    const tempRecords = [];
    for (const doc of this.documents) {
      const fields = [
        { text: doc.title, weight: 3.0 },
        { text: `${doc.fileName} ${doc.projectOrOrderId} ${doc.catalogL1}`, weight: 2.2 },
        { text: (doc.tags || []).join(' '), weight: 2.5 },
        { text: doc.summary, weight: 1.8 },
        { text: doc.content, weight: 1.2 }
      ];

      const tf = new Map();
      const rawTerms = new Set();
      let docLen = 0;

      for (const f of fields) {
        if (!f.text) continue;
        const toks = tokenize(f.text, { synonymMap: this.synonymMap, expandSynonyms: true });
        for (const t of toks) {
          tf.set(t, (tf.get(t) || 0) + f.weight);
          rawTerms.add(t);
          docLen += f.weight;
        }
      }

      for (const term of rawTerms) {
        this.df.set(term, (this.df.get(term) || 0) + 1);
      }

      totalLen += docLen;
      tempRecords.push({ doc, tf, rawTerms, docLen });
    }

    const N = Math.max(1, tempRecords.length);
    this.avgDocLen = Math.max(1, totalLen / N);

    for (const rec of tempRecords) {
      const tfidf = new Map();
      let normSq = 0;
      for (const [term, freq] of rec.tf.entries()) {
        const dfVal = this.df.get(term) || 1;
        const idf = Math.log(1 + (N - dfVal + 0.5) / (dfVal + 0.5));
        const val = (1 + Math.log(1 + freq)) * idf;
        tfidf.set(term, val);
        normSq += val * val;
      }
      this.docVectors.set(rec.doc.docId, {
        tf: rec.tf,
        rawTerms: rec.rawTerms,
        docLen: rec.docLen,
        tfidf,
        norm: Math.sqrt(normSq) || 1
      });
    }
  }

  _scoreBm25(docId, queryTokens, k1 = 1.4, b = 0.7) {
    const vec = this.docVectors.get(docId);
    if (!vec) return 0;
    const N = Math.max(1, this.documents.length);
    const uniqueQ = [...new Set(queryTokens)];
    let score = 0;
    for (const qt of uniqueQ) {
      const f = vec.tf.get(qt) || 0;
      if (f === 0) continue;
      const dfVal = this.df.get(qt) || 1;
      const idf = Math.log(1 + (N - dfVal + 0.5) / (dfVal + 0.5));
      const num = f * (k1 + 1);
      const den = f + k1 * (1 - b + (b * vec.docLen) / this.avgDocLen);
      score += idf * (num / den);
    }
    return score;
  }

  _cosineSparse(vecMapA, normA, vecMapB, normB) {
    if (!normA || !normB) return 0;
    let dot = 0;
    for (const [term, valA] of vecMapA.entries()) {
      const valB = vecMapB.get(term);
      if (valB) dot += valA * valB;
    }
    return dot / (normA * normB);
  }

  _buildQueryVector(text) {
    const toks = tokenize(text, { synonymMap: this.synonymMap, expandSynonyms: true });
    const tf = new Map();
    for (const t of toks) {
      tf.set(t, (tf.get(t) || 0) + 1);
    }
    const N = Math.max(1, this.documents.length);
    const tfidf = new Map();
    let normSq = 0;
    for (const [term, freq] of tf.entries()) {
      const dfVal = this.df.get(term) || 1;
      const idf = Math.log(1 + (N - dfVal + 0.5) / (dfVal + 0.5));
      const val = (1 + Math.log(1 + freq)) * idf;
      tfidf.set(term, val);
      normSq += val * val;
    }
    return { toks, tfidf, norm: Math.sqrt(normSq) || 1 };
  }

  _findBestSlice(doc, queryTokens) {
    if (!doc.slices || doc.slices.length === 0) return { sliceIndex: 1, text: doc.summary };
    const qSet = new Set(queryTokens);
    let best = doc.slices[0];
    let bestHits = -1;
    for (const sl of doc.slices) {
      const slToks = tokenize(sl.text, { synonymMap: this.synonymMap, expandSynonyms: true });
      let hits = 0;
      for (const t of slToks) {
        if (qSet.has(t)) hits += 1;
      }
      if (hits > bestHits) {
        bestHits = hits;
        best = sl;
      }
    }
    return best;
  }

  search(query = '', filters = {}) {
    const q = String(query || '').trim();
    const {
      warehouse = 'ALL',
      businessLineCode = 'ALL',
      docCategoryCode = 'ALL',
      complianceFilter = 'ALL',
      sourceChannel = 'ALL'
    } = filters;

    const filtered = this.documents.filter((doc) => {
      if (warehouse !== 'ALL' && doc.warehouse !== warehouse) return false;
      if (businessLineCode !== 'ALL' && doc.businessLineCode !== businessLineCode) return false;
      if (docCategoryCode !== 'ALL' && doc.docCategoryCode !== docCategoryCode) return false;
      if (complianceFilter === 'COMPLIANT' && !doc.validation.compliant) return false;
      if (complianceFilter === 'NON_COMPLIANT' && doc.validation.compliant) return false;
      if (sourceChannel !== 'ALL' && doc.sourceChannel !== sourceChannel) return false;
      return true;
    });

    if (!q) {
      return filtered
        .slice()
        .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))
        .map((doc) => ({
          doc,
          score: 1,
          matchedTerms: [],
          bestSlice: doc.slices[0] || { sliceIndex: 1, text: doc.summary },
          similarPreview: this.findSimilarDocuments(doc.docId, { topK: 2, excludeDocId: doc.docId, countStats: false })
        }));
    }

    const qVec = this._buildQueryVector(q);
    const qSet = new Set(qVec.toks);

    const scored = filtered
      .map((doc) => {
        const bm25 = this._scoreBm25(doc.docId, qVec.toks);
        const vec = this.docVectors.get(doc.docId);
        const cos = vec ? this._cosineSparse(qVec.tfidf, qVec.norm, vec.tfidf, vec.norm) : 0;
        const exactMatchBonus =
          doc.title.toLowerCase().includes(q.toLowerCase()) ||
          doc.projectOrOrderId.toLowerCase().includes(q.toLowerCase())
            ? 8.0
            : 0;
        const lifecycleWeight = STATUS_WEIGHT[doc.lifecycleStatus] || 1.0;
        const totalScore = (bm25 + cos * 12 + exactMatchBonus) * lifecycleWeight;

        const matchedTerms = [...qSet].filter((t) => !t.startsWith('syn:') && vec?.rawTerms.has(t)).slice(0, 8);
        return {
          doc,
          score: Number(totalScore.toFixed(3)),
          matchedTerms,
          bestSlice: this._findBestSlice(doc, qVec.toks)
        };
      })
      .filter((r) => r.score > 0.25)
      .sort((a, b) => b.score - a.score);

    return scored.map((r) => ({
      ...r,
      similarPreview: this.findSimilarDocuments(r.doc.docId, { topK: 2, excludeDocId: r.doc.docId, countStats: false })
    }));
  }

  findSimilarDocuments(targetDocIdOrText, options = {}) {
    const { topK = 3, excludeDocId = null, countStats = true } = options;
    if (countStats) this.reuseLookupCount += 1;

    const targetDoc = this.documents.find((d) => d.docId === targetDocIdOrText);
    const targetTextLower = targetDoc
      ? `${targetDoc.title} ${targetDoc.summary} ${(targetDoc.tags || []).join(' ')} ${targetDoc.content}`.toLowerCase()
      : String(targetDocIdOrText || '').toLowerCase();
    let queryTfidf;
    let queryNorm;
    let targetLine = null;
    let targetCat = null;
    let targetTags = new Set();
    let targetTitle = '';

    if (targetDoc) {
      const vec = this.docVectors.get(targetDoc.docId);
      queryTfidf = vec.tfidf;
      queryNorm = vec.norm;
      targetLine = targetDoc.businessLineCode;
      targetCat = targetDoc.docCategoryCode;
      targetTags = new Set((targetDoc.tags || []).map((t) => t.toLowerCase()));
      targetTitle = targetDoc.title;
    } else {
      const inferred = inferMetadataFromContent('', String(targetDocIdOrText || ''), {});
      const qVec = this._buildQueryVector(String(targetDocIdOrText || ''));
      queryTfidf = qVec.tfidf;
      queryNorm = qVec.norm;
      targetLine = inferred.businessLineCode;
      targetCat = inferred.docCategoryCode;
      targetTitle = String(targetDocIdOrText || '').slice(0, 48);
    }

    const domainTerms = [];
    for (const [key, list] of Object.entries(DOC_SYNONYMS)) {
      domainTerms.push(key, ...list);
    }

    const candidates = this.documents
      .filter((doc) => doc.docId !== (excludeDocId || targetDoc?.docId))
      .map((doc) => {
        const vec = this.docVectors.get(doc.docId);
        const cos = this._cosineSparse(queryTfidf, queryNorm, vec.tfidf, vec.norm);
        const lineBonus = doc.businessLineCode === targetLine ? 0.14 : 0;
        const catBonus = doc.docCategoryCode === targetCat ? 0.1 : 0;
        const sharedTagList = (doc.tags || []).filter((t) => targetTags.has(t.toLowerCase()));
        const tagBonus = sharedTagList.length * 0.08;

        const rawSim = Math.min(0.98, cos * 1.15 + lineBonus + catBonus + tagBonus);
        const docTextLower = `${doc.title} ${doc.summary} ${(doc.tags || []).join(' ')} ${doc.content}`.toLowerCase();

        const cleanShared = [];
        const seenLower = new Set();
        const pushClean = (term) => {
          const clean = String(term || '').trim();
          const low = clean.toLowerCase();
          if (clean.length < 2 || seenLower.has(low)) return;
          seenLower.add(low);
          cleanShared.push(clean);
        };

        for (const tag of doc.tags || []) {
          if (targetTags.has(tag.toLowerCase()) || targetTextLower.includes(tag.toLowerCase())) {
            pushClean(tag);
          }
        }
        for (const term of domainTerms) {
          const low = term.toLowerCase();
          if (low.length >= 2 && targetTextLower.includes(low) && docTextLower.includes(low)) {
            pushClean(term);
          }
        }
        if (cleanShared.length < 2) {
          const fallbackToks = [...vec.tfidf.entries()]
            .filter(([k]) => !k.startsWith('syn:') && queryTfidf.has(k) && k.length >= 3)
            .sort((a, b) => b[1] - a[1])
            .map(([k]) => k);
          for (const k of fallbackToks) {
            pushClean(k);
          }
        }
        const sharedKeywords = cleanShared.slice(0, 4);

        const reasons = [];
        if (doc.businessLineCode === targetLine) reasons.push(`同属 ${BUSINESS_LINES[doc.businessLineCode]?.name || ''}`);
        if (doc.docCategoryCode === targetCat) reasons.push(`同类「${DOC_CATEGORIES[doc.docCategoryCode]?.name || ''}」`);
        if (sharedKeywords.length > 0) reasons.push(`命中关键词：${sharedKeywords.slice(0, 3).join('、')}`);

        return {
          doc,
          similarity: Number(rawSim.toFixed(4)),
          similarityPct: Math.min(98, Math.max(8, Math.round(rawSim * 100))),
          sharedKeywords,
          reuseReason: reasons.join(' · ') || '语义主题高度相关',
          reusePrompt: this._buildReusePrompt(doc, targetTitle)
        };
      })
      .filter((c) => c.similarity > 0.08)
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, topK);

    return candidates;
  }

  _buildReusePrompt(historyDoc, newTaskDesc) {
    return `你正在担任昆仑数智数字化咨询中心资深顾问（严格遵循「AI 起草，人署名；系统建议，人拍板」）。
请参考内部高分归档文档「${historyDoc.fileName}」（${historyDoc.archivePath}），为新任务「${newTaskDesc || '当前待办工单'}」生成交付初稿：
1. 直接复用结构：借鉴历史文档的章节目录与核心指标口径（涉及领域：${(historyDoc.tags || []).join('、')}）；
2. 差异改写要点：结合本次目标服务对象与最新业务诉求补充定制章节，严禁照搬无关客户数据；
3. 合规声明：交付完成后须经责任人审核署名并按标准 8 段式命名归档。`;
  }

  ingestDocument(input = {}, options = {}) {
    const { useSuggestedName = true } = options;
    const securityCheck = this._sanitizeDocument(input);
    if (securityCheck.blocked) {
      this.blockedAuditLog.push({
        fileName: input.fileName || input.title || 'blocked-upload',
        reason: securityCheck.reason,
        timestamp: new Date().toISOString()
      });
      return { ok: false, errorCode: 'ERR_S4_SECURITY_BLOCKED', message: securityCheck.reason };
    }

    const inferred = inferMetadataFromContent(input.fileName, securityCheck.content, input);
    const chosenFileName = useSuggestedName ? inferred.suggestedFileName : input.fileName || inferred.suggestedFileName;
    const validation = validateDocName(chosenFileName);

    const newDoc = {
      docId: `DOC-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${String(this.documents.length + 1).padStart(3, '0')}`,
      fileName: chosenFileName,
      title: securityCheck.title || inferred.title,
      warehouse: inferred.warehouse,
      businessLineCode: inferred.businessLineCode,
      projectOrOrderId: inferred.projectOrOrderId,
      catalogL1: inferred.catalogL1,
      docCategoryCode: inferred.docCategoryCode,
      version: inferred.version,
      lifecycleStatus: inferred.lifecycleStatus || 'ARCHIVED',
      securityTier: inferred.securityTier || 'S2',
      owner: inferred.owner || '张明',
      createdAt: '2026-12-09',
      updatedAt: '2026-12-09',
      sourceChannel: input.sourceChannel || '自动归档入库',
      tags: Array.isArray(input.tags) && input.tags.length > 0
        ? input.tags
        : [BUSINESS_LINES[inferred.businessLineCode]?.name || '部门管理', DOC_CATEGORIES[inferred.docCategoryCode]?.name || '方案', 'AI归档'],
      summary: securityCheck.summary || securityCheck.content.slice(0, 140),
      content: securityCheck.content,
      redactedCount: securityCheck.redactedCount,
      validation,
      suggestedFileName: validation.compliant ? chosenFileName : inferred.suggestedFileName,
      archivePath: suggestArchivePath(inferred),
      slices: sliceDocumentContent(securityCheck.content)
    };

    this.documents.unshift(newDoc);
    this._rebuildIndex();

    return {
      ok: true,
      document: newDoc,
      validation,
      similarDocs: this.findSimilarDocuments(newDoc.docId, { topK: 3, excludeDocId: newDoc.docId, countStats: false })
    };
  }

  normalizeLegacyDocs() {
    const beforeStats = this.getStats();
    const records = [];
    for (const doc of this.documents) {
      if (!doc.validation.compliant) {
        const oldName = doc.fileName;
        const newName = suggestStandardName({
          ...doc,
          lifecycleStatus: 'ARCHIVED'
        });
        doc.fileName = newName;
        doc.suggestedFileName = newName;
        doc.lifecycleStatus = 'ARCHIVED';
        doc.archivePath = suggestArchivePath(doc);
        doc.validation = validateDocName(newName);
        records.push({
          docId: doc.docId,
          oldFileName: oldName,
          newFileName: newName,
          archivePath: doc.archivePath,
          scoreAfter: doc.validation.score
        });
      }
    }
    if (records.length > 0) {
      this._rebuildIndex();
    }
    const afterStats = this.getStats();
    return {
      normalizedCount: records.length,
      beforeRate: beforeStats.complianceRatePct,
      afterRate: afterStats.complianceRatePct,
      records
    };
  }

  getStats() {
    const totalDocs = this.documents.length;
    const totalSlices = this.documents.reduce((acc, d) => acc + (d.slices?.length || 0), 0);
    const compliantDocs = this.documents.filter((d) => d.validation.compliant).length;
    const nonCompliantDocs = totalDocs - compliantDocs;

    const byWarehouse = { 'W1-INTERNAL': 0, 'W2-EXTERNAL': 0 };
    const byBusinessLine = {};
    const byCategory = {};
    for (const d of this.documents) {
      byWarehouse[d.warehouse] = (byWarehouse[d.warehouse] || 0) + 1;
      byBusinessLine[d.businessLineCode] = (byBusinessLine[d.businessLineCode] || 0) + 1;
      byCategory[d.docCategoryCode] = (byCategory[d.docCategoryCode] || 0) + 1;
    }

    return {
      totalDocs,
      indexedDocs: totalDocs,
      indexCoveragePct: totalDocs > 0 ? 100 : 0,
      totalSlices,
      compliantDocs,
      nonCompliantDocs,
      complianceRatePct: totalDocs > 0 ? Math.round((compliantDocs / totalDocs) * 100) : 100,
      byWarehouse,
      byBusinessLine,
      byCategory,
      blockedCount: this.blockedAuditLog.length,
      reuseLookupCount: this.reuseLookupCount
    };
  }

  exportManifestCsv() {
    const header = [
      'docId', 'warehouse', 'businessLineCode', 'projectOrOrderId', 'catalogL1',
      'docCategoryCode', 'fileName', 'archivePath', 'lifecycleStatus', 'securityTier',
      'owner', 'complianceScore', 'updatedAt', 'sliceCount'
    ];
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = this.documents.map((d) => [
      d.docId, d.warehouse, d.businessLineCode, d.projectOrOrderId, d.catalogL1,
      d.docCategoryCode, d.fileName, d.archivePath, d.lifecycleStatus, d.securityTier,
      d.owner, d.validation.score, d.updatedAt, d.slices.length
    ].map(esc).join(','));
    return '\uFEFF' + [header.join(','), ...rows].join('\n');
  }

  exportIndexJson() {
    return JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        stats: this.getStats(),
        documents: this.documents.map(({ content, ...meta }) => ({ ...meta, contentPreview: content.slice(0, 160) }))
      },
      null,
      2
    );
  }
}
