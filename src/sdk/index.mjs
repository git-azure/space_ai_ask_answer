// @spec API-01, ARCH-01, ARCH-02, ARCH-03, ARCH-04, ARCH-05, ARCH-06, ARCH-07
import { resolveConfig } from './config.mjs';
import { ASSISTANT_EVENTS, EventBus } from './event-bus.mjs';
import { PageExtractor } from '../core/extractor.mjs';
import { CitationLocator } from '../core/locator.mjs';
import { ModelOrchestrator } from '../core/model-adapter.mjs';
import { HybridRetriever } from '../core/retriever.mjs';
import { SessionManager } from '../core/session.mjs';
import { TelemetryCollector } from '../core/telemetry.mjs';
import { AssistantWidget } from '../ui/assistant-widget.mjs';

export class SpaceAIAssistant {
  constructor(userConfig = {}, dependencies = {}) {
    this.config = resolveConfig(userConfig);
    this.eventBus = new EventBus();
    this.telemetry = new TelemetryCollector(this.config.onTelemetry);
    this.extractor = dependencies.extractor || new PageExtractor(this.config);
    this.retriever = dependencies.retriever || new HybridRetriever(this.config);
    this.session = dependencies.session || new SessionManager(this.config, userConfig.sessionId);
    this.locator =
      dependencies.locator ||
      new CitationLocator({
        config: this.config,
        eventBus: this.eventBus,
        telemetry: this.telemetry,
        doc: dependencies.doc || null
      });
    this.orchestrator = new ModelOrchestrator({
      config: this.config,
      retriever: this.retriever,
      session: this.session,
      eventBus: this.eventBus,
      telemetry: this.telemetry,
      fetchImpl: dependencies.fetchImpl || null
    });

    this.snapshot = null;
    this.widget = null;
    this._unwatch = null;
    this._mounted = false;
    this._snapshotData = dependencies.snapshotData || userConfig.snapshotData || null;
  }

  async mount(doc = null) {
    const targetDoc = doc || (typeof document !== 'undefined' ? document : null);
    if (this._snapshotData) {
      this.snapshot = this.extractor.extractFromData(this._snapshotData, this.config);
    } else if (targetDoc) {
      this.snapshot = this.extractor.extractFromDOM(null, targetDoc, this.config);
    } else {
      throw new Error('Either a DOM Document or snapshotData is required to mount SpaceAIAssistant.');
    }

    const indexStats = await this.retriever.buildIndex(this.snapshot);
    this.eventBus.emit(ASSISTANT_EVENTS.INDEX_BUILT, {
      pageId: this.snapshot.pageId,
      contentHash: this.snapshot.contentHash,
      ...indexStats
    });

    if (targetDoc && !this._snapshotData) {
      const rootEl = this.extractor._resolveContentRoot(targetDoc, this.config);
      this._unwatch = this.extractor.watch(
        rootEl,
        () => this.reindex(targetDoc),
        this.config.reindexDebounceMs
      );

      if (!this.config.headless) {
        this.widget = new AssistantWidget({
          assistant: this,
          doc: targetDoc,
          config: this.config
        });
        this.widget.mount();
      }
    }

    this._mounted = true;
    this.eventBus.emit(ASSISTANT_EVENTS.ASSISTANT_READY, {
      pageId: this.snapshot.pageId,
      chunkCount: this.snapshot.chunks.length,
      actionCount: this.snapshot.actions.length
    });
    return this;
  }

  async reindex(doc = null) {
    const targetDoc = doc || (typeof document !== 'undefined' ? document : null);
    let nextSnapshot;
    if (this._snapshotData) {
      nextSnapshot = this.extractor.extractFromData(this._snapshotData, this.config);
    } else if (targetDoc) {
      nextSnapshot = this.extractor.extractFromDOM(null, targetDoc, this.config);
    } else {
      return this.snapshot;
    }

    const prevHash = this.snapshot?.contentHash;
    this.snapshot = nextSnapshot;
    const stats = await this.retriever.buildIndex(this.snapshot);
    this.eventBus.emit(ASSISTANT_EVENTS.INDEX_UPDATED, {
      changed: prevHash !== this.snapshot.contentHash,
      contentHash: this.snapshot.contentHash,
      ...stats
    });
    this.widget?.refreshDiagnostics?.();
    return this.snapshot;
  }

  updateSnapshotData(rawData) {
    this._snapshotData = rawData;
    return this.reindex();
  }

  async ask(query, options = {}) {
    if (!this._mounted) {
      await this.mount(options.doc || null);
    }
    const targetDoc = options.doc || (typeof document !== 'undefined' ? document : null);
    if (targetDoc && !this._snapshotData) {
      this.extractor.refreshLiveActionStates(this.snapshot, targetDoc);
    }
    return this.orchestrator.runTurn({
      query,
      snapshot: this.snapshot,
      onDelta: options.onDelta
    });
  }

  locateCitation(citationOrAnchor) {
    return this.locator.locate(citationOrAnchor);
  }

  highlightAction(actionId) {
    const action = this.snapshot?.actions?.find((a) => a.id === actionId);
    if (!action) {
      return this.locator.locate(null);
    }
    const targetDoc = typeof document !== 'undefined' ? document : null;
    if (targetDoc) {
      this.extractor.refreshLiveActionStates(this.snapshot, targetDoc);
    }
    return this.locator.locate(action, { isAction: true, actionDescriptor: action });
  }

  updateModelConfig(partialModelConfig = {}) {
    this.config.model = {
      ...this.config.model,
      ...partialModelConfig
    };
  }

  open() {
    this.widget?.open();
  }

  close() {
    this.widget?.close();
  }

  resetSession() {
    this.session.reset();
    this.eventBus.emit(ASSISTANT_EVENTS.SESSION_RESET, { sessionId: this.session.sessionId });
    this.widget?.renderSessionReset?.();
  }

  getSnapshot() {
    return this.snapshot;
  }

  getState() {
    return {
      mounted: this._mounted,
      turnState: this.orchestrator.stateMachine.state,
      locatorState: this.locator.stateMachine.state,
      sessionId: this.session.sessionId,
      turnCount: this.session.turns.length,
      memory: { ...this.session.memory }
    };
  }

  getTelemetrySummary() {
    return this.telemetry.getMetricsSummary();
  }

  on(eventName, handler) {
    return this.eventBus.on(eventName, handler);
  }

  off(eventName, handler) {
    return this.eventBus.off(eventName, handler);
  }

  unmount() {
    this._unwatch?.();
    this._unwatch = null;
    this.widget?.unmount();
    this.widget = null;
    this._mounted = false;
  }
}

export async function mountSpaceAIAssistant(config = {}) {
  const assistant = new SpaceAIAssistant(config);
  await assistant.mount();
  return assistant;
}
