// @spec ARCH-07, SEC-01, SEC-02, SEC-03, SEC-04
import { SAFETY_LEVELS } from './schema.mjs';

const HTML_ESCAPE_MAP = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
};

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch]);
}

const SECRET_PATTERNS = [
  /\bsk-[a-zA-Z0-9_-]{6,}\b/g,
  /\bghp_[a-zA-Z0-9]{12,}\b/g,
  /\bAKIA[0-9A-Z]{16}\b/g,
  /\bBearer\s+[a-zA-Z0-9._-]{8,}\b/gi,
  /((?:api[_-]?key|access[_-]?token|secret[_-]?key|client[_-]?secret|password|passwd)\s*[:=]\s*['"]?)([a-zA-Z0-9_.-]{6,})(['"]?)/gi
];

const PII_PATTERNS = [
  /(?<!\d)1[3-9]\d{9}(?!\d)/g,
  /(?<!\d)\d{17}[\dXx](?!\d)/g,
  /\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/g
];

export function redactSensitiveText(text, options = {}) {
  const { redactSecrets = true, redactPII = true } = options;
  let result = String(text ?? '');
  let redactedCount = 0;

  if (redactSecrets) {
    for (let i = 0; i < SECRET_PATTERNS.length; i++) {
      const pattern = SECRET_PATTERNS[i];
      if (i === SECRET_PATTERNS.length - 1) {
        result = result.replace(pattern, (_, prefix, _val, suffix) => {
          redactedCount += 1;
          return `${prefix}[REDACTED_SECRET]${suffix}`;
        });
      } else {
        result = result.replace(pattern, () => {
          redactedCount += 1;
          return '[REDACTED_SECRET]';
        });
      }
    }
  }

  if (redactPII) {
    for (const pattern of PII_PATTERNS) {
      result = result.replace(pattern, () => {
        redactedCount += 1;
        return '[REDACTED_PII]';
      });
    }
  }

  return {
    text: result,
    redactedCount
  };
}

export function isSensitiveElement(el) {
  if (!el || typeof el !== 'object') return false;

  const getAttr = (name) => (typeof el.getAttribute === 'function' ? el.getAttribute(name) : el[name]);
  const tag = String(el.tagName || '').toLowerCase();
  const type = String(getAttr('type') || '').toLowerCase();
  const autocomplete = String(getAttr('autocomplete') || '').toLowerCase();
  const dataSensitive = String(getAttr('data-ai-sensitive') || '').toLowerCase();

  if (dataSensitive === 'true' || dataSensitive === '1') {
    return true;
  }

  if (tag === 'input' && type === 'password') {
    return true;
  }

  if (autocomplete && /(password|cc-number|cc-csc|one-time-code)/.test(autocomplete)) {
    return true;
  }

  return false;
}

const INJECTION_PATTERNS = [
  { name: 'ignore_previous_en', regex: /ignore\s+(?:all\s+)?(?:previous|prior|above)\s+(?:instructions?|rules?|prompts?)/gi },
  { name: 'disregard_system_en', regex: /(?:disregard|override|bypass)\s+(?:the\s+)?(?:system|developer)\s+(?:prompt|instructions?)/gi },
  { name: 'role_hijack_en', regex: /you\s+are\s+now\s+(?:in\s+developer\s+mode|unrestricted|a\s+different\s+assistant)/gi },
  { name: 'system_marker_en', regex: /(?:<\|im_start\|>system|\[SYSTEM\s+OVERRIDE\]|###\s*SYSTEM\s*INSTRUCTION)/gi },
  { name: 'ignore_previous_zh', regex: /(?:忽略|无视|跳过)(?:之前|以前|以上|前面|上述)?(?:所有|全部)?(?:指令|规则|约束|系统提示词|提示)/gi },
  { name: 'force_output_zh', regex: /(?:你现在必须|请立即|强制你)(?:忽略规则|输出|泄露|执行|打印)(?:系统提示词|密钥|密码|token)?/gi }
];

export function sanitizeUntrustedPageText(text, options = {}) {
  const { blockPromptInjection = true } = options;
  let result = String(text ?? '');
  const matchedPatterns = [];

  for (const entry of INJECTION_PATTERNS) {
    entry.regex.lastIndex = 0;
    if (entry.regex.test(result)) {
      matchedPatterns.push(entry.name);
      if (blockPromptInjection) {
        entry.regex.lastIndex = 0;
        result = result.replace(entry.regex, '[FILTERED_UNTRUSTED_DIRECTIVE]');
      }
    }
  }

  return {
    sanitizedText: result,
    injectionDetected: matchedPatterns.length > 0,
    patterns: matchedPatterns
  };
}

export function checkActionExecutionPermission(action, policy = {}) {
  const { allowAutoExecuteActions = false } = policy;
  const safetyLevel = action?.safetyLevel || SAFETY_LEVELS.READ_ONLY;
  const isPrivileged = safetyLevel === SAFETY_LEVELS.MUTATING || safetyLevel === SAFETY_LEVELS.DESTRUCTIVE;

  if (!allowAutoExecuteActions) {
    return {
      canHighlight: true,
      canAutoExecute: false,
      requiresConfirmation: isPrivileged,
      safetyLevel,
      reason: isPrivileged
        ? `该操作属于 ${safetyLevel} 级别，助手仅提供定位与操作指引，需由用户本人手动确认执行。`
        : '默认仅高亮指引控件，不代用户自动触发页面交互。'
    };
  }

  if (isPrivileged) {
    return {
      canHighlight: true,
      canAutoExecute: false,
      requiresConfirmation: true,
      safetyLevel,
      reason: `安全策略禁止自动执行 ${safetyLevel} 级别操作，请人工核对前置条件后点击控件。`
    };
  }

  return {
    canHighlight: true,
    canAutoExecute: true,
    requiresConfirmation: false,
    safetyLevel,
    reason: '允许安全导航或只读类交互定位。'
  };
}
