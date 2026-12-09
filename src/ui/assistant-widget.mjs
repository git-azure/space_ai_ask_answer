// @spec FUNC-01, FUNC-02, FUNC-03, FUNC-04, FUNC-05, SEC-01
import { escapeHtml } from '../core/security.mjs';
import { DEGRADATION_LEVELS, EVIDENCE_STATUS } from '../core/schema.mjs';
import { buildSuggestedTopicsFromSnapshot } from '../core/fallback.mjs';
import { ASSISTANT_EVENTS } from '../sdk/event-bus.mjs';

export function renderSafeMarkdown(markdown) {
  const escaped = escapeHtml(String(markdown || ''));
  const lines = escaped.split(/\r?\n/);
  const htmlParts = [];
  let inUl = false;
  let inOl = false;

  const closeLists = () => {
    if (inUl) {
      htmlParts.push('</ul>');
      inUl = false;
    }
    if (inOl) {
      htmlParts.push('</ol>');
      inOl = false;
    }
  };

  const formatInline = (text) => {
    return text
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(
        /\[(\d+)\]/g,
        '<button type="button" class="sai-cite-badge" data-ref-index="$1" title="点击跳转至页面原文">[$1]</button>'
      );
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      closeLists();
      continue;
    }
    if (line.startsWith('### ')) {
      closeLists();
      htmlParts.push(`<h3>${formatInline(line.slice(4))}</h3>`);
      continue;
    }
    if (line.startsWith('## ')) {
      closeLists();
      htmlParts.push(`<h4>${formatInline(line.slice(3))}</h4>`);
      continue;
    }
    if (/^[-*]\s+/.test(line)) {
      if (inOl) {
        htmlParts.push('</ol>');
        inOl = false;
      }
      if (!inUl) {
        htmlParts.push('<ul>');
        inUl = true;
      }
      htmlParts.push(`<li>${formatInline(line.replace(/^[-*]\s+/, ''))}</li>`);
      continue;
    }
    if (/^\d+\.\s+/.test(line)) {
      if (inUl) {
        htmlParts.push('</ul>');
        inUl = false;
      }
      if (!inOl) {
        htmlParts.push('<ol>');
        inOl = true;
      }
      htmlParts.push(`<li>${formatInline(line.replace(/^\d+\.\s+/, ''))}</li>`);
      continue;
    }
    closeLists();
    htmlParts.push(`<p>${formatInline(line)}</p>`);
  }

  closeLists();
  return `<div class="sai-markdown">${htmlParts.join('')}</div>`;
}

export class AssistantWidget {
  constructor({ assistant, doc, config }) {
    this.assistant = assistant;
    this.doc = doc;
    this.config = config;
    this.rootEl = null;
    this.drawerEl = null;
    this.launcherEl = null;
    this.messagesEl = null;
    this.toastEl = null;
    this.inspectorEl = null;
    this.settingsEl = null;
    this.inputEl = null;
    this.sendBtn = null;
    this.isOpen = false;
    this.lastTurn = null;
    this.lastLocateResult = null;
    this._unsubs = [];
  }

  _injectStylesheetIfNeeded() {
    if (this.doc.getElementById('sai-widget-stylesheet')) return;
    const link = this.doc.createElement('link');
    link.id = 'sai-widget-stylesheet';
    link.rel = 'stylesheet';
    link.href = new URL('./assistant-widget.css', import.meta.url).href;
    this.doc.head.appendChild(link);
  }

  mount() {
    if (this.rootEl) return;
    this._injectStylesheetIfNeeded();

    const mountTarget =
      (this.config.mountContainer && this.doc.querySelector(this.config.mountContainer)) || this.doc.body;

    const root = this.doc.createElement('div');
    root.id = 'space-ai-assistant-root';
    root.setAttribute('data-ai-ignore', 'true');
    root.innerHTML = `
      <button type="button" id="sai-launcher-btn" class="sai-launcher" aria-label="打开空间 AI 助手">
        <span>空间 AI 助手</span>
        <span id="sai-launcher-badge" class="sai-launcher-badge">就绪</span>
      </button>
      <aside id="sai-drawer" class="sai-drawer" aria-label="空间 AI 助手面板" hidden>
        <header class="sai-header">
          <div class="sai-header-title-wrap">
            <h2 class="sai-header-title">${escapeHtml(this.config.title || '空间 AI 助手')}</h2>
            <div id="sai-header-meta" class="sai-header-meta">正在初始化页面索引...</div>
          </div>
          <div class="sai-toolbar">
            <button type="button" id="sai-btn-reindex" class="sai-icon-btn" title="重新扫描页面">重建索引</button>
            <button type="button" id="sai-btn-reset" class="sai-icon-btn" title="重置会话">新对话</button>
            <button type="button" id="sai-btn-settings" class="sai-icon-btn" title="模型与模式配置">配置</button>
            <button type="button" id="sai-btn-inspector" class="sai-icon-btn" title="查看协议状态">检视</button>
            <button type="button" id="sai-btn-close" class="sai-icon-btn" aria-label="关闭助手">✕</button>
          </div>
        </header>

        <section id="sai-settings-panel" class="sai-subpanel" hidden>
          <div class="sai-form-grid">
            <div class="sai-field-row">
              <label for="sai-cfg-mode">推理模式</label>
              <select id="sai-cfg-mode">
                <option value="local_grounded">本地证据引擎（local_grounded，离线可用）</option>
                <option value="openai_compatible">OpenAI 兼容接口（异常自动 L1 降级）</option>
              </select>
            </div>
            <div class="sai-field-row">
              <label for="sai-cfg-endpoint">Endpoint URL（仅 openai_compatible 模式）</label>
              <input id="sai-cfg-endpoint" type="url" placeholder="https://api.openai.com/v1/chat/completions" />
            </div>
            <div class="sai-field-row">
              <label for="sai-cfg-model">模型名称</label>
              <input id="sai-cfg-model" type="text" placeholder="gpt-4o-mini" />
            </div>
            <div class="sai-field-row">
              <label for="sai-cfg-apikey">API Key（可选，仅存内存不落盘）</label>
              <input id="sai-cfg-apikey" type="password" placeholder="sk-..." />
            </div>
            <div>
              <button type="button" id="sai-cfg-save" class="sai-locate-action-btn">应用模型配置</button>
            </div>
          </div>
        </section>

        <section id="sai-inspector-panel" class="sai-subpanel" hidden>
          <div><strong>协议状态机与检索诊断</strong></div>
          <pre id="sai-inspector-pre" class="sai-inspector-pre">等待首次提问...</pre>
        </section>

        <div id="sai-toast" class="sai-toast sai-toast-info" hidden>
          <span id="sai-toast-text"></span>
          <button type="button" id="sai-toast-close" class="sai-icon-btn">知道了</button>
        </div>

        <div id="sai-messages" class="sai-messages" role="log" aria-live="polite"></div>

        <form id="sai-composer-form" class="sai-composer">
          <textarea
            id="sai-input"
            class="sai-input"
            rows="1"
            placeholder="提问页面内容或按钮用法（Enter 发送）"
            aria-label="向空间 AI 助手提问"
          ></textarea>
          <button type="submit" id="sai-send-btn" class="sai-send-btn">发送</button>
        </form>
      </aside>
    `;

    mountTarget.appendChild(root);
    this.rootEl = root;
    this.launcherEl = root.querySelector('#sai-launcher-btn');
    this.drawerEl = root.querySelector('#sai-drawer');
    this.messagesEl = root.querySelector('#sai-messages');
    this.toastEl = root.querySelector('#sai-toast');
    this.inspectorEl = root.querySelector('#sai-inspector-panel');
    this.settingsEl = root.querySelector('#sai-settings-panel');
    this.inputEl = root.querySelector('#sai-input');
    this.sendBtn = root.querySelector('#sai-send-btn');

    this._bindEvents();
    this.refreshDiagnostics();
    this._renderWelcome();
  }

  _bindEvents() {
    this.launcherEl.addEventListener('click', () => this.open());
    this.rootEl.querySelector('#sai-btn-close').addEventListener('click', () => this.close());
    this.rootEl.querySelector('#sai-btn-reset').addEventListener('click', () => {
      this.assistant.resetSession();
    });
    this.rootEl.querySelector('#sai-btn-reindex').addEventListener('click', async () => {
      await this.assistant.reindex(this.doc);
      this.showToast('页面知识与控件索引已更新。', 'info');
    });

    const settingsBtn = this.rootEl.querySelector('#sai-btn-settings');
    settingsBtn.addEventListener('click', () => {
      const nextHidden = !this.settingsEl.hidden;
      this.settingsEl.hidden = nextHidden;
      settingsBtn.classList.toggle('is-active', !nextHidden);
      if (!nextHidden) {
        this.rootEl.querySelector('#sai-cfg-mode').value = this.config.model?.mode || 'local_grounded';
        this.rootEl.querySelector('#sai-cfg-endpoint').value = this.config.model?.endpoint || '';
        this.rootEl.querySelector('#sai-cfg-model').value = this.config.model?.modelName || '';
      }
    });

    this.rootEl.querySelector('#sai-cfg-save').addEventListener('click', () => {
      const mode = this.rootEl.querySelector('#sai-cfg-mode').value;
      const endpoint = this.rootEl.querySelector('#sai-cfg-endpoint').value.trim();
      const modelName = this.rootEl.querySelector('#sai-cfg-model').value.trim();
      const apiKey = this.rootEl.querySelector('#sai-cfg-apikey').value.trim();
      this.assistant.updateModelConfig({ mode, endpoint, modelName, apiKey });
      this.settingsEl.hidden = true;
      settingsBtn.classList.remove('is-active');
      this.showToast(`已切换推理模式为：${mode}`, 'info');
      this.refreshDiagnostics();
    });

    const inspectorBtn = this.rootEl.querySelector('#sai-btn-inspector');
    inspectorBtn.addEventListener('click', () => {
      const nextHidden = !this.inspectorEl.hidden;
      this.inspectorEl.hidden = nextHidden;
      inspectorBtn.classList.toggle('is-active', !nextHidden);
      this.refreshDiagnostics();
    });

    this.rootEl.querySelector('#sai-toast-close').addEventListener('click', () => {
      this.toastEl.hidden = true;
    });

    this.rootEl.querySelector('#sai-composer-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const text = this.inputEl.value.trim();
      if (text) {
        this.inputEl.value = '';
        this.submitQuery(text);
      }
    });

    this.inputEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        const text = this.inputEl.value.trim();
        if (text) {
          this.inputEl.value = '';
          this.submitQuery(text);
        }
      }
    });

    this._unsubs.push(
      this.assistant.on(ASSISTANT_EVENTS.INDEX_UPDATED, () => this.refreshDiagnostics()),
      this.assistant.on(ASSISTANT_EVENTS.CITATION_LOCATED, (res) => {
        this.lastLocateResult = res;
        this.showToast(`已定位原文（匹配策略：${res.matchMethod}）`, 'info');
        this.refreshDiagnostics();
      }),
      this.assistant.on(ASSISTANT_EVENTS.CITATION_LOCATE_FAILED, (notice) => {
        this.lastLocateResult = notice;
        this.showToast(notice.message || '无法定位引用元素。', 'warn');
        this.refreshDiagnostics();
      })
    );
  }

  _renderWelcome() {
    this.messagesEl.innerHTML = '';
    const snap = this.assistant.getSnapshot();
    const suggestions = buildSuggestedTopicsFromSnapshot(snap, 4);
    const card = this.doc.createElement('div');
    card.className = 'sai-welcome-card';
    card.innerHTML = `
      <p class="sai-welcome-text">${escapeHtml(this.config.welcomeMessage || '')}</p>
      <div class="sai-quick-prompts"></div>
    `;
    const list = card.querySelector('.sai-quick-prompts');
    for (const q of suggestions) {
      const btn = this.doc.createElement('button');
      btn.type = 'button';
      btn.className = 'sai-quick-btn';
      btn.textContent = q;
      btn.addEventListener('click', () => this.submitQuery(q));
      list.appendChild(btn);
    }
    this.messagesEl.appendChild(card);
  }

  renderSessionReset() {
    this.lastTurn = null;
    this._renderWelcome();
    this.refreshDiagnostics();
    this.showToast('已开始新会话。', 'info');
  }

  showToast(message, level = 'info') {
    if (!this.toastEl) return;
    this.toastEl.className = `sai-toast ${level === 'warn' ? 'sai-toast-warn' : 'sai-toast-info'}`;
    this.toastEl.querySelector('#sai-toast-text').textContent = message;
    this.toastEl.hidden = false;
  }

  open() {
    if (!this.drawerEl) return;
    this.drawerEl.hidden = false;
    this.doc.body?.classList?.add('sai-drawer-open');
    this.isOpen = true;
    this.inputEl?.focus();
  }

  close() {
    if (!this.drawerEl) return;
    this.drawerEl.hidden = true;
    this.doc.body?.classList?.remove('sai-drawer-open');
    this.isOpen = false;
  }

  async submitQuery(query) {
    if (!this.isOpen) this.open();

    const userMsg = this.doc.createElement('div');
    userMsg.className = 'sai-msg sai-msg-user';
    userMsg.innerHTML = `<div class="sai-msg-bubble">${escapeHtml(query)}</div>`;
    this.messagesEl.appendChild(userMsg);

    const pendingEl = this.doc.createElement('div');
    pendingEl.className = 'sai-msg sai-msg-assistant';
    pendingEl.innerHTML = `<div class="sai-msg-bubble">正在检索当前页面内容与控件状态...</div>`;
    this.messagesEl.appendChild(pendingEl);
    this.messagesEl.scrollTop = this.messagesEl.scrollHeight;

    this.sendBtn.disabled = true;
    try {
      const turnRecord = await this.assistant.ask(query, { doc: this.doc });
      this.lastTurn = turnRecord;
      this._renderTurnResult(pendingEl, turnRecord);
      this.refreshDiagnostics();
    } catch (err) {
      pendingEl.querySelector('.sai-msg-bubble').innerHTML = `<div class="sai-status-banner sai-status-warn">${escapeHtml(
        err?.message || '处理提问时发生异常'
      )}</div>`;
    } finally {
      this.sendBtn.disabled = false;
      this.messagesEl.scrollTop = this.messagesEl.scrollHeight;
    }
  }

  _renderTurnResult(containerEl, turn) {
    const bubble = this.doc.createElement('div');
    bubble.className = 'sai-msg-bubble';
    bubble.setAttribute('data-turn-id', turn.turnId);
    bubble.setAttribute('data-evidence-status', turn.evidenceStatus);
    bubble.setAttribute('data-degradation-level', turn.degradationLevel);

    const rewriteInfo = turn.diagnostics?.rewriteInfo;
    if (rewriteInfo?.isFollowUp && rewriteInfo.rewrittenQuery && rewriteInfo.rewrittenQuery !== turn.userQuery) {
      const rw = this.doc.createElement('div');
      rw.className = 'sai-rewrite-note';
      rw.textContent = `上下文消解：${rewriteInfo.rewrittenQuery}`;
      bubble.appendChild(rw);
    }

    if (turn.degradationLevel !== DEGRADATION_LEVELS.L0 || turn.fallbackInfo?.message) {
      const banner = this.doc.createElement('div');
      banner.className = `sai-status-banner ${
        turn.degradationLevel === DEGRADATION_LEVELS.L1 || turn.evidenceStatus === EVIDENCE_STATUS.INSUFFICIENT_EVIDENCE
          ? 'sai-status-warn'
          : 'sai-status-muted'
      }`;
      banner.textContent =
        turn.fallbackInfo?.message ||
        `状态：${turn.evidenceStatus}（降级级别 ${turn.degradationLevel}）`;
      bubble.appendChild(banner);
    }

    const mdWrap = this.doc.createElement('div');
    mdWrap.innerHTML = renderSafeMarkdown(turn.answerMarkdown);
    bubble.appendChild(mdWrap);

    // Wire inline citation badges [n]
    const citByIndex = new Map((turn.citations || []).map((c) => [c.refIndex, c]));
    mdWrap.querySelectorAll('.sai-cite-badge').forEach((badge) => {
      badge.addEventListener('click', () => {
        const refIdx = Number(badge.getAttribute('data-ref-index'));
        const cit = citByIndex.get(refIdx);
        if (cit) {
          this.assistant.locateCitation(cit);
        }
      });
    });

    // Action guidance cards
    if (turn.actionSteps && turn.actionSteps.length > 0) {
      const actionList = this.doc.createElement('div');
      actionList.className = 'sai-action-list';
      for (const step of turn.actionSteps) {
        const card = this.doc.createElement('div');
        card.className = 'sai-action-card';
        card.innerHTML = `
          <div class="sai-action-top">
            <span class="sai-action-title">${escapeHtml(step.label)}</span>
            <span class="sai-state-pill ${step.disabled ? 'sai-state-disabled' : 'sai-state-enabled'}">
              ${step.disabled ? '当前已禁用' : '当前可用'}
            </span>
          </div>
          <div class="sai-action-note">${escapeHtml(
            step.disabled && step.stateReason ? step.stateReason : step.permissionNote
          )}</div>
          <button type="button" class="sai-locate-action-btn" data-locate-action-id="${escapeHtml(step.actionId)}">
            定位页面控件
          </button>
        `;
        card.querySelector('.sai-locate-action-btn').addEventListener('click', () => {
          this.assistant.highlightAction(step.actionId);
        });
        actionList.appendChild(card);
      }
      bubble.appendChild(actionList);
    }

    // Bottom citation chips
    if (turn.citations && turn.citations.length > 0) {
      const citWrap = this.doc.createElement('div');
      citWrap.className = 'sai-citations-wrap';
      for (const cit of turn.citations) {
        const chip = this.doc.createElement('button');
        chip.type = 'button';
        chip.className = 'sai-citation-chip';
        chip.setAttribute('data-ref-index', String(cit.refIndex));
        chip.setAttribute('data-source-id', cit.sourceId);
        chip.textContent = `[${cit.refIndex}] ${cit.title}`;
        chip.addEventListener('click', () => {
          this.assistant.locateCitation(cit);
        });
        citWrap.appendChild(chip);
      }
      bubble.appendChild(citWrap);
    }

    // Ambiguity clarification chips
    if (turn.clarificationOptions && turn.clarificationOptions.length > 0) {
      const clarifyGroup = this.doc.createElement('div');
      clarifyGroup.className = 'sai-chip-group';
      for (const opt of turn.clarificationOptions) {
        const btn = this.doc.createElement('button');
        btn.type = 'button';
        btn.className = 'sai-clarify-chip';
        btn.textContent = opt.label;
        btn.addEventListener('click', () => this.submitQuery(opt.query));
        clarifyGroup.appendChild(btn);
      }
      bubble.appendChild(clarifyGroup);
    }

    // Follow-up suggestions
    if (turn.followUpSuggestions && turn.followUpSuggestions.length > 0) {
      const fuGroup = this.doc.createElement('div');
      fuGroup.className = 'sai-chip-group';
      for (const suggestion of turn.followUpSuggestions) {
        const btn = this.doc.createElement('button');
        btn.type = 'button';
        btn.className = 'sai-followup-chip';
        btn.textContent = suggestion;
        btn.addEventListener('click', () => this.submitQuery(suggestion));
        fuGroup.appendChild(btn);
      }
      bubble.appendChild(fuGroup);
    }

    containerEl.innerHTML = '';
    containerEl.appendChild(bubble);
  }

  refreshDiagnostics() {
    const snap = this.assistant.getSnapshot();
    const state = this.assistant.getState();
    const metrics = this.assistant.getTelemetrySummary();
    const chunkCount = snap?.chunks?.length || 0;
    const actionCount = snap?.actions?.length || 0;

    const metaEl = this.rootEl?.querySelector('#sai-header-meta');
    if (metaEl) {
      metaEl.textContent = `已索引 ${chunkCount} 个内容块 · ${actionCount} 个交互控件 · ${this.config.model?.mode}`;
    }

    const badgeEl = this.rootEl?.querySelector('#sai-launcher-badge');
    if (badgeEl) {
      badgeEl.textContent = `${chunkCount + actionCount} 项`;
    }

    const preEl = this.rootEl?.querySelector('#sai-inspector-pre');
    if (preEl) {
      preEl.textContent = JSON.stringify(
        {
          turnState: state.turnState,
          locatorState: state.locatorState,
          modelMode: this.config.model?.mode,
          contentHash: snap?.contentHash,
          lastTurn: this.lastTurn
            ? {
                intent: this.lastTurn.intent,
                evidenceStatus: this.lastTurn.evidenceStatus,
                degradationLevel: this.lastTurn.degradationLevel,
                rewrittenQuery: this.lastTurn.rewrittenQuery,
                stateTrace: this.lastTurn.diagnostics?.stateTrace,
                evidenceAssessment: this.lastTurn.diagnostics?.evidenceAssessment
              }
            : null,
          lastLocateResult: this.lastLocateResult,
          telemetrySummary: metrics
        },
        null,
        2
      );
    }
  }

  unmount() {
    this.doc.body?.classList?.remove('sai-drawer-open');
    for (const unsub of this._unsubs) {
      unsub?.();
    }
    this._unsubs = [];
    this.rootEl?.remove();
    this.rootEl = null;
  }
}
