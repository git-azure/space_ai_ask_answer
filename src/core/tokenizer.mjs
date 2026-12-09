// @spec ARCH-02

export const BUILTIN_SYNONYM_GROUPS = [
  ['导出', '下载', 'export', 'download', '另存'],
  ['筛选', '过滤', '检索', 'filter', 'search', '查找'],
  ['提交', '申请', '创建', '新建', '发起', 'submit', 'create'],
  ['回滚', '撤销', '恢复', '退回', 'rollback', 'revert'],
  ['故障', '异常', '事故', '告警', '失败', '滞后', '超期', 'incident', 'sla'],
  ['窗口', '时段', '时间段', 'window', 'schedule'],
  ['配额', '限额', '上限', '限制', 'quota', 'limit'],
  ['清单', '列表', '台账', '明细', '步骤', '流程', '环节', '流转', 'checklist', 'steps', 'ledger', 'workflow'],
  ['审批', '审核', '批准', '验收', 'approval'],
  ['禁用', '灰置', '点不了', '不能点', '无法点击', '不可用', 'disabled'],
  ['附件', '文件', '制品', '存储', '语料', '资料', '切片', 'attachment', 'storage', 'rag'],
  ['督办', '催办', '提醒', 'supervise'],
  ['口径', '指标', '统计', 'caliber'],
  ['兑现', '达成', '完成', 'realized'],
  ['奖金', '奖励', '激励', 'bonus']
];

export const STOPWORDS = new Set([
  '的', '了', '吗', '呢', '啊', '吧', '呀', '和', '与', '或', '及', '以及', '还有',
  '请问', '帮我', '一下', '什么', '怎么', '如何', '为什么', '为啥', '哪些', '哪个',
  '多少', '几', '是否', '能否', '能不能', '可以', '会', '是', '有', '在', '从', '把',
  '被', '给', '对', '于', '到', '了', '这', '那', '这个', '那个', '它', '它们',
  'the', 'a', 'an', 'is', 'are', 'was', 'were', 'be', 'been', 'to', 'of', 'and',
  'or', 'in', 'on', 'at', 'for', 'with', 'how', 'what', 'why', 'when', 'where',
  'which', 'who', 'can', 'could', 'would', 'should', 'do', 'does', 'did', 'please'
]);

export const INTENT_AUXILIARY_WORDS = new Set([
  '什么时候', '何时', '在哪', '哪里', '哪儿', '点不了', '不能点', '无法点击', '不可用',
  '禁用', '按钮', '控件', '功能', '操作', '操作前', '执行前', '步骤', '流程', '方法', '方式', '条件',
  '要求', '规范', '说明', '内容', '信息', '详情', '情况', '原因', '规定', '时候',
  '时间', '目前', '现在', '目前还', '具体', '详细', '查看', '了解', '介绍', '一下',
  '数量', '满足', '怎么用', '如何使用', '怎么操作', '有什么', '有哪些', '是什么', '是什么意思', '能用'
]);

const PARTICLE_SPLIT_REGEX = /(?:的|了|吗|呢|啊|吧|还是|以及|请问|怎么|如何|为什么|为啥|什么时候|何时|在哪|哪里|哪儿|是多少|有多少|多少|几个|是否|能不能|能否|可以|点不了|不能点|无法点击|不可用|是什么|有哪些|有什么|哪些|哪个|什么|需要满足|需要|怎么用|如何使用|具体|详细|帮我|一下|刚才|刚刚|上面|这个|那个|它们|它|操作前|之前|之后|我们|我|现在|目前|当前|已经)/g;

export function buildSynonymMap(customSynonyms = {}, glossary = {}) {
  const map = new Map();

  const registerGroup = (group) => {
    const clean = group.map((w) => String(w || '').trim().toLowerCase()).filter(Boolean);
    if (clean.length === 0) return;
    const canonical = `syn:${clean[0]}`;
    for (const term of clean) {
      if (!map.has(term)) map.set(term, new Set());
      map.get(term).add(canonical);
    }
  };

  for (const group of BUILTIN_SYNONYM_GROUPS) {
    registerGroup(group);
  }

  for (const [key, list] of Object.entries(customSynonyms || {})) {
    const arr = Array.isArray(list) ? [key, ...list] : [key, String(list || '')];
    registerGroup(arr);
  }

  for (const [key, list] of Object.entries(glossary || {})) {
    const arr = Array.isArray(list) ? [key, ...list] : [key, String(list || '')];
    registerGroup(arr);
  }

  return map;
}

export function normalizeTerm(term, synonymMap = null) {
  const lower = String(term || '').trim().toLowerCase();
  if (!lower) return [];
  const results = [lower];
  if (synonymMap && synonymMap.has(lower)) {
    for (const syn of synonymMap.get(lower)) {
      results.push(syn);
    }
  }
  return results;
}

function extractCjkRuns(text) {
  return text.match(/[\u4e00-\u9fff]+/g) || [];
}

function extractLatinTokens(text) {
  const matches = text.toLowerCase().match(/[a-z0-9][a-z0-9._:-]*/g) || [];
  return matches.filter((t) => t.length >= 2 || /\d/.test(t));
}

export function tokenize(text, options = {}) {
  const {
    synonymMap = null,
    vocabulary = [],
    expandSynonyms = true,
    includeStopwords = false
  } = options;

  const raw = String(text || '').trim();
  if (!raw) return [];
  const lower = raw.toLowerCase();
  const tokens = [];

  for (const word of extractLatinTokens(lower)) {
    if (!includeStopwords && STOPWORDS.has(word)) continue;
    tokens.push(word);
    if (expandSynonyms && synonymMap?.has(word)) {
      for (const syn of synonymMap.get(word)) tokens.push(syn);
    }
  }

  const cjkRuns = extractCjkRuns(lower);
  for (const run of cjkRuns) {
    if (run.length === 1) {
      if (includeStopwords || !STOPWORDS.has(run)) {
        tokens.push(run);
      }
      continue;
    }

    for (let i = 0; i <= run.length - 2; i++) {
      const bi = run.slice(i, i + 2);
      if (!includeStopwords && STOPWORDS.has(bi)) continue;
      tokens.push(bi);
      if (expandSynonyms && synonymMap?.has(bi)) {
        for (const syn of synonymMap.get(bi)) tokens.push(syn);
      }
    }

    if (run.length >= 3 && run.length <= 6 && !STOPWORDS.has(run)) {
      tokens.push(run);
    }
  }

  if (expandSynonyms && synonymMap) {
    for (const [term, syns] of synonymMap.entries()) {
      if (term.length >= 2 && lower.includes(term)) {
        tokens.push(term);
        for (const syn of syns) tokens.push(syn);
      }
    }
  }

  if (Array.isArray(vocabulary) && vocabulary.length > 0) {
    for (const phrase of vocabulary) {
      const p = String(phrase || '').toLowerCase();
      if (p.length >= 2 && lower.includes(p)) {
        tokens.push(p);
      }
    }
  }

  return tokens;
}

function stripAuxiliaryEdges(segment) {
  let s = segment.trim();
  if (!s) return '';
  let changed = true;
  while (changed) {
    changed = false;
    if (s.length >= 3 && (s.startsWith('要') || s.startsWith('去') || s.startsWith('还'))) {
      s = s.slice(1).trim();
      changed = true;
    }
    for (const pfx of ['出现', '遇到', '发生']) {
      if (s.length >= 4 && s.startsWith(pfx)) {
        s = s.slice(pfx.length).trim();
        changed = true;
      }
    }
    for (const aux of INTENT_AUXILIARY_WORDS) {
      if (s === aux) return '';
      if (s.endsWith(aux) && s.length > aux.length) {
        s = s.slice(0, s.length - aux.length).trim();
        changed = true;
      } else if (s.startsWith(aux) && s.length > aux.length) {
        s = s.slice(aux.length).trim();
        changed = true;
      }
    }
  }
  return s;
}

export function extractSubstantivePhrases(query, vocabulary = [], synonymMap = null) {
  const raw = String(query || '').trim();
  if (!raw) return [];

  const coarseSegments = raw
    .split(/[，。？！、；：“”‘’（）()【】\[\]\s,.?!;:]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const subSegments = [];
  for (const seg of coarseSegments) {
    const parts = seg
      .split(PARTICLE_SPLIT_REGEX)
      .map((p) => stripAuxiliaryEdges(p))
      .filter(Boolean);
    subSegments.push(...parts);
  }

  const phrases = [];
  const seen = new Set();
  for (const seg of subSegments) {
    const lower = seg.toLowerCase();
    if (STOPWORDS.has(lower) || INTENT_AUXILIARY_WORDS.has(lower)) continue;
    if (lower.length < 2 && !/^[a-z]\d$/i.test(lower)) continue;

    // Split mixed alphanumeric + CJK words cleanly only if they are distinct concepts (keep e.g. P0 separate if followed by CJK)
    if (!seen.has(lower)) {
      seen.add(lower);
      phrases.push({
        text: seg,
        tokens: [...new Set(tokenize(seg, { synonymMap, vocabulary, expandSynonyms: true }))]
      });
    }
  }

  return phrases;
}
