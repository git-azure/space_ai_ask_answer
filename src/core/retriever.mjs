// @spec ARCH-02, API-03, FUNC-05
import { EVIDENCE_STATUS, INTENT_TYPES } from './schema.mjs';
import { buildSynonymMap, extractSubstantivePhrases, tokenize } from './tokenizer.mjs';

function cosineSimilarity(vecA, vecB) {
  if (!Array.isArray(vecA) || !Array.isArray(vecB) || vecA.length !== vecB.length || vecA.length === 0) {
    return 0;
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < vecA.length; i++) {
    dot += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

function buildBm25Store(docs, getWeightedFields, tokenizeOpts) {
  const indexedDocs = [];
  const df = new Map();
  let totalWeightedLen = 0;

  for (const doc of docs) {
    const fields = getWeightedFields(doc);
    const tf = new Map();
    const rawTerms = new Set();
    let docLen = 0;

    for (const { text, weight } of fields) {
      if (!text) continue;
      const toks = tokenize(text, tokenizeOpts);
      for (const tok of toks) {
        tf.set(tok, (tf.get(tok) || 0) + weight);
        rawTerms.add(tok);
        docLen += weight;
      }
    }

    for (const tok of rawTerms) {
      df.set(tok, (df.get(tok) || 0) + 1);
    }

    totalWeightedLen += docLen;
    indexedDocs.push({ item: doc, tf, rawTerms, docLen });
  }

  const N = Math.max(1, indexedDocs.length);
  const avgDocLen = Math.max(1, totalWeightedLen / N);

  return { indexedDocs, df, N, avgDocLen };
}

function scoreBm25(store, queryTokens, k1 = 1.4, b = 0.7) {
  const uniqueQueryTokens = [...new Set(queryTokens)];
  const results = [];

  for (const entry of store.indexedDocs) {
    let score = 0;
    const matchedTokens = [];
    for (const qTok of uniqueQueryTokens) {
      const freq = entry.tf.get(qTok) || 0;
      if (freq <= 0) continue;
      matchedTokens.push(qTok);
      const docFreq = store.df.get(qTok) || 0;
      const idf = Math.log(1 + (store.N - docFreq + 0.5) / (docFreq + 0.5));
      const tfNorm = (freq * (k1 + 1)) / (freq + k1 * (1 - b + (b * entry.docLen) / store.avgDocLen));
      score += idf * tfNorm;
    }

    if (score > 0) {
      results.push({
        item: entry.item,
        bm25Score: score,
        matchedTokens,
        rawTerms: entry.rawTerms
      });
    }
  }

  results.sort((a, bRes) => bRes.bm25Score - a.bm25Score);
  return results;
}

export class HybridRetriever {
  constructor(config = {}) {
    this.config = config;
    this.snapshot = null;
    this.synonymMap = buildSynonymMap(config.synonyms, {});
    this.vocabulary = [];
    this.chunkStore = null;
    this.actionStore = null;
    this.chunkVectors = new Map();
    this.actionVectors = new Map();
  }

  async buildIndex(snapshot) {
    this.snapshot = snapshot;
    this.synonymMap = buildSynonymMap(this.config.synonyms, snapshot?.pageMeta?.glossary || {});

    const vocabSet = new Set();
    for (const c of snapshot?.chunks || []) {
      if (c.title) vocabSet.add(c.title.toLowerCase());
      for (const kw of c.keywords || []) vocabSet.add(kw.toLowerCase());
    }
    for (const a of snapshot?.actions || []) {
      if (a.label) vocabSet.add(a.label.toLowerCase());
    }
    for (const key of Object.keys(snapshot?.pageMeta?.glossary || {})) {
      vocabSet.add(key.toLowerCase());
    }
    this.vocabulary = [...vocabSet];

    const tokOpts = {
      synonymMap: this.synonymMap,
      vocabulary: this.vocabulary,
      expandSynonyms: true
    };

    this.chunkStore = buildBm25Store(
      snapshot?.chunks || [],
      (c) => [
        { text: c.title, weight: 3.0 },
        { text: (c.headingPath || []).join(' '), weight: 2.0 },
        { text: (c.keywords || []).join(' '), weight: 2.0 },
        { text: c.text, weight: 1.0 }
      ],
      tokOpts
    );

    this.actionStore = buildBm25Store(
      snapshot?.actions || [],
      (a) => [
        { text: a.label, weight: 3.0 },
        { text: a.description, weight: 1.8 },
        { text: (a.preconditions || []).join(' '), weight: 1.6 },
        { text: a.effects, weight: 1.5 },
        { text: (a.parameters || []).map((p) => `${p.label} ${(p.options || []).join(' ')}`).join(' '), weight: 1.2 }
      ],
      tokOpts
    );

    this.chunkVectors.clear();
    this.actionVectors.clear();
    const embedFn = this.config.embeddingProvider;
    if (typeof embedFn === 'function') {
      const chunkTexts = (snapshot?.chunks || []).map((c) => `${c.title}\n${c.text}`);
      const actionTexts = (snapshot?.actions || []).map((a) => `${a.label}\n${a.description}\n${a.effects}`);
      const [cVecs, aVecs] = await Promise.all([
        chunkTexts.length ? embedFn(chunkTexts) : [],
        actionTexts.length ? embedFn(actionTexts) : []
      ]);
      (snapshot?.chunks || []).forEach((c, idx) => {
        if (Array.isArray(cVecs?.[idx])) this.chunkVectors.set(c.id, cVecs[idx]);
      });
      (snapshot?.actions || []).forEach((a, idx) => {
        if (Array.isArray(aVecs?.[idx])) this.actionVectors.set(a.id, aVecs[idx]);
      });
    }

    return {
      chunkCount: snapshot?.chunks?.length || 0,
      actionCount: snapshot?.actions?.length || 0,
      vectorEnabled: typeof embedFn === 'function'
    };
  }

  _mergeRrfAndBoost(bm25List, vectorMap, queryVector, boostIds = new Set(), boostWeight = 0.25) {
    const rrfK = this.config.retrieval?.rrfK || 60;
    const vectorRanked = [];

    if (queryVector && vectorMap.size > 0) {
      for (const entry of bm25List) {
        const vec = vectorMap.get(entry.item.id);
        if (vec) {
          vectorRanked.push({ id: entry.item.id, sim: cosineSimilarity(queryVector, vec) });
        }
      }
      vectorRanked.sort((a, b) => b.sim - a.sim);
    }

    const vecRankMap = new Map();
    vectorRanked.forEach((v, i) => vecRankMap.set(v.id, i + 1));

    return bm25List
      .map((entry, idx) => {
        const bm25Rank = idx + 1;
        const vecRank = vecRankMap.get(entry.item.id);
        const rrfScore = vecRank
          ? 1 / (rrfK + bm25Rank) + 1 / (rrfK + vecRank)
          : 1 / (rrfK + bm25Rank);
        const boost = boostIds.has(entry.item.id) ? 1 + boostWeight : 1;
        const combinedScore = entry.bm25Score * boost + rrfScore * 5;
        return {
          ...entry,
          score: Number(combinedScore.toFixed(4)),
          rawScore: Number(entry.bm25Score.toFixed(4))
        };
      })
      .sort((a, b) => b.score - a.score);
  }

  _evaluateEvidence(query, rankedChunks, rankedActions, intent, topKChunks, topKActions) {
    const minScore = this.config.retrieval?.minScore ?? 0.75;
    const sufficiencyThreshold = this.config.retrieval?.sufficiencyThreshold ?? 0.62;
    const ambiguityMargin = this.config.retrieval?.ambiguityMargin ?? 0.22;

    if ((this.snapshot?.chunks?.length || 0) === 0 && (this.snapshot?.actions?.length || 0) === 0) {
      return {
        status: EVIDENCE_STATUS.NO_RESULT,
        topScore: 0,
        substantivePhrases: [],
        matchedPhrases: [],
        missingFacets: [],
        facetCoverage: 0,
        candidates: []
      };
    }

    const topChunkScore = rankedChunks[0]?.rawScore || 0;
    const topActionScore = rankedActions[0]?.rawScore || 0;
    const topScore = Math.max(topChunkScore, topActionScore);

    const substantivePhrases = extractSubstantivePhrases(query, this.vocabulary, this.synonymMap);

    // Build token sets for top evidence items
    const topChunkItems = rankedChunks.slice(0, topKChunks);
    const topActionItems = rankedActions.slice(0, topKActions);
    const primaryChunkTerms = new Set();
    for (const c of topChunkItems.slice(0, 2)) {
      for (const t of c.rawTerms) primaryChunkTerms.add(t);
    }
    const allEvidenceTerms = new Set();
    for (const c of topChunkItems) {
      for (const t of c.rawTerms) allEvidenceTerms.add(t);
    }
    for (const a of topActionItems) {
      for (const t of a.rawTerms) allEvidenceTerms.add(t);
    }

    const matchedPhrases = [];
    const missingFacets = [];
    let ungroundedMissingCount = 0;

    for (const phrase of substantivePhrases) {
      const toks = phrase.tokens.filter((t) => !t.startsWith('syn:'));
      const synToks = phrase.tokens.filter((t) => t.startsWith('syn:'));
      const checkTokens = toks.length > 0 ? toks : phrase.tokens;

      let hitsInEvidence = 0;
      let hitsInPrimary = 0;
      for (const tok of checkTokens) {
        if (allEvidenceTerms.has(tok)) hitsInEvidence += 1;
        if (primaryChunkTerms.has(tok)) hitsInPrimary += 1;
      }
      const synMatched = synToks.some((s) => allEvidenceTerms.has(s));
      const ratio = checkTokens.length > 0 ? hitsInEvidence / checkTokens.length : 0;
      const primaryRatio = checkTokens.length > 0 ? hitsInPrimary / checkTokens.length : 0;

      // Also check direct substring inclusion in top chunks/actions labels/text
      const lowerPhrase = phrase.text.toLowerCase();
      const directHit =
        topChunkItems.some((c) => c.item.title.toLowerCase().includes(lowerPhrase) || c.item.text.toLowerCase().includes(lowerPhrase)) ||
        topActionItems.some((a) => a.item.label.toLowerCase().includes(lowerPhrase) || a.item.description.toLowerCase().includes(lowerPhrase));

      if (directHit || ratio >= 0.45 || (synMatched && ratio >= 0.2)) {
        matchedPhrases.push(phrase.text);
      } else {
        missingFacets.push(phrase.text);
        if (primaryRatio < 0.25 && ratio < 0.25) {
          ungroundedMissingCount += 1;
        }
      }
    }

    const facetCoverage =
      substantivePhrases.length > 0 ? matchedPhrases.length / substantivePhrases.length : topScore >= minScore ? 1 : 0;

    // 1. Out of scope / No result
    if (topScore < minScore || (substantivePhrases.length > 0 && matchedPhrases.length === 0)) {
      return {
        status: EVIDENCE_STATUS.OUT_OF_SCOPE,
        topScore,
        substantivePhrases: substantivePhrases.map((p) => p.text),
        matchedPhrases,
        missingFacets,
        facetCoverage,
        candidates: []
      };
    }

    // 2. Ambiguity detection:
    // 2a. Action ambiguity (e.g. "怎么导出？" matching multiple export buttons closely)
    const isActionLike = intent === INTENT_TYPES.ACTION_GUIDE || intent === INTENT_TYPES.HYBRID;
    if (rankedActions.length >= 2 && (isActionLike || rankedActions[0].rawScore >= topChunkScore)) {
      const a1 = rankedActions[0];
      const a2 = rankedActions[1];
      const diffRatio = a1.rawScore > 0 ? (a1.rawScore - a2.rawScore) / a1.rawScore : 1;
      // Check if query contains distinguishing tokens unique to a1
      const qToks = new Set(tokenize(query, { synonymMap: this.synonymMap, expandSynonyms: false }));
      const a1UniqueHits = [...qToks].filter((t) => a1.rawTerms.has(t) && !a2.rawTerms.has(t));
      if (a1.rawScore >= minScore && a2.rawScore >= minScore && diffRatio <= ambiguityMargin && a1UniqueHits.length === 0) {
        const closeActions = rankedActions
          .filter((a) => (a1.rawScore - a.rawScore) / a1.rawScore <= ambiguityMargin)
          .slice(0, 4);
        return {
          status: EVIDENCE_STATUS.AMBIGUOUS,
          ambiguityType: 'action',
          topScore,
          substantivePhrases: substantivePhrases.map((p) => p.text),
          matchedPhrases,
          missingFacets,
          facetCoverage,
          candidates: closeActions.map((entry) => ({
            id: entry.item.id,
            type: 'action',
            label: entry.item.label,
            summary: entry.item.description || entry.item.effects,
            suggestedQuery: `「${entry.item.label}」怎么操作？`
          }))
        };
      }
    }

    // 2b. Content chunk entity ambiguity (e.g. "配额上限是多少？" matching API quota & Storage quota closely)
    if (rankedChunks.length >= 2) {
      const c1 = rankedChunks[0];
      const c2 = rankedChunks[1];
      const diffRatio = c1.rawScore > 0 ? (c1.rawScore - c2.rawScore) / c1.rawScore : 1;
      const qToks = new Set(tokenize(query, { synonymMap: this.synonymMap, expandSynonyms: false }));
      const c1UniqueHits = [...qToks].filter((t) => c1.rawTerms.has(t) && !c2.rawTerms.has(t));
      // Only trigger chunk ambiguity when query is short/underspecified (no distinguishing modifier) and both chunks have distinct titles
      if (
        c1.rawScore >= minScore &&
        c2.rawScore >= minScore &&
        diffRatio <= ambiguityMargin &&
        c1UniqueHits.length === 0 &&
        c1.item.title !== c2.item.title &&
        !isActionLike
      ) {
        const closeChunks = rankedChunks
          .filter((c) => (c1.rawScore - c.rawScore) / c1.rawScore <= ambiguityMargin)
          .slice(0, 4);
        return {
          status: EVIDENCE_STATUS.AMBIGUOUS,
          ambiguityType: 'content',
          topScore,
          substantivePhrases: substantivePhrases.map((p) => p.text),
          matchedPhrases,
          missingFacets,
          facetCoverage,
          candidates: closeChunks.map((entry) => ({
            id: entry.item.id,
            type: 'chunk',
            label: entry.item.title,
            summary: entry.item.text.slice(0, 68).replace(/\s+/g, ' '),
            suggestedQuery: `请说明「${entry.item.title}」的具体内容`
          }))
        };
      }
    }

    // 3. Insufficient evidence (partial match + ungrounded gap)
    if (missingFacets.length > 0 && (facetCoverage < sufficiencyThreshold || ungroundedMissingCount > 0)) {
      return {
        status: EVIDENCE_STATUS.INSUFFICIENT_EVIDENCE,
        topScore,
        substantivePhrases: substantivePhrases.map((p) => p.text),
        matchedPhrases,
        missingFacets,
        facetCoverage,
        candidates: []
      };
    }

    // 4. Sufficient
    return {
      status: EVIDENCE_STATUS.SUFFICIENT,
      topScore,
      substantivePhrases: substantivePhrases.map((p) => p.text),
      matchedPhrases,
      missingFacets: [],
      facetCoverage,
      candidates: []
    };
  }

  async retrieve(query, options = {}) {
    if (!this.snapshot) {
      return {
        chunks: [],
        actions: [],
        evidenceAssessment: {
          status: EVIDENCE_STATUS.NO_RESULT,
          topScore: 0,
          matchedPhrases: [],
          missingFacets: [],
          facetCoverage: 0,
          candidates: []
        }
      };
    }

    const topKChunks = options.topKChunks || this.config.retrieval?.topKChunks || 5;
    const topKActions = options.topKActions || this.config.retrieval?.topKActions || 4;
    const intent = options.intent || INTENT_TYPES.CONTENT_QA;
    const boostChunkIds = new Set(options.boostChunkIds || []);
    const boostActionIds = new Set(options.boostActionIds || []);

    const queryTokens = tokenize(query, {
      synonymMap: this.synonymMap,
      vocabulary: this.vocabulary,
      expandSynonyms: true
    });

    let queryVector = null;
    if (typeof this.config.embeddingProvider === 'function' && (this.chunkVectors.size > 0 || this.actionVectors.size > 0)) {
      const qVecs = await this.config.embeddingProvider([query]);
      if (Array.isArray(qVecs?.[0])) queryVector = qVecs[0];
    }

    const bm25Chunks = scoreBm25(this.chunkStore, queryTokens);
    const bm25Actions = scoreBm25(this.actionStore, queryTokens);

    const rankedChunks = this._mergeRrfAndBoost(bm25Chunks, this.chunkVectors, queryVector, boostChunkIds, 0.15);
    const rankedActions = this._mergeRrfAndBoost(bm25Actions, this.actionVectors, queryVector, boostActionIds, 0.22);

    const evidenceAssessment = this._evaluateEvidence(query, rankedChunks, rankedActions, intent, topKChunks, topKActions);

    return {
      queryTokens,
      chunks: rankedChunks.slice(0, topKChunks).map((r) => ({ ...r.item, _score: r.score, _rawScore: r.rawScore })),
      actions: rankedActions.slice(0, topKActions).map((r) => ({ ...r.item, _score: r.score, _rawScore: r.rawScore })),
      evidenceAssessment
    };
  }
}
