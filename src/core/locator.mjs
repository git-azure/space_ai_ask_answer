// @spec ARCH-05, FUNC-04, FUNC-02, STATE-02, SEC-04
import { ERROR_CODES, buildLocateFailedNotice } from './fallback.mjs';
import { checkActionExecutionPermission } from './security.mjs';
import { LOCATOR_STATES, LocatorStateMachine } from './state-machine.mjs';
import { ASSISTANT_EVENTS } from '../sdk/event-bus.mjs';

export class CitationLocator {
  constructor({ config = {}, eventBus = null, telemetry = null, doc = null } = {}) {
    this.config = config;
    this.eventBus = eventBus;
    this.telemetry = telemetry;
    this.doc = doc;
    this.stateMachine = new LocatorStateMachine();
    this._highlightTimer = null;
    this._activeTipEl = null;
    this._activeHighlightedEl = null;
  }

  _getDoc() {
    return this.doc || (typeof document !== 'undefined' ? document : null);
  }

  _clearPreviousHighlight() {
    if (this._highlightTimer) {
      clearTimeout(this._highlightTimer);
      this._highlightTimer = null;
    }
    if (this._activeHighlightedEl) {
      this._activeHighlightedEl.classList?.remove('sai-highlight-pulse');
      this._activeHighlightedEl.removeAttribute?.('data-sai-highlighted');
      this._activeHighlightedEl = null;
    }
    if (this._activeTipEl) {
      this._activeTipEl.remove?.();
      this._activeTipEl = null;
    }
  }

  _revealHiddenContainers(anchor, doc) {
    const revealed = [];
    if (!anchor || this.config.locator?.autoExpandHidden === false) return revealed;

    if (anchor.containerTabId) {
      const tabPanel = doc.getElementById(anchor.containerTabId);
      const tabButton =
        doc.querySelector(`[role="tab"][aria-controls="${anchor.containerTabId}"]`) ||
        doc.querySelector(`[data-tab-target="${anchor.containerTabId}"]`);

      if (tabButton && typeof tabButton.click === 'function') {
        const alreadySelected = tabButton.getAttribute('aria-selected') === 'true';
        if (!alreadySelected || tabPanel?.hidden) {
          tabButton.click();
          revealed.push({ type: 'tab', id: anchor.containerTabId });
        }
      } else if (tabPanel && tabPanel.hidden) {
        tabPanel.hidden = false;
        revealed.push({ type: 'tab_panel', id: anchor.containerTabId });
      }
    }

    if (anchor.collapsibleId) {
      const detailsEl = doc.getElementById(anchor.collapsibleId);
      if (detailsEl && String(detailsEl.tagName || '').toLowerCase() === 'details' && !detailsEl.open) {
        detailsEl.open = true;
        revealed.push({ type: 'collapsible', id: anchor.collapsibleId });
      }
    }

    return revealed;
  }

  _resolveByTextQuote(textQuote, doc) {
    if (!textQuote?.exact) return null;
    const selectorList = String(this.config.contentRootSelector || 'main, #workspace-content, body')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    let root = doc.body;
    for (const sel of selectorList) {
      const found = doc.querySelector(sel);
      if (found) {
        root = found;
        break;
      }
    }
    if (!root) return null;

    const targetNeedle = textQuote.exact.replace(/\s+/g, ' ').trim();
    const candidates = [...root.querySelectorAll('[data-ai-section], section, article, details, button, a, form, select, p, li, tr')];

    let bestEl = null;
    let bestLen = Infinity;
    for (const el of candidates) {
      if (el.closest?.('#space-ai-assistant-root')) continue;
      const flatText = (el.textContent || '').replace(/\s+/g, ' ').trim();
      if (!flatText.includes(targetNeedle)) continue;
      if (textQuote.prefix && !flatText.includes(textQuote.prefix)) continue;
      if (flatText.length < bestLen) {
        bestLen = flatText.length;
        bestEl = el;
      }
    }
    return bestEl;
  }

  _resolveAnchorElement(anchor, doc) {
    if (!anchor) return { element: null, matchMethod: null };

    // L1: anchorId
    if (anchor.anchorId) {
      const byId = doc.getElementById(anchor.anchorId) || doc.querySelector(`[data-ai-id="${anchor.anchorId}"]`);
      if (byId) {
        return { element: byId, matchMethod: 'anchor_id' };
      }
    }

    // L2: cssSelector
    if (anchor.cssSelector) {
      try {
        const byCss = doc.querySelector(anchor.cssSelector);
        if (byCss) {
          return { element: byCss, matchMethod: 'css_selector' };
        }
      } catch {
        // Ignore invalid selector and continue fallback
      }
    }

    // L3: textQuote
    const byQuote = this._resolveByTextQuote(anchor.textQuote, doc);
    if (byQuote) {
      return { element: byQuote, matchMethod: 'text_quote' };
    }

    return { element: null, matchMethod: null };
  }

  _showActionSpotlightTip(targetEl, descriptor, doc) {
    if (!doc.body || typeof targetEl.getBoundingClientRect !== 'function') return;
    const rect = targetEl.getBoundingClientRect();
    const tip = doc.createElement('div');
    tip.className = 'sai-spotlight-tip';
    tip.setAttribute('data-ai-ignore', 'true');
    const perm = checkActionExecutionPermission(descriptor, this.config.security);
    const statusText = descriptor.currentState?.disabled
      ? `当前不可用：${descriptor.currentState.stateReason || '请先满足前置条件'}`
      : perm.requiresConfirmation
        ? '操作提示：请核对条件后手动点击执行'
        : '目标控件已定位';
    tip.textContent = `${descriptor.label} · ${statusText}`;

    const scrollTop = doc.defaultView?.scrollY || 0;
    const scrollLeft = doc.defaultView?.scrollX || 0;
    tip.style.top = `${Math.max(8, rect.top + scrollTop - 38)}px`;
    tip.style.left = `${Math.max(12, Math.min((doc.defaultView?.innerWidth || 1000) - 280, rect.left + scrollLeft))}px`;
    doc.body.appendChild(tip);
    this._activeTipEl = tip;
  }

  locate(target, options = {}) {
    const doc = this._getDoc();
    this.eventBus?.emit(ASSISTANT_EVENTS.CITATION_CLICKED, { target });

    this.stateMachine.reset();
    this.stateMachine.transition(LOCATOR_STATES.LOCATE_REQUESTED, 'locate_requested');

    const anchor = target?.anchor || target;
    if (!doc || !anchor) {
      this.stateMachine.transition(LOCATOR_STATES.LOCATE_DEGRADED, 'missing_doc_or_anchor');
      const notice = buildLocateFailedNotice(ERROR_CODES.ERR_CITATION_NOT_FOUND, this.config.copywriting);
      this.telemetry?.recordLocate(false, null);
      this.eventBus?.emit(ASSISTANT_EVENTS.CITATION_LOCATE_FAILED, notice);
      return { ok: false, errorCode: ERROR_CODES.ERR_CITATION_NOT_FOUND, notice };
    }

    // 1. Reveal hidden containers (Tabs / Collapsibles)
    this.stateMachine.transition(LOCATOR_STATES.REVEALING_HIDDEN_CONTAINER, 'reveal_hidden');
    const revealedContainers = this._revealHiddenContainers(anchor, doc);

    // 2. Resolve 3-tier anchor
    this.stateMachine.transition(LOCATOR_STATES.RESOLVING_ANCHOR, 'resolve_anchor');
    const { element, matchMethod } = this._resolveAnchorElement(anchor, doc);

    if (!element) {
      this.stateMachine.transition(LOCATOR_STATES.LOCATE_DEGRADED, 'anchor_not_found');
      const notice = buildLocateFailedNotice(ERROR_CODES.ERR_CITATION_NOT_FOUND, this.config.copywriting);
      this.telemetry?.recordLocate(false, null);
      this.eventBus?.emit(ASSISTANT_EVENTS.CITATION_LOCATE_FAILED, notice);
      return { ok: false, errorCode: ERROR_CODES.ERR_CITATION_NOT_FOUND, notice, revealedContainers };
    }

    // 3. Scroll into view
    this.stateMachine.transition(LOCATOR_STATES.SCROLLING, 'scroll_into_view');
    if (typeof element.scrollIntoView === 'function') {
      element.scrollIntoView({
        behavior: this.config.locator?.scrollBehavior || 'smooth',
        block: 'center'
      });
    }

    // 4. Highlight
    this.stateMachine.transition(LOCATOR_STATES.HIGHLIGHTING, 'highlight_target');
    this._clearPreviousHighlight();
    element.classList?.add('sai-highlight-pulse');
    element.setAttribute?.('data-sai-highlighted', 'true');
    this._activeHighlightedEl = element;

    const isAction = options.isAction || target?.sourceType === 'action' || Boolean(target?.actionType);
    if (isAction) {
      this._showActionSpotlightTip(
        element,
        options.actionDescriptor || target,
        doc
      );
      this.eventBus?.emit(ASSISTANT_EVENTS.ACTION_HIGHLIGHTED, {
        actionId: target.sourceId || target.id,
        matchMethod,
        revealedContainers
      });
    }

    const duration = this.config.locator?.highlightDurationMs || 3200;
    this._highlightTimer = setTimeout(() => {
      this._clearPreviousHighlight();
    }, duration);

    this.stateMachine.transition(LOCATOR_STATES.LOCATED, matchMethod);
    this.telemetry?.recordLocate(true, matchMethod);

    const result = {
      ok: true,
      matchMethod,
      revealedContainers,
      targetElementId: element.id || null,
      matchedTextPreview: (element.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80)
    };
    this.eventBus?.emit(ASSISTANT_EVENTS.CITATION_LOCATED, result);
    return result;
  }
}
