// @spec ARCH-02, SEC-02, SCHEMA-06
import { DocIntelligenceEngine } from '../src/doc-manager/engine.mjs';
import { LOBSTER_PROMPT_TEMPLATES, STOCK_DOCUMENTS } from '../src/doc-manager/stock-corpus.mjs';
import { BUSINESS_LINES, DOC_CATEGORIES, inferMetadataFromContent, validateDocName, WAREHOUSES } from '../src/doc-manager/standard.mjs';
import { escapeHtml } from '../src/core/security.mjs';

const engine = new DocIntelligenceEngine(STOCK_DOCUMENTS);
window.__docIntelligenceEngine = engine;

function showToast(msg) {
  const toast = document.getElementById('dm-toast');
  if (!toast) return;
  toast.textContent = msg;
  toast.hidden = false;
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => {
    toast.hidden = true;
  }, 3400);
}

function downloadTextFile(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function highlightTerms(text, terms = []) {
  let escaped = escapeHtml(text);
  const cleanTerms = [...new Set(terms.filter((t) => t && t.length >= 2))].sort((a, b) => b.length - a.length).slice(0, 8);
  for (const term of cleanTerms) {
    const safeTerm = escapeHtml(term).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (!safeTerm) continue;
    escaped = escaped.replace(new RegExp(safeTerm, 'gi'), (m) => `<mark>${m}</mark>`);
  }
  return escaped;
}

function renderKpis() {
  const stats = engine.getStats();
  document.getElementById('kpi-total-docs').textContent = String(stats.totalDocs);
  document.getElementById('kpi-total-slices').textContent = String(stats.totalSlices);
  const compEl = document.getElementById('kpi-compliance-rate');
  compEl.textContent = `${stats.complianceRatePct}%`;
  compEl.classList.toggle('is-alert', stats.complianceRatePct < 95);
  document.getElementById('kpi-noncompliant-hint').textContent =
    stats.nonCompliantDocs > 0
      ? `识别 ${stats.nonCompliantDocs} 份历史非标命名，可在「自动归档」一键规范化`
      : '存量与增量文档已 100% 符合统一 8 段命名规范';
  document.getElementById('kpi-warehouses').textContent = `${stats.byWarehouse['W1-INTERNAL'] || 0} / ${stats.byWarehouse['W2-EXTERNAL'] || 0}`;
}

function renderSearchResults() {
  const query = document.getElementById('dm-search-input')?.value || '';
  const filters = {
    warehouse: document.getElementById('dm-filter-warehouse')?.value || 'ALL',
    businessLineCode: document.getElementById('dm-filter-line')?.value || 'ALL',
    docCategoryCode: document.getElementById('dm-filter-category')?.value || 'ALL',
    complianceFilter: document.getElementById('dm-filter-compliance')?.value || 'ALL'
  };

  const results = engine.search(query, filters);
  const statusEl = document.getElementById('dm-search-status');
  const listEl = document.getElementById('dm-results-list');
  if (!statusEl || !listEl) return;

  statusEl.textContent = query.trim()
    ? `自然语言检索「${query.trim()}」共匹配 ${results.length} 份已索引文档（按混合相关性及 ARCHIVED 权重排序）：`
    : `当前条件展示 ${results.length} 份已索引存量/增量文档：`;

  if (results.length === 0) {
    listEl.innerHTML = '<div class="dm-doc-card">未检索到匹配的文档，请放宽筛选条件或换一组业务关键词重试。</div>';
    return;
  }

  listEl.innerHTML = results
    .map((item) => {
      const { doc, bestSlice, matchedTerms, similarPreview } = item;
      const lineName = BUSINESS_LINES[doc.businessLineCode]?.name || doc.businessLineCode;
      const catName = DOC_CATEGORIES[doc.docCategoryCode]?.name || doc.docCategoryCode;
      const whBadgeClass = doc.warehouse === 'W2-EXTERNAL' ? 'dm-badge-w2' : 'dm-badge-w1';
      const compBadge = doc.validation.compliant
        ? '<span class="dm-badge dm-badge-ok">标准命名 100分</span>'
        : `<span class="dm-badge dm-badge-warn">非标命名 (${doc.validation.score}分 · 建议纠偏)</span>`;
      const simText =
        similarPreview && similarPreview.length > 0
          ? `相似参考：${similarPreview.map((s) => `${s.doc.title} (${s.similarityPct}%)`).join(' / ')}`
          : '暂无跨项目强相似参考';

      return `
        <article class="dm-doc-card" data-doc-id="${escapeHtml(doc.docId)}">
          <div class="dm-doc-header">
            <h3 class="dm-doc-title">${highlightTerms(doc.title, matchedTerms)}</h3>
            <div class="dm-badges">
              <span class="dm-badge ${whBadgeClass}">${escapeHtml(doc.warehouse)}</span>
              <span class="dm-badge dm-badge-meta">${escapeHtml(doc.businessLineCode)} · ${escapeHtml(lineName)}</span>
              <span class="dm-badge dm-badge-meta">${escapeHtml(doc.docCategoryCode)} · ${escapeHtml(catName)}</span>
              <span class="dm-badge dm-badge-meta">${escapeHtml(doc.lifecycleStatus)}</span>
              ${compBadge}
            </div>
          </div>
          <div class="dm-path-line">
            <strong>文件名：</strong>${escapeHtml(doc.fileName)}<br/>
            <strong>标准路径：</strong>${escapeHtml(doc.archivePath)} · <strong>来源：</strong>${escapeHtml(doc.sourceChannel)} · <strong>署名：</strong>${escapeHtml(doc.owner)}
          </div>
          <div class="dm-slice-box">
            <strong>[切片 #${bestSlice.sliceIndex}] </strong>${highlightTerms(bestSlice.text, matchedTerms)}
          </div>
          <div class="dm-doc-footer">
            <div>
              <div class="dm-tags" style="margin-bottom:4px;">
                ${(doc.tags || []).map((t) => `<span class="dm-tag">#${escapeHtml(t)}</span>`).join('')}
              </div>
              <div style="font-size:12px;color:var(--ws-text-muted);">${escapeHtml(simText)}</div>
            </div>
            <button type="button" class="ws-btn ws-btn-open-detail" data-doc-id="${escapeHtml(doc.docId)}">详情与 Top-3 相似推荐 →</button>
          </div>
        </article>
      `;
    })
    .join('');

  listEl.querySelectorAll('.ws-btn-open-detail').forEach((btn) => {
    btn.addEventListener('click', () => openDocDetail(btn.getAttribute('data-doc-id')));
  });
}

function openDocDetail(docId) {
  const doc = engine.documents.find((d) => d.docId === docId);
  if (!doc) return;
  const drawer = document.getElementById('dm-detail-drawer');
  const titleEl = document.getElementById('dm-detail-title');
  const fileEl = document.getElementById('dm-detail-filename');
  const bodyEl = document.getElementById('dm-detail-body');
  if (!drawer || !titleEl || !bodyEl) return;

  const similarList = engine.findSimilarDocuments(doc.docId, { topK: 3, excludeDocId: doc.docId });
  const topPrompt = similarList[0]?.reusePrompt || `基于归档文档「${doc.fileName}」起草类似交付初稿，保留核心指标并标明责任人署名。`;

  titleEl.textContent = doc.title;
  fileEl.textContent = `${doc.archivePath}${doc.fileName} · 密级 ${doc.securityTier} · 一级目录：${doc.catalogL1}`;

  bodyEl.innerHTML = `
    <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:14px;">
      <span class="dm-badge dm-badge-w1">${escapeHtml(WAREHOUSES[doc.warehouse]?.label || doc.warehouse)}</span>
      <span class="dm-badge dm-badge-meta">载体：${escapeHtml(doc.projectOrOrderId)}</span>
      <span class="dm-badge dm-badge-meta">版本：${escapeHtml(doc.version)} · ${escapeHtml(doc.lifecycleStatus)}</span>
      <span class="dm-badge dm-badge-meta">署名：${escapeHtml(doc.owner)}</span>
      <span class="dm-badge ${doc.validation.compliant ? 'dm-badge-ok' : 'dm-badge-warn'}">命名评分：${doc.validation.score} 分</span>
    </div>

    <h3 style="font-size:14.5px;margin:0 0 8px 0;color:var(--ws-accent);">语义切片全文（${doc.slices.length} 个切片已索引）</h3>
    ${doc.slices.map((s) => `<div class="dm-slice-box"><strong>#S${s.sliceIndex}</strong> ${escapeHtml(s.text)}</div>`).join('')}

    <h3 style="font-size:14.5px;margin:18px 0 8px 0;color:var(--ws-accent);">Top-3 相似历史归档文档推荐（防重复造轮子）</h3>
    ${
      similarList.length === 0
        ? '<p style="font-size:13px;">暂未匹配到高相似度的跨文档参考。</p>'
        : similarList
            .map(
              (s) => `
          <div class="dm-legacy-item">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <strong style="font-size:13.5px;">${escapeHtml(s.doc.title)}</strong>
              <span class="dm-badge dm-badge-ok">相似度 ${s.similarityPct}%</span>
            </div>
            <div class="dm-sim-meter"><div class="dm-sim-fill" style="width:${s.similarityPct}%"></div></div>
            <div style="font-size:12px;color:var(--ws-text-secondary);">${escapeHtml(s.reuseReason)}</div>
          </div>`
            )
            .join('')
    }

    <div style="margin-top:14px;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
        <strong style="font-size:13px;">龙虾窗口 / 智能交付启动包复用提示词：</strong>
        <button type="button" id="dm-detail-copy-prompt" class="ws-btn">复制复用提示词</button>
      </div>
      <pre class="dm-prompt-box">${escapeHtml(topPrompt)}</pre>
    </div>
  `;

  drawer.hidden = false;
  document.getElementById('dm-detail-copy-prompt')?.addEventListener('click', () => {
    navigator.clipboard?.writeText(topPrompt).catch(() => {});
    showToast('已复制该文档对应的龙虾窗口复用提示词，可直接粘贴至对话窗口生成初稿。');
  });
}

function renderSimilarRecommendations() {
  const draftText = document.getElementById('dm-draft-textarea')?.value?.trim() || '';
  const grid = document.getElementById('dm-similar-results');
  const promptWrap = document.getElementById('dm-reuse-prompt-wrap');
  const promptOut = document.getElementById('dm-reuse-prompt-output');
  if (!grid || !promptWrap || !promptOut) return;

  if (!draftText) {
    showToast('请先输入新任务需求描述或大纲文本');
    return;
  }

  const recs = engine.findSimilarDocuments(draftText, { topK: 3 });
  if (recs.length === 0) {
    grid.innerHTML = '<div class="dm-doc-card">暂无高相似历史参考，建议按全新专题创建并归档沉淀！</div>';
    promptWrap.hidden = true;
    return;
  }

  grid.innerHTML = recs
    .map(
      (item, idx) => `
      <div class="dm-sim-card">
        <div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
            <span class="dm-badge dm-badge-w1">推荐 #${idx + 1}</span>
            <span class="dm-badge dm-badge-ok">相似度 ${item.similarityPct}%</span>
          </div>
          <h3 style="margin:0 0 6px 0;font-size:15px;font-family:var(--ws-serif);">${escapeHtml(item.doc.title)}</h3>
          <div class="dm-sim-meter"><div class="dm-sim-fill" style="width:${item.similarityPct}%"></div></div>
          <p style="font-size:12.5px;color:var(--ws-text-secondary);margin:6px 0;">${escapeHtml(item.reuseReason)}</p>
          <p style="font-size:12px;color:var(--ws-text-muted);margin:0;">归档路径：${escapeHtml(item.doc.archivePath)}</p>
        </div>
        <button type="button" class="ws-btn dm-sim-open-btn" data-doc-id="${escapeHtml(item.doc.docId)}">查看切片骨架与原文 →</button>
      </div>`
    )
    .join('');

  grid.querySelectorAll('.dm-sim-open-btn').forEach((b) => {
    b.addEventListener('click', () => openDocDetail(b.getAttribute('data-doc-id')));
  });

  promptOut.textContent = recs[0].reusePrompt;
  promptWrap.hidden = false;
}

function refreshArchiveDiagnostics() {
  const rawName = document.getElementById('dm-raw-filename')?.value || '';
  const title = document.getElementById('dm-doc-title')?.value || '';
  const projectOrOrderId = document.getElementById('dm-ref-id')?.value || '';
  const businessLineCode = document.getElementById('dm-line')?.value || 'CX';
  const docCategoryCode = document.getElementById('dm-category')?.value || 'FA';
  const owner = document.getElementById('dm-owner')?.value || '赵凯';
  const securityTier = document.getElementById('dm-security-tier')?.value || 'S2';
  const content = document.getElementById('dm-doc-content')?.value || '';

  const val = validateDocName(rawName);
  const inferred = inferMetadataFromContent(rawName, content, {
    title,
    projectOrOrderId,
    businessLineCode,
    docCategoryCode,
    owner,
    securityTier
  });

  const scoreEl = document.getElementById('dm-name-score');
  const issuesEl = document.getElementById('dm-name-issues');
  const sugNameEl = document.getElementById('dm-suggested-name');
  const sugPathEl = document.getElementById('dm-suggested-path');

  if (scoreEl) {
    scoreEl.textContent = `${val.score} 分 ${val.compliant ? '（完全合规）' : '（需按标准修正）'}`;
    scoreEl.className = `dm-badge ${val.compliant ? 'dm-badge-ok' : 'dm-badge-warn'}`;
  }
  if (issuesEl) {
    issuesEl.textContent = val.issues.length > 0 ? `检出问题：${val.issues.join('；')}` : '文件名完全符合 8 段标准公式！';
    issuesEl.style.color = val.issues.length > 0 ? '#b93829' : '#0f5249';
  }
  if (sugNameEl) sugNameEl.textContent = inferred.suggestedFileName;
  if (sugPathEl) sugPathEl.textContent = inferred.suggestedArchivePath;
}

function renderLegacyPanel() {
  const container = document.getElementById('dm-legacy-list');
  const normalizeBtn = document.getElementById('dm-btn-normalize-all');
  if (!container) return;

  const legacyDocs = engine.documents.filter((d) => !d.validation.compliant);
  if (normalizeBtn) {
    normalizeBtn.disabled = legacyDocs.length === 0;
  }

  if (legacyDocs.length === 0) {
    container.innerHTML =
      '<div class="dm-legacy-item" style="border-color:#5ea89e;background:#ecf6f4;"><strong style="color:#0f5249;">全部存量及新增文档均已达成 100% 标准命名与归档路径规范！</strong></div>';
    return;
  }

  container.innerHTML = legacyDocs
    .map(
      (doc) => `
      <div class="dm-legacy-item">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
          <strong style="font-size:13.5px;">${escapeHtml(doc.title)}</strong>
          <span class="dm-badge dm-badge-warn">${doc.validation.score} 分</span>
        </div>
        <div style="font-size:12px;color:#b93829;margin-bottom:4px;"><strong>原文件名：</strong>${escapeHtml(doc.fileName)}</div>
        <div style="font-size:12px;color:#0f5249;margin-bottom:4px;"><strong>标准重命名：</strong>${escapeHtml(doc.suggestedFileName)}</div>
        <div style="font-size:11.5px;color:var(--ws-text-muted);">目标目录：${escapeHtml(doc.archivePath)}</div>
      </div>`
    )
    .join('');
}

function renderLobsterTemplates() {
  const wrap = document.getElementById('dm-prompt-cards');
  if (!wrap) return;
  wrap.innerHTML = LOBSTER_PROMPT_TEMPLATES.map(
    (tpl) => `
      <div class="dm-doc-card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">
          <h3 style="margin:0;font-size:15px;color:var(--ws-accent);">${escapeHtml(tpl.title)}</h3>
          <button type="button" class="ws-btn dm-copy-tpl-btn" data-tpl-id="${escapeHtml(tpl.id)}">复制模板</button>
        </div>
        <p style="font-size:12px;color:var(--ws-text-muted);margin:0 0 8px 0;">适用场景：${escapeHtml(tpl.targetScenario)}</p>
        <pre class="dm-prompt-box" style="margin:0;">${escapeHtml(tpl.code)}</pre>
      </div>`
  ).join('');

  wrap.querySelectorAll('.dm-copy-tpl-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tpl = LOBSTER_PROMPT_TEMPLATES.find((t) => t.id === btn.getAttribute('data-tpl-id'));
      if (tpl) {
        navigator.clipboard?.writeText(tpl.code).catch(() => {});
        showToast(`已复制提示词模板：「${tpl.title}」`);
      }
    });
  });
}

function initTabs() {
  const tabs = [...document.querySelectorAll('[role="tab"]')];
  const panels = [...document.querySelectorAll('[role="tabpanel"]')];
  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const targetId = tab.getAttribute('aria-controls');
      tabs.forEach((t) => t.setAttribute('aria-selected', t === tab ? 'true' : 'false'));
      panels.forEach((p) => {
        p.hidden = p.id !== targetId;
      });
    });
  });
}

function initInteractions() {
  initTabs();
  renderKpis();
  renderSearchResults();
  renderSimilarRecommendations();
  refreshArchiveDiagnostics();
  renderLegacyPanel();
  renderLobsterTemplates();

  document.getElementById('dm-btn-search')?.addEventListener('click', renderSearchResults);
  document.getElementById('dm-search-input')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') renderSearchResults();
  });
  document.getElementById('dm-btn-reset-search')?.addEventListener('click', () => {
    document.getElementById('dm-search-input').value = '';
    document.getElementById('dm-filter-warehouse').value = 'ALL';
    document.getElementById('dm-filter-line').value = 'ALL';
    document.getElementById('dm-filter-category').value = 'ALL';
    document.getElementById('dm-filter-compliance').value = 'ALL';
    renderSearchResults();
  });

  ['dm-filter-warehouse', 'dm-filter-line', 'dm-filter-category', 'dm-filter-compliance'].forEach((id) => {
    document.getElementById(id)?.addEventListener('change', renderSearchResults);
  });

  document.querySelectorAll('[data-nl-query]').forEach((chip) => {
    chip.addEventListener('click', () => {
      const inp = document.getElementById('dm-search-input');
      if (inp) inp.value = chip.getAttribute('data-nl-query') || '';
      renderSearchResults();
    });
  });

  document.querySelectorAll('[data-draft-preset]').forEach((chip) => {
    chip.addEventListener('click', () => {
      const area = document.getElementById('dm-draft-textarea');
      if (area) area.value = chip.getAttribute('data-draft-preset') || '';
      renderSimilarRecommendations();
    });
  });

  document.getElementById('dm-btn-find-similar')?.addEventListener('click', renderSimilarRecommendations);
  document.getElementById('dm-btn-copy-prompt')?.addEventListener('click', () => {
    const txt = document.getElementById('dm-reuse-prompt-output')?.textContent || '';
    navigator.clipboard?.writeText(txt).catch(() => {});
    showToast('已复制龙虾窗口复用提示词，可直接粘贴使用。');
  });

  ['dm-raw-filename', 'dm-doc-title', 'dm-ref-id', 'dm-line', 'dm-category', 'dm-owner', 'dm-security-tier', 'dm-doc-content'].forEach((id) => {
    document.getElementById(id)?.addEventListener('input', refreshArchiveDiagnostics);
    document.getElementById(id)?.addEventListener('change', refreshArchiveDiagnostics);
  });

  document.getElementById('dm-file-input')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const inferred = inferMetadataFromContent(file.name, text, {});
    document.getElementById('dm-raw-filename').value = file.name;
    document.getElementById('dm-doc-title').value = inferred.title;
    document.getElementById('dm-ref-id').value = inferred.projectOrOrderId;
    document.getElementById('dm-line').value = inferred.businessLineCode;
    document.getElementById('dm-category').value = inferred.docCategoryCode;
    document.getElementById('dm-doc-content').value = text.slice(0, 4000) || inferred.title;
    refreshArchiveDiagnostics();
    showToast(`已解析文件「${file.name}」，AI 已自动推断业务域并生成标准命名预览。`);
  });

  document.getElementById('dm-archive-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const useSuggestedName = Boolean(document.getElementById('dm-use-suggested-name')?.checked);
    const res = engine.ingestDocument(
      {
        fileName: document.getElementById('dm-raw-filename')?.value || '',
        title: document.getElementById('dm-doc-title')?.value || '',
        projectOrOrderId: document.getElementById('dm-ref-id')?.value || '',
        businessLineCode: document.getElementById('dm-line')?.value || 'CX',
        docCategoryCode: document.getElementById('dm-category')?.value || 'FA',
        owner: document.getElementById('dm-owner')?.value || '赵凯',
        securityTier: document.getElementById('dm-security-tier')?.value || 'S2',
        content: document.getElementById('dm-doc-content')?.value || ''
      },
      { useSuggestedName }
    );

    if (!res.ok) {
      showToast(`安全拦截：${res.message}`);
      return;
    }

    renderKpis();
    renderSearchResults();
    renderLegacyPanel();
    refreshArchiveDiagnostics();
    showToast(`已成功归档「${res.document.fileName}」并完成 ${res.document.slices.length} 个切片混合索引！`);
  });

  document.getElementById('dm-btn-normalize-all')?.addEventListener('click', () => {
    const res = engine.normalizeLegacyDocs();
    renderKpis();
    renderSearchResults();
    renderLegacyPanel();
    showToast(`存量治理完成：共规范重命名并归档 ${res.normalizedCount} 份文档，命名合规率提升至 ${res.afterRate}%。`);
  });

  document.getElementById('dm-detail-close')?.addEventListener('click', () => {
    document.getElementById('dm-detail-drawer').hidden = true;
  });

  document.getElementById('dm-btn-export-csv')?.addEventListener('click', () => {
    downloadTextFile('pack3-s15-doc-archive-manifest.csv', engine.exportManifestCsv(), 'text/csv;charset=utf-8');
    showToast('已导出全量归档索引台账（CSV）。');
  });

  document.getElementById('dm-btn-export-json')?.addEventListener('click', () => {
    downloadTextFile('pack3-s15-doc-index-bundle.json', engine.exportIndexJson(), 'application/json;charset=utf-8');
    showToast('已导出混合检索结构包（JSON）。');
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initInteractions);
} else {
  initInteractions();
}
