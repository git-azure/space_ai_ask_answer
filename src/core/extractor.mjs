// @spec ARCH-01, API-02, SCHEMA-01, SCHEMA-02, SCHEMA-03, SCHEMA-06, SEC-02, FUNC-02
import {
  ACTION_TYPES,
  CHUNK_TYPES,
  SAFETY_LEVELS,
  createActionDescriptor,
  createContentChunk,
  createKnowledgeSnapshot
} from './schema.mjs';
import {
  isSensitiveElement,
  redactSensitiveText,
  sanitizeUntrustedPageText
} from './security.mjs';

function fnv1aHash(str) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function normalizeWhitespace(text) {
  return String(text || '')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function parseManifestFromDoc(doc) {
  if (!doc || typeof doc.querySelectorAll !== 'function') return null;
  const scripts = doc.querySelectorAll('script[type="application/space-ai-manifest+json"]');
  let merged = null;
  for (const script of scripts) {
    try {
      const data = JSON.parse(script.textContent || '{}');
      merged = merged
        ? {
            ...merged,
            ...data,
            glossary: { ...(merged.glossary || {}), ...(data.glossary || {}) },
            chunkOverrides: { ...(merged.chunkOverrides || {}), ...(data.chunkOverrides || {}) },
            actionOverrides: { ...(merged.actionOverrides || {}), ...(data.actionOverrides || {}) }
          }
        : data;
    } catch {
      // Ignore malformed manifest blocks safely
    }
  }
  return merged;
}

function matchesAnySelector(el, selectors = []) {
  if (!el || typeof el.matches !== 'function') return false;
  for (const sel of selectors) {
    try {
      if (el.matches(sel)) return true;
    } catch {
      // Ignore invalid selector
    }
  }
  return false;
}

function findAncestorContainerInfo(el) {
  let containerTabId = null;
  let collapsibleId = null;
  let cur = el;
  while (cur && cur.nodeType === 1) {
    if (!collapsibleId && String(cur.tagName || '').toLowerCase() === 'details' && cur.id) {
      collapsibleId = cur.id;
    }
    if (!containerTabId) {
      const role = cur.getAttribute?.('role');
      const isTabPanel = role === 'tabpanel' || cur.hasAttribute?.('data-tab-panel');
      if (isTabPanel) {
        containerTabId = cur.getAttribute?.('data-tab-id') || cur.id || null;
      }
    }
    cur = cur.parentElement;
  }
  return { containerTabId, collapsibleId };
}

const BLOCK_TAGS = new Set([
  'p', 'div', 'section', 'article', 'li', 'ul', 'ol', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'summary', 'details', 'table', 'thead', 'tbody', 'tr', 'blockquote', 'aside', 'header', 'footer', 'br'
]);

function extractCleanTextFromNode(node, ignoreSelectors, securityConfig, securityFindings) {
  if (!node) return '';
  if (node.nodeType === 3) {
    return (node.nodeValue || '').replace(/\s+/g, ' ');
  }
  if (node.nodeType !== 1) return '';

  const tag = String(node.tagName || '').toLowerCase();
  if (['script', 'style', 'noscript', 'template', 'svg'].includes(tag)) {
    return '';
  }
  if (matchesAnySelector(node, ignoreSelectors) || isSensitiveElement(node)) {
    return '';
  }

  if (tag === 'br') return '\n';

  // Skip raw values inside inputs when serializing chunk text
  if (['input', 'textarea'].includes(tag)) {
    return '';
  }
  if (tag === 'select') {
    const label = node.getAttribute?.('aria-label') || node.getAttribute?.('name') || '';
    return label ? `[${label}]` : '';
  }

  if (tag === 'tr') {
    const cells = [];
    for (const child of node.children || []) {
      const cText = normalizeWhitespace(extractCleanTextFromNode(child, ignoreSelectors, securityConfig, securityFindings));
      if (cText) cells.push(cText);
    }
    return cells.length ? `${cells.join(' | ')}\n` : '';
  }

  let acc = '';
  for (const child of node.childNodes || []) {
    const childTag = child.nodeType === 1 ? String(child.tagName || '').toLowerCase() : '';
    const isBlockChild = child.nodeType === 1 && BLOCK_TAGS.has(childTag);
    const piece = extractCleanTextFromNode(child, ignoreSelectors, securityConfig, securityFindings);
    if (!piece) continue;
    if (isBlockChild) {
      acc = `${acc}\n${piece}\n`;
    } else {
      acc += piece;
    }
  }

  if (BLOCK_TAGS.has(tag)) {
    return `\n${acc}\n`;
  }
  return acc;
}

function applySecurityCleaning(rawText, securityConfig, securityFindings, sourceId) {
  const normalized = normalizeWhitespace(rawText);
  const redacted = redactSensitiveText(normalized, securityConfig);
  if (redacted.redactedCount > 0) {
    securityFindings.push({ type: 'redacted_sensitive', sourceId, count: redacted.redactedCount });
  }
  const sanitized = sanitizeUntrustedPageText(redacted.text, securityConfig);
  if (sanitized.injectionDetected) {
    securityFindings.push({ type: 'prompt_injection_filtered', sourceId, patterns: sanitized.patterns });
  }
  return sanitized.sanitizedText;
}

function extractTableStructuredData(sectionEl, ignoreSelectors, securityConfig, securityFindings, sourceId) {
  const table = sectionEl.tagName?.toLowerCase() === 'table' ? sectionEl : sectionEl.querySelector?.('table');
  if (!table) return null;

  const headers = [];
  for (const th of table.querySelectorAll('thead th')) {
    headers.push(applySecurityCleaning(th.textContent || '', securityConfig, securityFindings, sourceId));
  }

  const rows = [];
  for (const tr of table.querySelectorAll('tbody tr')) {
    if (matchesAnySelector(tr, ignoreSelectors) || isSensitiveElement(tr)) continue;
    const rowObj = {};
    const cells = [...tr.children];
    cells.forEach((cell, idx) => {
      const key = headers[idx] || `col_${idx + 1}`;
      rowObj[key] = applySecurityCleaning(cell.textContent || '', securityConfig, securityFindings, sourceId);
    });
    if (Object.keys(rowObj).length > 0) rows.push(rowObj);
  }

  return rows.length > 0 ? { type: 'table', headers, rows } : null;
}

function computeCssSelector(el, indexFallback) {
  if (!el) return null;
  if (el.id) return `#${el.id}`;
  const aiId = el.getAttribute?.('data-ai-id');
  if (aiId) return `[data-ai-id="${aiId}"]`;
  const tag = String(el.tagName || 'div').toLowerCase();
  const name = el.getAttribute?.('name');
  if (name) return `${tag}[name="${name}"]`;
  return `${tag}:nth-of-type(${indexFallback + 1})`;
}

function buildTextQuote(cleanText) {
  const flat = cleanText.replace(/\s+/g, ' ').trim();
  if (!flat) return { exact: '', prefix: '', suffix: '' };
  const exact = flat.slice(0, 48);
  const suffix = flat.slice(48, 72);
  return { exact, prefix: '', suffix };
}

function inferActionType(el) {
  const explicit = el.getAttribute?.('data-ai-action-type');
  if (explicit) return explicit;
  const tag = String(el.tagName || '').toLowerCase();
  const role = el.getAttribute?.('role');
  if (role === 'tab') return ACTION_TYPES.TAB;
  if (tag === 'a') return ACTION_TYPES.LINK;
  if (tag === 'form') return ACTION_TYPES.FORM;
  if (tag === 'select') return ACTION_TYPES.FILTER;
  if (tag === 'input') {
    const type = String(el.getAttribute?.('type') || 'text').toLowerCase();
    return type === 'search' ? ACTION_TYPES.FILTER : ACTION_TYPES.INPUT;
  }
  if (el.getAttribute?.('aria-haspopup') === 'dialog' || el.hasAttribute?.('data-modal-trigger')) {
    return ACTION_TYPES.MODAL_TRIGGER;
  }
  return ACTION_TYPES.BUTTON;
}

function inferSafetyLevel(el, actionType) {
  const explicit = el.getAttribute?.('data-ai-safety');
  if (explicit && Object.values(SAFETY_LEVELS).includes(explicit)) {
    return explicit;
  }
  if (actionType === ACTION_TYPES.LINK || actionType === ACTION_TYPES.TAB || actionType === ACTION_TYPES.FILTER) {
    return SAFETY_LEVELS.NAVIGATION;
  }
  if (actionType === ACTION_TYPES.FORM) {
    return SAFETY_LEVELS.MUTATING;
  }
  const text = (el.textContent || el.getAttribute?.('aria-label') || '').toLowerCase();
  if (/回滚|删除|清空|销毁|rollback|delete|remove/.test(text)) {
    return SAFETY_LEVELS.DESTRUCTIVE;
  }
  if (/提交|新建|创建|保存|submit|create|save/.test(text)) {
    return SAFETY_LEVELS.MUTATING;
  }
  return SAFETY_LEVELS.READ_ONLY;
}

export function readLiveActionState(el, doc = null) {
  if (!el) {
    return { disabled: false, value: null, visible: false, stateReason: null };
  }
  const tag = String(el.tagName || '').toLowerCase();
  const disabled = Boolean(el.disabled || el.getAttribute?.('aria-disabled') === 'true');
  const sensitive = isSensitiveElement(el);
  let value = null;
  if (!sensitive && ['input', 'select', 'textarea'].includes(tag)) {
    if (tag === 'input' && ['checkbox', 'radio'].includes(String(el.type || '').toLowerCase())) {
      value = el.checked;
    } else {
      value = el.value ?? '';
    }
  }

  let visible = true;
  let cur = el;
  while (cur && cur.nodeType === 1) {
    if (cur.hidden) {
      visible = false;
      break;
    }
    if (doc && typeof doc.defaultView?.getComputedStyle === 'function') {
      const style = doc.defaultView.getComputedStyle(cur);
      if (style && (style.display === 'none' || style.visibility === 'hidden')) {
        visible = false;
        break;
      }
    }
    cur = cur.parentElement;
  }

  return {
    disabled,
    value,
    checked: tag === 'input' && ['checkbox', 'radio'].includes(String(el.type || '').toLowerCase()) ? Boolean(el.checked) : undefined,
    required: Boolean(el.required),
    visible,
    stateReason: el.getAttribute?.('data-ai-state-reason') || null
  };
}

export class PageExtractor {
  constructor(config = {}) {
    this.config = config;
    this._observer = null;
  }

  _resolveContentRoot(doc, config) {
    const selectorList = String(config.contentRootSelector || 'main, #workspace-content, body')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    for (const sel of selectorList) {
      const found = doc.querySelector(sel);
      if (found) return found;
    }
    return doc.body;
  }

  extractFromDOM(rootEl, doc, config = this.config) {
    const targetDoc = doc || rootEl?.ownerDocument || (typeof document !== 'undefined' ? document : null);
    if (!targetDoc) {
      throw new Error('extractFromDOM requires a valid Document or DOM element.');
    }

    const contentRoot = rootEl || this._resolveContentRoot(targetDoc, config);
    const ignoreSelectors = config.ignoreSelectors || ['#space-ai-assistant-root', '[data-ai-ignore="true"]', 'script', 'style'];
    const securityConfig = config.security || { redactPII: true, redactSecrets: true, blockPromptInjection: true };
    const securityFindings = [];

    const domManifest = parseManifestFromDoc(targetDoc);
    const manifest = {
      ...(domManifest || {}),
      ...(config.manifest || {}),
      glossary: { ...(domManifest?.glossary || {}), ...(config.manifest?.glossary || {}) },
      chunkOverrides: { ...(domManifest?.chunkOverrides || {}), ...(config.manifest?.chunkOverrides || {}) },
      actionOverrides: { ...(domManifest?.actionOverrides || {}), ...(config.manifest?.actionOverrides || {}) }
    };

    const rawSections = [...contentRoot.querySelectorAll('[data-ai-section], section, article, details')];
    const leafSections = rawSections.filter((el) => {
      if (matchesAnySelector(el, ignoreSelectors) || isSensitiveElement(el)) return false;
      // Keep innermost semantic section/details unless explicitly marked data-ai-section without nested data-ai-section
      const nested = [...el.querySelectorAll('[data-ai-section], section, article, details')].filter(
        (child) => child !== el && !matchesAnySelector(child, ignoreSelectors) && !isSensitiveElement(child)
      );
      return nested.length === 0;
    });

    const sectionList = leafSections.length > 0 ? leafSections : [contentRoot];
    const chunks = [];

    sectionList.forEach((secEl, idx) => {
      const chunkId = secEl.id || secEl.getAttribute?.('data-ai-id') || `chunk_${idx + 1}`;
      const override = manifest.chunkOverrides?.[chunkId] || {};
      const headingEl = secEl.querySelector?.('h1, h2, h3, h4, summary');
      const rawTitle =
        override.title ||
        secEl.getAttribute?.('data-ai-section') ||
        headingEl?.textContent ||
        `内容片段 ${idx + 1}`;
      const title = applySecurityCleaning(rawTitle, securityConfig, securityFindings, chunkId);

      const rawText = extractCleanTextFromNode(secEl, ignoreSelectors, securityConfig, securityFindings);
      const cleanText = applySecurityCleaning(rawText, securityConfig, securityFindings, chunkId);
      if (!cleanText) return;

      const { containerTabId, collapsibleId } = findAncestorContainerInfo(secEl);
      const tabPanelTitle = containerTabId
        ? targetDoc.querySelector(`[aria-controls="${containerTabId}"], [data-tab-target="${containerTabId}"]`)?.textContent?.trim()
        : null;

      const headingPath = [tabPanelTitle, title].filter(Boolean);
      const hasTable = secEl.tagName?.toLowerCase() === 'table' || Boolean(secEl.querySelector?.('table'));
      const structuredData = hasTable
        ? extractTableStructuredData(secEl, ignoreSelectors, securityConfig, securityFindings, chunkId)
        : null;

      const keywords = [
        ...(Array.isArray(override.keywords) ? override.keywords : []),
        ...String(secEl.getAttribute?.('data-ai-keywords') || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      ];

      chunks.push(
        createContentChunk({
          id: chunkId,
          title,
          headingPath,
          chunkType: hasTable
            ? CHUNK_TYPES.TABLE
            : secEl.tagName?.toLowerCase() === 'details'
              ? CHUNK_TYPES.FAQ
              : CHUNK_TYPES.HEADING_SECTION,
          text: cleanText,
          keywords,
          structuredData,
          sourceOrder: idx,
          anchor: {
            anchorId: secEl.id || null,
            cssSelector: computeCssSelector(secEl, idx),
            textQuote: buildTextQuote(cleanText),
            containerTabId,
            collapsibleId: secEl.tagName?.toLowerCase() === 'details' ? secEl.id || collapsibleId : collapsibleId
          },
          extensions: override.extensions || {}
        })
      );
    });

    // Extract actions
    const actionEls = [...contentRoot.querySelectorAll('button, a[href], form, select, input, [role="tab"], [data-ai-action]')];
    const actions = [];
    const seenActionIds = new Set();

    actionEls.forEach((el, idx) => {
      if (matchesAnySelector(el, ignoreSelectors) || isSensitiveElement(el)) return;

      const tag = String(el.tagName || '').toLowerCase();
      // Form inputs without explicit data-ai-action are captured inside their parent form's parameters
      if ((tag === 'input' || tag === 'textarea') && el.closest?.('form') && !el.hasAttribute?.('data-ai-action')) {
        return;
      }

      const actionId = el.id || el.getAttribute?.('data-ai-action') || `action_${idx + 1}`;
      if (seenActionIds.has(actionId)) return;
      seenActionIds.add(actionId);

      const override = manifest.actionOverrides?.[actionId] || {};
      const actionType = override.actionType || inferActionType(el);
      const rawLabel =
        override.label ||
        el.getAttribute?.('data-ai-label') ||
        el.getAttribute?.('aria-label') ||
        (tag === 'form' ? el.getAttribute?.('name') || '提交表单' : el.textContent) ||
        el.getAttribute?.('placeholder') ||
        actionId;
      const label = applySecurityCleaning(rawLabel, securityConfig, securityFindings, actionId);
      if (!label) return;

      const rawDesc = override.description || el.getAttribute?.('data-ai-desc') || el.getAttribute?.('title') || '';
      const description = applySecurityCleaning(rawDesc, securityConfig, securityFindings, actionId);

      const precondAttr = el.getAttribute?.('data-ai-precondition');
      const preconditions = Array.isArray(override.preconditions)
        ? override.preconditions
        : precondAttr
          ? precondAttr.split(';').map((s) => s.trim()).filter(Boolean)
          : [];

      const effects = applySecurityCleaning(
        override.effects || el.getAttribute?.('data-ai-effect') || '',
        securityConfig,
        securityFindings,
        actionId
      );

      let parameters = Array.isArray(override.parameters) ? override.parameters : [];
      if (tag === 'form' && parameters.length === 0) {
        const fields = [...el.querySelectorAll('input, select, textarea')];
        parameters = fields
          .filter((f) => !isSensitiveElement(f) && String(f.type || '').toLowerCase() !== 'submit')
          .map((f) => {
            const labelEl = f.id ? el.querySelector(`label[for="${f.id}"]`) : null;
            return {
              name: f.name || f.id || 'field',
              label: applySecurityCleaning(labelEl?.textContent || f.getAttribute?.('aria-label') || f.name || '字段', securityConfig, securityFindings, actionId),
              type: f.tagName.toLowerCase() === 'select' ? 'select' : f.type || 'text',
              required: Boolean(f.required),
              options:
                f.tagName.toLowerCase() === 'select'
                  ? [...f.options].map((o) => o.textContent.trim()).filter(Boolean)
                  : undefined
            };
          });
      }

      const relatedAttr = el.getAttribute?.('data-ai-related-chunks');
      const relatedChunkIds = Array.isArray(override.relatedChunkIds)
        ? override.relatedChunkIds
        : relatedAttr
          ? relatedAttr.split(',').map((s) => s.trim()).filter(Boolean)
          : [];

      const { containerTabId, collapsibleId } = findAncestorContainerInfo(el);
      const currentState = readLiveActionState(el, targetDoc);

      actions.push(
        createActionDescriptor({
          id: actionId,
          actionType,
          label,
          description,
          preconditions,
          parameters,
          effects,
          safetyLevel: override.safetyLevel || inferSafetyLevel(el, actionType),
          relatedChunkIds,
          currentState,
          anchor: {
            anchorId: el.id || null,
            cssSelector: computeCssSelector(el, idx),
            textQuote: { exact: label.slice(0, 48), prefix: '', suffix: '' },
            containerTabId,
            collapsibleId
          },
          extensions: override.extensions || {}
        })
      );
    });

    if (Array.isArray(manifest.extraChunks)) {
      for (const extra of manifest.extraChunks) {
        chunks.push(createContentChunk(extra));
      }
    }
    if (Array.isArray(manifest.extraActions)) {
      for (const extra of manifest.extraActions) {
        actions.push(createActionDescriptor(extra));
      }
    }

    const tabsCount = targetDoc.querySelectorAll('[role="tab"], [data-tab-target]').length;
    const rawHashSource = JSON.stringify({
      title: targetDoc.title,
      chunks: chunks.map((c) => [c.id, c.text]),
      actions: actions.map((a) => [a.id, a.label, a.currentState.disabled])
    });

    return createKnowledgeSnapshot({
      pageId: manifest.pageId || fnv1aHash(targetDoc.location?.pathname || targetDoc.title || 'workspace'),
      url: targetDoc.location?.href || '',
      title: manifest.title || targetDoc.title || '工作空间',
      contentHash: fnv1aHash(rawHashSource),
      pageMeta: {
        description: manifest.description || targetDoc.querySelector('meta[name="description"]')?.getAttribute('content') || '',
        topHeadings: chunks.slice(0, 6).map((c) => c.title),
        tabCount: tabsCount,
        chunkCount: chunks.length,
        actionCount: actions.length,
        glossary: manifest.glossary || {},
        securityFindings
      },
      chunks,
      actions
    });
  }

  extractFromData(rawData = {}, config = this.config) {
    const securityConfig = config.security || { redactPII: true, redactSecrets: true, blockPromptInjection: true };
    const securityFindings = [];

    const chunks = (rawData.chunks || []).map((c, idx) => {
      const cleanText = applySecurityCleaning(c.text || '', securityConfig, securityFindings, c.id || `chunk_${idx}`);
      return createContentChunk({
        ...c,
        title: applySecurityCleaning(c.title || '', securityConfig, securityFindings, c.id || `chunk_${idx}`),
        text: cleanText,
        anchor: c.anchor || {
          anchorId: c.id,
          cssSelector: `#${c.id}`,
          textQuote: buildTextQuote(cleanText)
        }
      });
    });

    const actions = (rawData.actions || []).map((a, idx) =>
      createActionDescriptor({
        ...a,
        label: applySecurityCleaning(a.label || '', securityConfig, securityFindings, a.id || `action_${idx}`),
        description: applySecurityCleaning(a.description || '', securityConfig, securityFindings, a.id || `action_${idx}`),
        anchor: a.anchor || {
          anchorId: a.id,
          cssSelector: `#${a.id}`,
          textQuote: { exact: (a.label || '').slice(0, 48), prefix: '', suffix: '' }
        }
      })
    );

    const hashSource = JSON.stringify({
      title: rawData.title || '',
      chunks: chunks.map((c) => [c.id, c.text]),
      actions: actions.map((a) => [a.id, a.label, a.currentState.disabled])
    });

    return createKnowledgeSnapshot({
      pageId: rawData.pageId || 'data-snapshot',
      url: rawData.url || '',
      title: rawData.title || '工作空间快照',
      contentHash: fnv1aHash(hashSource),
      pageMeta: {
        ...(rawData.pageMeta || {}),
        topHeadings: chunks.slice(0, 6).map((c) => c.title),
        chunkCount: chunks.length,
        actionCount: actions.length,
        securityFindings
      },
      chunks,
      actions
    });
  }

  refreshLiveActionStates(snapshot, doc) {
    if (!snapshot || !doc || typeof doc.querySelector !== 'function') return snapshot;
    for (const action of snapshot.actions || []) {
      const el =
        (action.anchor?.anchorId && doc.getElementById(action.anchor.anchorId)) ||
        (action.anchor?.cssSelector && doc.querySelector(action.anchor.cssSelector));
      if (el) {
        action.currentState = readLiveActionState(el, doc);
      }
    }
    return snapshot;
  }

  watch(rootEl, onChange, debounceMs = 400) {
    if (!rootEl || typeof MutationObserver === 'undefined') {
      return () => {};
    }

    let timer = null;
    const isAssistantInternalMutation = (mutation) => {
      const target = mutation.target;
      if (target?.nodeType === 1) {
        if (target.closest?.('#space-ai-assistant-root') || target.id === 'space-ai-assistant-root') {
          return true;
        }
        if (mutation.type === 'attributes' && ['data-sai-highlighted', 'class'].includes(mutation.attributeName)) {
          if (target.classList?.contains('sai-highlight-pulse') || target.hasAttribute?.('data-sai-highlighted')) {
            return true;
          }
          // Ignore class-only highlight cleanup transitions when no assistant-unrelated attributes changed
          if (mutation.attributeName === 'data-sai-highlighted') return true;
        }
      }
      return false;
    };

    this._observer = new MutationObserver((mutations) => {
      const hasRelevantMutation = mutations.some((m) => !isAssistantInternalMutation(m));
      if (!hasRelevantMutation) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        onChange();
      }, debounceMs);
    });

    this._observer.observe(rootEl, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['disabled', 'aria-disabled', 'hidden', 'open', 'aria-selected', 'data-ai-state-reason']
    });

    return () => {
      clearTimeout(timer);
      this._observer?.disconnect();
      this._observer = null;
    };
  }
}
