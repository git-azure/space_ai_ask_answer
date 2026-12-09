// @spec API-06

export const ASSISTANT_EVENTS = Object.freeze({
  ASSISTANT_READY: 'assistant:ready',
  INDEX_BUILT: 'index:built',
  INDEX_UPDATED: 'index:updated',
  TURN_STARTED: 'turn:started',
  TURN_RETRIEVED: 'turn:retrieved',
  TURN_STREAM_DELTA: 'turn:stream_delta',
  TURN_COMPLETED: 'turn:completed',
  TURN_FALLBACK: 'turn:fallback',
  CITATION_CLICKED: 'citation:clicked',
  CITATION_LOCATED: 'citation:located',
  CITATION_LOCATE_FAILED: 'citation:locate_failed',
  ACTION_HIGHLIGHTED: 'action:highlighted',
  SESSION_RESET: 'session:reset',
  ERROR_RAISED: 'error:raised'
});

export class EventBus {
  constructor() {
    this._listeners = new Map();
  }

  on(eventName, handler) {
    if (typeof handler !== 'function') {
      throw new TypeError('Event handler must be a function.');
    }
    if (!this._listeners.has(eventName)) {
      this._listeners.set(eventName, new Set());
    }
    this._listeners.get(eventName).add(handler);
    return () => this.off(eventName, handler);
  }

  once(eventName, handler) {
    const wrapper = (payload) => {
      this.off(eventName, wrapper);
      handler(payload);
    };
    return this.on(eventName, wrapper);
  }

  off(eventName, handler) {
    const set = this._listeners.get(eventName);
    if (set) {
      set.delete(handler);
    }
  }

  emit(eventName, payload) {
    const set = this._listeners.get(eventName);
    if (!set || set.size === 0) return;
    for (const handler of [...set]) {
      try {
        handler(payload);
      } catch (err) {
        if (eventName !== ASSISTANT_EVENTS.ERROR_RAISED) {
          this.emit(ASSISTANT_EVENTS.ERROR_RAISED, {
            code: 'ERR_LISTENER_FAILURE',
            sourceEvent: eventName,
            message: err?.message || String(err)
          });
        }
      }
    }
  }

  clear() {
    this._listeners.clear();
  }
}
