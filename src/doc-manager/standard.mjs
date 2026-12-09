// @spec ARCH-07, SEC-02, SCHEMA-01
export const WAREHOUSES = Object.freeze({
  'W1-INTERNAL': { code: 'W1-INTERNAL', label: '内部经营与项目交付仓', desc: '项目方案、工单交付物、周例会督办纪要、群摘要与提示词资产' },
  'W2-EXTERNAL': { code: 'W2-EXTERNAL', label: '外部行业情报与学习仓', desc: '行业大模型趋势、政企合规白皮书、央企对标案例与生态专题' }
});

export const BUSINESS_LINES = Object.freeze({
  KT: { code: 'KT', name: '集团科技业务线', defaultCatalogL1: '咨询项目服务' },
  YJ: { code: 'YJ', name: '公司研究业务线', defaultCatalogL1: '战略决策服务' },
  ZF: { code: 'ZF', name: '政府支持业务线', defaultCatalogL1: '轻咨询服务' },
  YQ: { code: 'YQ', name: '央企咨询业务线', defaultCatalogL1: '咨询项目服务' },
  CX: { code: 'CX', name: '服务创新业务线', defaultCatalogL1: '生态赋能' },
  GL: { code: 'GL', name: '部门综合管理', defaultCatalogL1: '部门管理' },
  EXT: { code: 'EXT', name: '外部行业情报', defaultCatalogL1: '成果资源服务' }
});

export const DOC_CATEGORIES = Object.freeze({
  FA: { code: 'FA', name: '方案', aliases: ['方案', '架构', '规划', '原型', '设计'] },
  BG: { code: 'BG', name: '报告', aliases: ['报告', '评估', '诊断', '对标', '白皮书', '测评'] },
  ZB: { code: 'ZB', name: '周报', aliases: ['周报', '进展', '双周报', '月报'] },
  JY: { code: 'JY', name: '纪要', aliases: ['纪要', '督办', '会议', '群摘要', '备忘录'] },
  FP: { code: 'FP', name: '复盘', aliases: ['复盘', '总结', '关账', '回顾'] },
  CD: { code: 'CD', name: '沉淀', aliases: ['沉淀', '案例', '话术', '清单', '启动包', '模板'] },
  ZT: { code: 'ZT', name: '专题', aliases: ['专题', '标准', '机制', '制度', '规范', '考核', '培训'] },
  TS: { code: 'TS', name: '提示词', aliases: ['提示词', 'prompt', '龙虾', '指令'] }
});

export const CATALOG_L1_LIST = Object.freeze([
  '部门管理',
  '生态赋能',
  '战略决策服务',
  '智库专家服务',
  '轻咨询服务',
  '成果资源服务',
  '售前咨询服务',
  '咨询项目服务',
  '课题研究服务',
  '培训服务'
]);

export const LIFECYCLE_STATUSES = Object.freeze(['DRAFT', 'REVIEW', 'FINAL', 'ARCHIVED']);

export const SECURITY_TIERS = Object.freeze({
  S1: { code: 'S1', name: '公开参考', allowIndex: true, allowCrossSpace: true },
  S2: { code: 'S2', name: '部门共享', allowIndex: true, allowCrossSpace: true },
  S3: { code: 'S3', name: '项目受控', allowIndex: true, allowCrossSpace: false },
  S4: { code: 'S4', name: '严禁入库（红线）', allowIndex: false, allowCrossSpace: false }
});

export const ALLOWED_EXTENSIONS = Object.freeze(['docx', 'pdf', 'pptx', 'xlsx', 'md', 'txt']);

export const DOC_NAME_REGEX =
  /^(\d{8})_(KT|YJ|ZF|YQ|CX|GL|EXT)_([A-Z0-9-]+)_(FA|BG|ZB|JY|FP|CD|ZT|TS)_([^\s\\/:*?"<>|_()（）]{2,40})_(v\d+\.\d+|vFinal)_(DRAFT|REVIEW|FINAL|ARCHIVED)_([A-Za-z0-9\u4e00-\u9fa5]{2,16})\.(docx|pdf|pptx|xlsx|md|txt)$/;

const NOISE_WORD_REGEX = /(?:最终版|定稿|修改\d*|新建文档|新建|最新|副本|备份|草稿\d*|给领导看)/;

export function sanitizeThemeSlug(rawTheme = '') {
  let clean = String(rawTheme || '')
    .replace(/\.[a-zA-Z0-9]{1,8}$/, '')
    .replace(NOISE_WORD_REGEX, '')
    .replace(/[\s\\/:*?"<>|_()（）【】[\].,，。！？-]+/g, '')
    .trim();
  if (clean.length < 2) {
    clean = '咨询文档未命名主题';
  }
  return clean.slice(0, 36);
}

export function validateDocName(fileName = '') {
  const name = String(fileName || '').trim();
  const issues = [];
  let score = 0;

  if (!name) {
    return {
      valid: false,
      compliant: false,
      score: 0,
      issues: ['文件名不能为空'],
      parsed: null
    };
  }

  const exactMatch = name.match(DOC_NAME_REGEX);
  const partsNoExt = name.replace(/\.[^.]+$/, '').split('_');
  const extMatch = name.match(/\.([a-zA-Z0-9]+)$/);
  const ext = extMatch ? extMatch[1].toLowerCase() : '';

  // 1. Date prefix (15)
  if (/^\d{8}/.test(name)) {
    const m = Number(name.slice(4, 6));
    const d = Number(name.slice(6, 8));
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      score += 15;
    } else {
      issues.push('日期前缀格式错误，须为合法 8 位公历 YYYYMMDD');
    }
  } else {
    issues.push('缺少 8 位日期前缀（YYYYMMDD）');
  }

  // 2. Business line code (15)
  const linePart = partsNoExt[1] || '';
  if (BUSINESS_LINES[linePart]) {
    score += 15;
  } else {
    issues.push('缺少或非法的业务线编码（须为 KT/YJ/ZF/YQ/CX/GL/EXT）');
  }

  // 3. Ref ID (15)
  const refPart = partsNoExt[2] || '';
  if (/^[A-Z0-9][A-Z0-9-]{1,24}$/.test(refPart)) {
    score += 15;
  } else {
    issues.push('缺少规范载体编号（工单号 WO-... 或任务包号 PK3-...）');
  }

  // 4. Category code (15)
  const typePart = partsNoExt[3] || '';
  if (DOC_CATEGORIES[typePart]) {
    score += 15;
  } else {
    issues.push('缺少规范文档类型编码（FA/BG/ZB/JY/FP/CD/ZT/TS）');
  }

  // 5. Theme clarity & clean chars (20)
  const themePart = partsNoExt[4] || '';
  const hasBadChars = /[\s\\/:*?"<>|()（）]/.test(name);
  const hasNoiseWords = NOISE_WORD_REGEX.test(name);
  if (themePart.length >= 2 && themePart.length <= 40 && !hasBadChars && !hasNoiseWords) {
    score += 20;
  } else {
    if (hasBadChars) issues.push('文件名禁止包含空格、括号或非法符号');
    if (hasNoiseWords) issues.push('包含「最终版/修改/最新/副本」等冗余噪音词');
    if (!themePart || themePart.length < 2) issues.push('核心主题段缺失或过短');
  }

  // 6. Version & Lifecycle status (10)
  const verPart = partsNoExt[5] || '';
  const statusPart = partsNoExt[6] || '';
  const verOk = /^(v\d+\.\d+|vFinal)$/.test(verPart);
  const statusOk = LIFECYCLE_STATUSES.includes(statusPart);
  if (verOk && statusOk) {
    score += 10;
  } else {
    if (!verOk) issues.push('版本号须为 vX.Y（如 v1.0）或 vFinal');
    if (!statusOk) issues.push('状态码须为 DRAFT / REVIEW / FINAL / ARCHIVED');
  }

  // 7. Author & extension (10)
  const authorPart = partsNoExt[7] || '';
  const authorOk = /^[A-Za-z0-9\u4e00-\u9fa5]{2,16}$/.test(authorPart);
  const extOk = ALLOWED_EXTENSIONS.includes(ext);
  if (authorOk && extOk) {
    score += 10;
  } else {
    if (!authorOk) issues.push('缺少责任人署名段（2~16 字符）');
    if (!extOk) issues.push(`扩展名须为 ${ALLOWED_EXTENSIONS.join('/')}`);
  }

  let parsed = null;
  if (exactMatch) {
    parsed = {
      date: exactMatch[1],
      businessLineCode: exactMatch[2],
      projectOrOrderId: exactMatch[3],
      docCategoryCode: exactMatch[4],
      theme: exactMatch[5],
      version: exactMatch[6],
      lifecycleStatus: exactMatch[7],
      owner: exactMatch[8],
      ext: exactMatch[9]
    };
  }

  return {
    valid: Boolean(exactMatch) && issues.length === 0,
    compliant: Boolean(exactMatch) && score >= 90,
    score: Math.min(100, score),
    issues,
    parsed
  };
}

export function suggestStandardName(meta = {}) {
  const rawDate = String(meta.updatedAt || meta.createdAt || meta.date || '2026-12-09')
    .replace(/-/g, '')
    .slice(0, 8);
  const dateStr = /^\d{8}$/.test(rawDate) ? rawDate : '20261209';

  const lineCode = BUSINESS_LINES[meta.businessLineCode]
    ? meta.businessLineCode
    : meta.warehouse === 'W2-EXTERNAL'
      ? 'EXT'
      : 'GL';

  const rawRef = String(meta.projectOrOrderId || (lineCode === 'EXT' ? 'IND-AI-01' : 'PK3-S15'))
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '') || 'COMMON';

  const typeCode = DOC_CATEGORIES[meta.docCategoryCode] ? meta.docCategoryCode : 'FA';
  const theme = sanitizeThemeSlug(meta.title || meta.theme || meta.fileName || '文档归档主题');

  const rawVer = String(meta.version || 'v1.0').trim();
  const version = /^(v\d+\.\d+|vFinal)$/.test(rawVer) ? rawVer : 'v1.0';

  const rawStatus = String(meta.lifecycleStatus || 'ARCHIVED').trim().toUpperCase();
  const status = LIFECYCLE_STATUSES.includes(rawStatus) ? rawStatus : 'ARCHIVED';

  const cleanAuthor = String(meta.owner || '张明')
    .replace(/[^A-Za-z0-9\u4e00-\u9fa5]/g, '')
    .slice(0, 12) || '张明';

  const rawExtMatch = String(meta.fileName || meta.ext || '').match(/\.([a-zA-Z0-9]+)$/);
  const candidateExt = (rawExtMatch ? rawExtMatch[1] : String(meta.ext || 'docx').replace(/^\./, '')).toLowerCase();
  const ext = ALLOWED_EXTENSIONS.includes(candidateExt) ? candidateExt : 'md';

  return `${dateStr}_${lineCode}_${rawRef}_${typeCode}_${theme}_${version}_${status}_${cleanAuthor}.${ext}`;
}

export function suggestArchivePath(meta = {}) {
  const warehouse = WAREHOUSES[meta.warehouse] ? meta.warehouse : meta.businessLineCode === 'EXT' ? 'W2-EXTERNAL' : 'W1-INTERNAL';
  const yearMatch = String(meta.updatedAt || meta.date || '2026').match(/(20\d{2})/);
  const year = yearMatch ? yearMatch[1] : '2026';
  const catInfo = DOC_CATEGORIES[meta.docCategoryCode] || DOC_CATEGORIES.FA;

  if (warehouse === 'W2-EXTERNAL') {
    const extTopic = meta.extDomain || '行业情报专题';
    return `/W2-EXTERNAL/${year}/${extTopic}/${catInfo.name}/`;
  }

  const lineInfo = BUSINESS_LINES[meta.businessLineCode] || BUSINESS_LINES.GL;
  const refId = String(meta.projectOrOrderId || 'COMMON').toUpperCase().replace(/[^A-Z0-9-]/g, '') || 'COMMON';
  return `/W1-INTERNAL/${year}/${lineInfo.code}-${lineInfo.name}/${refId}/${catInfo.name}/`;
}

export function inferMetadataFromContent(rawName = '', content = '', hints = {}) {
  const combined = `${rawName} ${hints.title || ''} ${content || ''}`.toLowerCase();

  let warehouse = hints.warehouse || (/(外部情报|行业白皮书|国家政策|外部学习|gartner|信通院)/.test(combined) ? 'W2-EXTERNAL' : 'W1-INTERNAL');

  let businessLineCode = hints.businessLineCode || '';
  if (!BUSINESS_LINES[businessLineCode]) {
    if (warehouse === 'W2-EXTERNAL') {
      businessLineCode = 'EXT';
    } else if (/(集团|算力|大模型|研发|科技)/.test(combined)) {
      businessLineCode = 'KT';
    } else if (/(政务|省份|政府|等保|财政|城市)/.test(combined)) {
      businessLineCode = 'ZF';
    } else if (/(央企|成熟度|对标|国企)/.test(combined)) {
      businessLineCode = 'YQ';
    } else if (/(十五五|公司研究|战略|智库|标杆)/.test(combined)) {
      businessLineCode = 'YJ';
    } else if (/(生态|联想|客服|知识图谱|创新|培训)/.test(combined)) {
      businessLineCode = 'CX';
    } else {
      businessLineCode = 'GL';
    }
  }

  let docCategoryCode = hints.docCategoryCode || '';
  if (!DOC_CATEGORIES[docCategoryCode]) {
    if (/(提示词|prompt|龙虾)/.test(combined)) docCategoryCode = 'TS';
    else if (/(纪要|督办|群摘要|小时要点|飞书群)/.test(combined)) docCategoryCode = 'JY';
    else if (/(复盘|关账|回顾)/.test(combined)) docCategoryCode = 'FP';
    else if (/(周报|周度)/.test(combined)) docCategoryCode = 'ZB';
    else if (/(评估|诊断|报告|白皮书|对标|测评)/.test(combined)) docCategoryCode = 'BG';
    else if (/(沉淀|话术|启动包|清单|案例)/.test(combined)) docCategoryCode = 'CD';
    else if (/(标准|机制|考核|规范|专题|规则)/.test(combined)) docCategoryCode = 'ZT';
    else docCategoryCode = 'FA';
  }

  const orderMatch = `${rawName} ${content}`.match(/\b(WO-\d{4}Q\d-\d+|PK3-[A-Z0-9]+|PROJ-[A-Z0-9-]+)\b/i);
  const projectOrOrderId = hints.projectOrOrderId || (orderMatch ? orderMatch[1].toUpperCase() : businessLineCode === 'GL' ? 'PK3-S15' : 'WO-2026Q4-NEW');

  const lineInfo = BUSINESS_LINES[businessLineCode] || BUSINESS_LINES.GL;
  const catalogL1 = CATALOG_L1_LIST.includes(hints.catalogL1) ? hints.catalogL1 : lineInfo.defaultCatalogL1;
  const theme = sanitizeThemeSlug(hints.title || rawName || '新建咨询归档文档');

  const merged = {
    fileName: rawName,
    title: hints.title || theme,
    warehouse,
    businessLineCode,
    projectOrOrderId,
    catalogL1,
    docCategoryCode,
    version: hints.version || 'v1.0',
    lifecycleStatus: hints.lifecycleStatus || 'ARCHIVED',
    securityTier: SECURITY_TIERS[hints.securityTier] ? hints.securityTier : warehouse === 'W2-EXTERNAL' ? 'S1' : 'S2',
    owner: hints.owner || '张明',
    updatedAt: hints.updatedAt || '2026-12-09',
    sourceChannel: hints.sourceChannel || '智能文档中心'
  };

  return {
    ...merged,
    suggestedFileName: suggestStandardName(merged),
    suggestedArchivePath: suggestArchivePath(merged)
  };
}
