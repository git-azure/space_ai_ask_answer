// @spec SCHEMA-03, SEC-02
export const STOCK_DOCUMENTS = [
  {
    docId: 'DOC-20261208-001',
    fileName: '最终版-集团大模型算力方案(修改2).docx',
    title: '集团大模型算力统筹与治理方案',
    warehouse: 'W1-INTERNAL',
    businessLineCode: 'KT',
    projectOrOrderId: 'WO-2026Q4-418',
    catalogL1: '咨询项目服务',
    docCategoryCode: 'FA',
    version: 'vFinal',
    lifecycleStatus: 'FINAL',
    securityTier: 'S2',
    owner: '张明',
    createdAt: '2026-12-01',
    updatedAt: '2026-12-08',
    sourceChannel: '历史工单交付',
    tags: ['大模型', '算力统筹', 'GPU调度', '模型治理', '人工智能底座'],
    summary: '面向集团科技部门的大模型推理算力统一调度、多租户隔离配额、Volcano/Ark 与本地引擎路由治理方案，涵盖 4 套算力配额模型与投入产出核算。',
    content:
      '一、建设背景与算力瓶颈分析：集团下属多家单位分别申请 GPU 推理集群，导致夜间峰值负载不均、微调与在线问答资源抢占。本方案提出「统一算力池化 + 分级弹性调度 + 双通道推理路由」总体架构。\n' +
      '二、大模型多租户配额与网关治理：按重点项目、日常办公问答、离线深读切片三类优先级分配并发配额；对接火山方舟平台及 DeepSeek-V4.1 推理端点时，设置熔断降级阈值与单次 Token 预算上限，避免预算失控。\n' +
      '三、交付验收清单：工单 WO-2026Q4-418 需经过交叉审核与标准小组审核，附带算力台账调度模板与委托人验收确认话术。'
  },
  {
    docId: 'DOC-20261207-002',
    fileName: '政务云等保材料_最新.pdf',
    title: '重点省份政务云安全等保合规评估报告',
    warehouse: 'W1-INTERNAL',
    businessLineCode: 'ZF',
    projectOrOrderId: 'WO-2026Q4-415',
    catalogL1: '轻咨询服务',
    docCategoryCode: 'BG',
    version: 'v1.0',
    lifecycleStatus: 'FINAL',
    securityTier: 'S2',
    owner: '林静',
    createdAt: '2026-11-28',
    updatedAt: '2026-12-07',
    sourceChannel: '历史工单交付',
    tags: ['政务云', '等保三级', '安全合规', '边界防护', '审计留存'],
    summary: '针对重点省份政务云平台开展网络安全等级保护 2.0 三级测评差距分析，覆盖安全通信网络、区域边界、安全计算环境与管理中心四维核查项。',
    content:
      '一、评估范围与等保三级指标：本次测评覆盖省级政务大数据汇聚节点与统一门户集群，重点对照 GB/T 22239-2019 第三级安全通用要求与云计算安全扩展要求。\n' +
      '二、关键隐患与整改路线图：发现部分租户堡垒机日志留存不足 180 天、跨VPC安全域策略粒度偏粗。建议 30 日内完成审计日志集中落盘与细粒度微隔离策略下发。\n' +
      '三、合规复核说明：该评估报告已进入工单委托人审核环节，可直接作为同类政企等保三级咨询项目的标准参考骨架。'
  },
  {
    docId: 'DOC-20261206-003',
    fileName: '20261206_YQ_WO-2026Q4-409_BG_央企数字化成熟度对标诊断报告_v2.0_ARCHIVED_陈宇.pptx',
    title: '央企数字化成熟度对标诊断报告',
    warehouse: 'W1-INTERNAL',
    businessLineCode: 'YQ',
    projectOrOrderId: 'WO-2026Q4-409',
    catalogL1: '咨询项目服务',
    docCategoryCode: 'BG',
    version: 'v2.0',
    lifecycleStatus: 'ARCHIVED',
    securityTier: 'S2',
    owner: '陈宇',
    createdAt: '2026-11-20',
    updatedAt: '2026-12-06',
    sourceChannel: '历史工单交付',
    tags: ['央企咨询', '数字化成熟度', '对标诊断', 'DCMM', '指标体系'],
    summary: '构建覆盖战略敏捷、数据治理、AI 智能体渗透与协同效率 4 级 28 项核心指标的央企数字化成熟度评估模型，完成 6 家标杆央企横向对标。',
    content:
      '一、诊断模型与评分框架：参考国资委数字化转型评估指引与 DCMM 数据管理能力成熟度模型，设定基础级、集成级、协同级、智能原生级四档阶梯。\n' +
      '二、央企横向对标发现：领先央企已在核心业务系统内嵌 AI 起草与智能检索能力，知识复用率超过 42%，工单端到端交付周期缩短 35%。\n' +
      '三、改进优先级建议：建议优先推进跨项目文档标准化归档与 AI 助手集成，以低改造成本实现知识资产复利增长。'
  },
  {
    docId: 'DOC-20261205-004',
    fileName: '20261205_YJ_WO-2026Q4-402_CD_2026Q4行业大模型标杆案例深读切片汇编_v1.0_ARCHIVED_王蕾.md',
    title: '2026Q4 行业大模型标杆案例深读切片汇编',
    warehouse: 'W1-INTERNAL',
    businessLineCode: 'YJ',
    projectOrOrderId: 'WO-2026Q4-402',
    catalogL1: '课题研究服务',
    docCategoryCode: 'CD',
    version: 'v1.0',
    lifecycleStatus: 'ARCHIVED',
    securityTier: 'S2',
    owner: '王蕾',
    createdAt: '2026-11-25',
    updatedAt: '2026-12-05',
    sourceChannel: '历史工单交付',
    tags: ['大模型标杆', '深读切片', 'P0语料', 'RAG检索', '咨询交付'],
    summary: '基于双仓语料库 P0 深读引擎切分的 3,881 份文档案例，精选能源、政务与制造行业 18 个大模型融合落地的标杆切片卡片。',
    content:
      '一、切片组织方式：每条标杆案例均按照「痛点场景—算力/模型选型—知识库切分粒度—安全护栏—量化成效」五段式结构化沉淀。\n' +
      '二、典型架构共识：在静态或混合工作空间集成 AI 问答时，混合检索（BM25 词法 + 向量 RRF）配合来源引用点击高亮，可将人工核对效率提升 3 倍。\n' +
      '三、复用说明：已确认归档至 W1-INTERNAL，可供各业务线编写 AI 转型及大模型治理方案时直接引用切片原文。'
  },
  {
    docId: 'DOC-20261204-005',
    fileName: '20261204_CX_WO-2026Q4-396_FA_智能客服知识图谱与语义底座原型方案_v1.0_REVIEW_赵凯.md',
    title: '智能客服知识图谱与语义底座原型方案',
    warehouse: 'W1-INTERNAL',
    businessLineCode: 'CX',
    projectOrOrderId: 'WO-2026Q4-396',
    catalogL1: '生态赋能',
    docCategoryCode: 'FA',
    version: 'v1.0',
    lifecycleStatus: 'REVIEW',
    securityTier: 'S2',
    owner: '赵凯',
    createdAt: '2026-11-22',
    updatedAt: '2026-12-04',
    sourceChannel: '历史工单交付',
    tags: ['知识图谱', '语义底座', '智能客服', '生态赋能', '同义词'],
    summary: '梳理 105 项服务目录实体关系与多源工单图谱连接模型，解决客服问答中领域术语同义词召回率偏低与长尾规章冲突问题。',
    content:
      '一、实体与关系图谱建模：围绕「服务对象—服务分类—工单交付物—典型常见故障」构建四元组知识图谱，贯通图检索与语义切片检索。\n' +
      '二、语义底座同义词扩展：内置咨询行业同义词映射表，实现「督办/催办」「台账/明细」「兑现/完成率」跨表述无损召回。\n' +
      '三、后续演进计划：待标准小组审核通过后纳入活水工作台 V3.3 公共语义词典。'
  },
  {
    docId: 'DOC-20261203-006',
    fileName: '督办纪要1205.md',
    title: '周例会低兑现项目与滞后工单督办纪要',
    warehouse: 'W1-INTERNAL',
    businessLineCode: 'GL',
    projectOrOrderId: 'ALT-2026W49',
    catalogL1: '部门管理',
    docCategoryCode: 'JY',
    version: 'v1.0',
    lifecycleStatus: 'ARCHIVED',
    securityTier: 'S2',
    owner: '周敏',
    createdAt: '2026-12-03',
    updatedAt: '2026-12-05',
    sourceChannel: '群透明同步沉淀',
    tags: ['周例会', '低兑现项目', '滞后工单', '飞书群督办', 'PMO'],
    summary: '梳理 2026 年度整体项目兑现率 28.1%（低于 60% 警戒线）及 416 单滞后超期工单治理要求，明确 12 个低于 25% 项目的人工核阅与飞书督办行动项。',
    content:
      '一、经营预警态势通报：截至本期周例会，任务包计划口径已兑现 486.9 万元（兑现率 28.1%），工单确认提报口径累计 785.6 万元（占比 60.6%），存在 416 张滞后超期工单。\n' +
      '二、督办机制执行要求：各业务线须每周排查 12 个低于 25% 的低兑现项目；在工单台账勾选确认目标工单后，由责任人触发「推送飞书群督办」，严禁未核阅批量误推。\n' +
      '三、下周跟进重点：2026Q4 关账剩余 99 单（约 21.22 万元）在途工单加快推动工单委托人审核与部门审核归档。'
  },
  {
    docId: 'DOC-20261202-007',
    fileName: 'AI专项考核说明.docx',
    title: 'AI转型专项任务包周度考核与逾期扣减规则说明',
    warehouse: 'W1-INTERNAL',
    businessLineCode: 'GL',
    projectOrOrderId: 'PK3-MNG',
    catalogL1: '部门管理',
    docCategoryCode: 'ZT',
    version: 'v1.0',
    lifecycleStatus: 'ARCHIVED',
    securityTier: 'S2',
    owner: '张明',
    createdAt: '2026-08-24',
    updatedAt: '2026-12-02',
    sourceChannel: '智能文档中心',
    tags: ['AI转型专项', '7个任务包', '45个场景', '每周5单', '逾期扣减'],
    summary: '明确 AI 转型专项 7 个任务包合计 21 万元、45 个 AI 场景的建设口径，规定包 2~5 按标准 0.25/机制 0.25/工具 0.5 拆分及每周不少于 5 单考核规则。',
    content:
      '一、预算与拆包原则：AI 转型专项共计 7 个任务包合计 21 万元（包 1 预算 1 万元；包 2 至包 5 各 3 万元，按标准 0.25 / 机制 0.25 / 工具 0.5 比例拆分；直接费用和应急包 5 万元按 0.5 万/次；管理费用 3 万元）。\n' +
      '二、承接交付刚性指标：自 2026-08-24 起，执行每周不少于 5 单的承接交付配额；未达到考核标准的任务包不予结算，逾期交付扣减 10% 费用。\n' +
      '三、包3-场景十五要求：主责人明确后按标准、机制、工具三线并行落地，存量文档 100% 完成归档与 AI 索引。'
  },
  {
    docId: 'DOC-20261208-008',
    fileName: '20261208_GL_PK3-S15_TS_智能交付启动包相似文档复用提示词_v1.2_ARCHIVED_张明.txt',
    title: '智能交付启动包相似文档复用与防重复造轮子提示词模板',
    warehouse: 'W1-INTERNAL',
    businessLineCode: 'GL',
    projectOrOrderId: 'PK3-S15',
    catalogL1: '部门管理',
    docCategoryCode: 'TS',
    version: 'v1.2',
    lifecycleStatus: 'ARCHIVED',
    securityTier: 'S2',
    owner: '张明',
    createdAt: '2026-12-05',
    updatedAt: '2026-12-08',
    sourceChannel: '龙虾对话与提示词',
    tags: ['龙虾提示词', '智能交付启动包', '相似文档', 'AI起草', '人署名'],
    summary: '沉淀自龙虾对话窗口的标准化 Prompt 资产：输入新工单需求与 Top-3 相似历史归档文档，输出可复用的交付方案初稿并显式标注差异改写项。',
    content:
      '【提示词适用场景】包3-场景十五「相似文档调用与智能交付启动包初稿生成」。\n' +
      '【核心指令模板】请扮演数字化咨询中心资深顾问，严守「AI 起草，人署名；系统建议，人拍板」原则：1. 提取历史高分归档文档的章节结构与成熟分析框架；2. 结合本次新工单服务对象（7类之一）与三级服务目录要求替换客户约束；3. 禁止编造任何未给出的项目数据，输出后推荐符合 DOC_NAME_REGEX 的标准归档文件名。'
  },
  {
    docId: 'DOC-20261201-009',
    fileName: '20261201_GL_PK3-S15_TS_龙虾对话窗口自动归档分类命名提示词_v1.0_ARCHIVED_林静.txt',
    title: '龙虾对话窗口产出物自动归档分类与规范命名提示词',
    warehouse: 'W1-INTERNAL',
    businessLineCode: 'GL',
    projectOrOrderId: 'PK3-S15',
    catalogL1: '部门管理',
    docCategoryCode: 'TS',
    version: 'v1.0',
    lifecycleStatus: 'ARCHIVED',
    securityTier: 'S2',
    owner: '林静',
    createdAt: '2026-12-01',
    updatedAt: '2026-12-01',
    sourceChannel: '龙虾对话与提示词',
    tags: ['龙虾提示词', '自动归档', '规范命名', '元数据抽取'],
    summary: '用于将龙虾对话窗口中的头脑风暴纪要、方案草稿自动识别为 W1/W2 仓库路径、KT~GL 业务线编码及标准 8 段式文件名。',
    content:
      '【指令目标】将任意长对话或零散文档文本自动映射至活水工作台 16 项归档元数据与 8 段文件名格式。\n' +
      '【输出约束】若内容涉及管理后台受保护的原始群聊流水或未脱敏口令，强制标记 securityTier: S4 并拒绝入库；否则输出标准 YAML Frontmatter 与归档路径建议，待责任人确认署名。'
  },
  {
    docId: 'DOC-20261129-010',
    fileName: '20261129_GL_GRP-DAILY_JY_38个公开飞书群每日要点汇总摘要_v1.0_ARCHIVED_系统摘要.md',
    title: '38个公开飞书群每小时及每日智能要点汇总摘要示范',
    warehouse: 'W1-INTERNAL',
    businessLineCode: 'GL',
    projectOrOrderId: 'GRP-DAILY',
    catalogL1: '部门管理',
    docCategoryCode: 'JY',
    version: 'v1.0',
    lifecycleStatus: 'ARCHIVED',
    securityTier: 'S2',
    owner: '系统摘要',
    createdAt: '2026-11-29',
    updatedAt: '2026-11-29',
    sourceChannel: '群透明同步沉淀',
    tags: ['飞书群摘要', '群透明同步', '决议转工单', '隐私隔离'],
    summary: '每日 09:00–22:00 整点 :05、08:05 隔夜汇总及 00:30 日报的结构化决议沉淀，严格隔离原始发言正文及个人排行仅作工单议题参考。',
    content:
      '一、重点业务线动态摘要：集团科技线推进算力统筹工单交叉审核；政府支持线完成重点省份政务云等保三方初评对账。\n' +
      '二、待办转工单建议：群内讨论明确的「三级服务目录级联提示优化」与「AI文档批量命名校验」已转为标准工单草稿。\n' +
      '三、隐私声明：本摘要仅含脱敏后公开议题结论，原始群聊全文及个人发言次数排行受 /admin 管理密码严格保护，不进入公共索引。'
  },
  {
    docId: 'DOC-20261128-011',
    fileName: '20261128_YJ_PLAN15-01_FA_十五五数字化咨询规划核心汇报方案_vFinal_ARCHIVED_王蕾.pptx',
    title: '十五五数字化咨询规划核心汇报方案',
    warehouse: 'W1-INTERNAL',
    businessLineCode: 'YJ',
    projectOrOrderId: 'PLAN15-01',
    catalogL1: '战略决策服务',
    docCategoryCode: 'FA',
    version: 'vFinal',
    lifecycleStatus: 'ARCHIVED',
    securityTier: 'S2',
    owner: '王蕾',
    createdAt: '2026-11-15',
    updatedAt: '2026-11-28',
    sourceChannel: '智能文档中心',
    tags: ['十五五规划', '战略决策', '数字化转型', 'AI原生底座', '静态子空间'],
    summary: '源自独立静态汇报子空间（/spaces/planning/）的 6 大篇章规划核心内容：明确超级组织知识复用率、AI 工具融入率与数智化跃迁三年路线图。',
    content:
      '一、十五五规划总体目标：构建「数据驱动 + 智能原生」的数字化咨询服务体系，将人工重复编写方案周期缩短 50% 以上。\n' +
      '二、重点工程任务：建设统一的双仓 RAG 知识图谱、推广 45 个超级个体 AI 提效场景、完善 105 项三级服务目录定价与交付标准。\n' +
      '三、汇报应用建议：本定稿材料已与战略决策服务目录关联，可用于政企高层及集团专题汇报复用。'
  },
  {
    docId: 'DOC-20261202-012',
    fileName: '20261202_CX_ECO-LENOVO-08_FA_联想生态联合解决方案八模块合作规划_v1.0_ARCHIVED_赵凯.docx',
    title: '联想生态联合解决方案八模块合作规划',
    warehouse: 'W1-INTERNAL',
    businessLineCode: 'CX',
    projectOrOrderId: 'ECO-LENOVO-08',
    catalogL1: '生态赋能',
    docCategoryCode: 'FA',
    version: 'v1.0',
    lifecycleStatus: 'ARCHIVED',
    securityTier: 'S2',
    owner: '赵凯',
    createdAt: '2026-11-24',
    updatedAt: '2026-12-02',
    sourceChannel: '智能文档中心',
    tags: ['生态赋能', '联想生态', '联合方案', 'AI工作站', '政企联合拓展'],
    summary: '对齐独立生态合作子空间（/spaces/lenovo/）的 8 大联合赋能模块：联合硬件算力底座、行业知识库一体机、联合售前与培训交付分工机制。',
    content:
      '一、八大合作模块概述：覆盖联合技术底座认证、AI 知识库私有化一体机、联合解决方案样板间、共建培训赋能体系等 8 个协同方向。\n' +
      '二、分工与商机联动规则：由服务创新业务线牵头对应生态赋能一级目录 16 项服务事项，工单收益按合同与贡献核实兑现。\n' +
      '三、相似拓展参考：可与集团大模型算力统筹方案配合使用，形成「软件治理 + 硬件一体机」组合售前包。'
  },
  {
    docId: 'DOC-20261204-013',
    fileName: '20261204_GL_CLOSE-2026Q4_FP_2026Q4工单确认关账与双口径绩效复盘_v1.0_ARCHIVED_周敏.xlsx',
    title: '2026Q4工单确认关账与双口径绩效复盘分析',
    warehouse: 'W1-INTERNAL',
    businessLineCode: 'GL',
    projectOrOrderId: 'CLOSE-2026Q4',
    catalogL1: '部门管理',
    docCategoryCode: 'FP',
    version: 'v1.0',
    lifecycleStatus: 'ARCHIVED',
    securityTier: 'S2',
    owner: '周敏',
    createdAt: '2026-12-01',
    updatedAt: '2026-12-04',
    sourceChannel: '历史工单交付',
    tags: ['季度关账', '绩效复盘', '双口径', '任务包', '工单确认'],
    summary: '详尽复盘 2026Q4 关账 514 单进展（确认 415 单 204.12 万、在途 99 单约 21.22 万），厘清任务包计划口径与工单确认口径的统计差异原因。',
    content:
      '一、双口径核算对照：任务包口径统计 25 个年度项目 140 包计划绩效 1,735.2 万（全量 179 包 1,902.19 万），当前兑现 486.9 万（28.1%）；工单台账口径累计 2,371 单确认提报 785.6 万（占比 60.6%）。\n' +
      '二、Q4 关账清收举措：针对在途 99 张待确认工单（约 21.22 万元），建立分业务线逐单验收跟踪机制。\n' +
      '三、复盘结论：推动交付物归档与「已结束」状态强绑定，确保确认绩效数据可追溯、可核验。'
  },
  {
    docId: 'DOC-20261126-014',
    fileName: '20261126_KT_WO-2026Q4-388_CD_超级个体AI提效工具包验收话术沉淀_v1.0_ARCHIVED_张明.md',
    title: '超级个体AI提效工具包与委托人验收确认话术沉淀',
    warehouse: 'W1-INTERNAL',
    businessLineCode: 'KT',
    projectOrOrderId: 'WO-2026Q4-388',
    catalogL1: '成果资源服务',
    docCategoryCode: 'CD',
    version: 'v1.0',
    lifecycleStatus: 'ARCHIVED',
    securityTier: 'S2',
    owner: '张明',
    createdAt: '2026-11-18',
    updatedAt: '2026-11-26',
    sourceChannel: '历史工单交付',
    tags: ['超级个体', '智能交付启动包', '验收话术', '8步流转'],
    summary: '整理工单第 6 步「工单委托人审核」标准沟通话术模板与智能交付启动包操作指南，缩短工单待确认在途耗时。',
    content:
      '一、标准请委托人验收确认话术：围绕服务需求达成度、关键交付物核心结论及归档清单三要素生成 150 字以内精炼确认文案，供飞书私聊或群内@委托人触发确认。\n' +
      '二、工单 8 步防卡点提示：执行人在填写阶段优先使用智能交付启动包匹配 Top-3 相似历史案例与深读切片，大幅减少交叉审核与标准小组审核退回率。\n' +
      '三、归档关联：适用于集团科技、公司研究及央企咨询全业务线通用复用。'
  },
  {
    docId: 'DOC-20261125-015',
    fileName: '20261125_ZF_WO-2026Q3-312_FA_省级数字政府一体化安全运营平台规划方案_vFinal_ARCHIVED_林静.docx',
    title: '省级数字政府一体化安全运营平台规划方案',
    warehouse: 'W1-INTERNAL',
    businessLineCode: 'ZF',
    projectOrOrderId: 'WO-2026Q3-312',
    catalogL1: '咨询项目服务',
    docCategoryCode: 'FA',
    version: 'vFinal',
    lifecycleStatus: 'ARCHIVED',
    securityTier: 'S2',
    owner: '林静',
    createdAt: '2026-10-12',
    updatedAt: '2026-11-25',
    sourceChannel: '历史工单交付',
    tags: ['数字政府', '政务云', '等保三级', '安全运营中心', 'SOC'],
    summary: '政务云安全域隔离、等保三级常态化合规监测与统一安全运营中心（SOC）建设规划，与近期重点省份政务云等保评估项目具备高度相似可复用骨架。',
    content:
      '一、总体规划架构：构建「一个安全大脑 + 三重纵深边界 + 七类安全运营制度」的省级数字政府安全运营体系。\n' +
      '二、等保合规闭环运营：将 GB/T 22239 等保三级要求拆解为自动化基线巡检项，实现日志 180 天集中审计与违规配置秒级告警。\n' +
      '三、复用价值说明：本方案与政府支持业务线新承接的政务云合规类工单在合规框架与安全计算环境章节相似度高，可直接作为核心母版复用。'
  },
  {
    docId: 'DOC-20261120-016',
    fileName: '20261120_KT_WO-2026Q3-290_FA_多院区大模型推理算力池化与成本测算方案_vFinal_ARCHIVED_陈宇.docx',
    title: '多院区大模型推理算力池化与成本测算方案',
    warehouse: 'W1-INTERNAL',
    businessLineCode: 'KT',
    projectOrOrderId: 'WO-2026Q3-290',
    catalogL1: '售前咨询服务',
    docCategoryCode: 'FA',
    version: 'vFinal',
    lifecycleStatus: 'ARCHIVED',
    securityTier: 'S2',
    owner: '陈宇',
    createdAt: '2026-10-28',
    updatedAt: '2026-11-20',
    sourceChannel: '历史工单交付',
    tags: ['大模型', '算力池化', 'GPU显存调度', '成本测算', '模型治理'],
    summary: '大型集团多分支节点混合云 GPU 推理资源统筹方案，涵盖显存切分、闲时微调复用及大模型网关限流降本测算表，可与集团大模型算力统筹方案互为复用参考。',
    content:
      '一、混合云算力统一编排：通过 Kubernetes GPU 虚拟化调度提升非峰值时段算力利用率从 24% 提升至 68%。\n' +
      '二、模型推理路由成本优化：高频常规问答导流至 DeepSeek Flash 轻量模型或本地推理节点，复杂规划调用高阶模型，整体推理月度成本下降 43%。\n' +
      '三、交付模板沉淀：含算力 ROI 测算公式、多租户限流阈值配置表，适合集团科技业务线售前与交付快速复用。'
  },
  {
    docId: 'DOC-20261130-017',
    fileName: '20261130_EXT_IND-AI-04_BG_重点行业大模型算力与安全合规研究白皮书_v1.0_ARCHIVED_王蕾.pdf',
    title: '重点行业大模型算力与安全合规研究白皮书',
    warehouse: 'W2-EXTERNAL',
    businessLineCode: 'EXT',
    projectOrOrderId: 'IND-AI-04',
    catalogL1: '课题研究服务',
    docCategoryCode: 'BG',
    version: 'v1.0',
    lifecycleStatus: 'ARCHIVED',
    securityTier: 'S1',
    owner: '王蕾',
    createdAt: '2026-11-30',
    updatedAt: '2026-11-30',
    sourceChannel: '智能文档中心',
    tags: ['外部情报', '大模型白皮书', '生成式AI合规', '算法备案', '算力架构'],
    summary: '外部权威机构发布的重点行业生成式 AI 安全合规指引与国资央企大模型集约化算力部署最佳外部行业情报研究。',
    content:
      '一、外部行业监管要点：涉政企与央企关键业务的大模型应用须落实数据分类分级管理、敏感语料不出域、生成内容可溯源标注。\n' +
      '二、集约化算力演进趋势：头部能源与制造央企普遍采取「集团统筹训练集群 + 业务线边缘推理微调」两级架构。\n' +
      '三、外部情报引用说明：已收录至 W2-EXTERNAL 外部情报仓，公开参考密级 S1，可跨团队检索引用。'
  },
  {
    docId: 'DOC-20261124-018',
    fileName: '20261124_EXT_GOV-SEC-02_ZT_网络安全等级保护2.0政务云合规要点汇编_v1.0_ARCHIVED_林静.md',
    title: '网络安全等级保护2.0政务云合规要点汇编',
    warehouse: 'W2-EXTERNAL',
    businessLineCode: 'EXT',
    projectOrOrderId: 'GOV-SEC-02',
    catalogL1: '轻咨询服务',
    docCategoryCode: 'ZT',
    version: 'v1.0',
    lifecycleStatus: 'ARCHIVED',
    securityTier: 'S1',
    owner: '林静',
    createdAt: '2026-11-24',
    updatedAt: '2026-11-24',
    sourceChannel: '智能文档中心',
    tags: ['等保2.0', '政务云合规', '外部情报', '标准汇编', '三级等保'],
    summary: '汇编国家等保 2.0 最新政策条文、政务云租户共担责任矩阵及常见测评一票否决项检查要点。',
    content:
      '一、责任共担边界矩阵：明确云服务商承担物理环境与宿主机安全，政务云租户部门承担应用权限、数据库脱敏与审计日志 180 天留存责任。\n' +
      '二、高频不符合项预警：弱口令、默认高危端口开放、未启用关键管理操作双因素认证。\n' +
      '三、推荐协同用途：可供政府支持线撰写等保评估与整改方案时直接核对条款原文。'
  },
  {
    docId: 'DOC-20261118-019',
    fileName: '20261118_EXT_ENT-STD-03_BG_央企集团数字化转型评价与知识管理对标_v1.0_ARCHIVED_陈宇.pdf',
    title: '央企集团数字化转型评价与知识管理对标研究',
    warehouse: 'W2-EXTERNAL',
    businessLineCode: 'EXT',
    projectOrOrderId: 'ENT-STD-03',
    catalogL1: '智库专家服务',
    docCategoryCode: 'BG',
    version: 'v1.0',
    lifecycleStatus: 'ARCHIVED',
    securityTier: 'S1',
    owner: '陈宇',
    createdAt: '2026-11-18',
    updatedAt: '2026-11-18',
    sourceChannel: '智能文档中心',
    tags: ['外部情报', '央企对标', '知识管理', '成熟度评估', '知识复用率'],
    summary: '外部智库调研报告：剖析 12 家标杆央企如何通过统一知识文档命名标准、RAG 语义索引与工单复用闭环实现组织级提效。',
    content:
      '一、央企知识管理三大痛点：文件命名无规范、跨部门重复写报告造轮子、沉睡 PDF 无法自然语言检索。\n' +
      '二、外部标杆量化成效：实施「强制标准命名 + 自动切片索引 + 新项目先查重再立项」机制后，方案编写平均工时下降 38%，资深专家经验复用率显著攀升。'
  },
  {
    docId: 'DOC-20261112-020',
    fileName: '20261112_EXT_ECO-AI-05_ZT_企业级RAG双仓语料架构与切片优化实践_v1.0_ARCHIVED_赵凯.md',
    title: '企业级RAG双仓语料架构与切片优化实践',
    warehouse: 'W2-EXTERNAL',
    businessLineCode: 'EXT',
    projectOrOrderId: 'ECO-AI-05',
    catalogL1: '培训服务',
    docCategoryCode: 'ZT',
    version: 'v1.0',
    lifecycleStatus: 'ARCHIVED',
    securityTier: 'S1',
    owner: '赵凯',
    createdAt: '2026-11-12',
    updatedAt: '2026-11-12',
    sourceChannel: '智能文档中心',
    tags: ['外部情报', 'RAG架构', '切片策略', '混合检索', 'RRF'],
    summary: '探讨企业级知识库在多文档格式解析（DOCX/PDF/XLSX）中 400-600 字动态重叠切片、BM25+向量 RRF 融合及元数据加权的最佳工程实践。',
    content:
      '一、切片粒度平衡：短切片（200字以下）易丢失完整数字口径，长切片（1500字以上）导致向量稀释；按标题+段落 400–600 字切分兼顾精准命中与上下文完整。\n' +
      '二、混合召回必要性：工单编号（如 WO-2026Q4-418）与特定制度百分比高度依赖精确词法 BM25，而跨表达语义问句依赖同义词与余弦相似度融合。'
  }
];

export const LOBSTER_PROMPT_TEMPLATES = [
  {
    id: 'prompt-anti-reinvention',
    title: '1. 相似文档复用与防重复造轮子（智能交付启动包）',
    targetScenario: '新工单承接 / 避免从零编写同类方案',
    code: `你正在担任昆仑数智数字化咨询中心资深咨询顾问（遵循「AI 起草，人署名；系统建议，人拍板」）。
请基于从 W1-INTERNAL 检出的相似高分归档文档骨架【{{similarDocNames}}】，为新工单「{{newOrderTitle}}」起草交付方案初稿：
1. 复用成熟框架：保留相似文档中的核心评估维度、指标定义与合规条款矩阵；
2. 聚焦本次差异：面向服务对象「{{clientType}}」及核心痛点补充差异化对策与阶段里程碑；
3. 事实边界守则：严禁编造未提供的绩效数值或客户资料，引用历史口径请保留原文编号；
4. 归档命名建议：在文末按 {YYYYMMDD}_{业务线}_{工单号}_{类型}_{主题}_{版本}_{状态}_{作者}.docx 给出建议命名交由责任人署名。`
  },
  {
    id: 'prompt-auto-archive',
    title: '2. 龙虾对话窗产出物一键规范分类与命名校验',
    targetScenario: '龙虾对话完成后快速归档至 W1 / W2 仓',
    code: `请按《文档归档与命名标准》（包3-场景十五）对以上对话产出的方案/纪要进行结构化归档预处理：
- 判定仓库归属：W1-INTERNAL（内部交付与管理）或 W2-EXTERNAL（外部行业情报）
- 识别 6 大业务域编码（KT/YJ/ZF/YQ/CX/GL 或 EXT）与 8 类文档编码（FA/BG/ZB/JY/FP/CD/ZT/TS）
- 校验安全红线：确认不含 /admin 原始群聊消息全文、个人发言排行或明文密码凭据（命中 S4 则立即阻断）
- 输出：16 项 YAML Frontmatter 元数据头 + 5 层标准归档目录 + 无空格括号的标准 8 段文件名。`
  },
  {
    id: 'prompt-group-digest-to-doc',
    title: '3. 38 公开群摘要沉淀转正式文档与工单草稿',
    targetScenario: '群透明同步记录 → 部门沉淀文档（JY / CD）',
    code: `基于今日公开飞书群透明同步摘要输入，生成标准化周度会议纪要或部门知识沉淀卡片（JY/CD）：
1. 严格隐私隔离：隐藏所有发言人流水原文与统计排行，仅提炼共性议题、明确结论与责任工单指向；
2. 对齐部门口径：区分「任务包计划绩效口径」与「工单提报确认绩效口径」，不混淆两者百分比；
3. 末尾列出可复用的关键词标签（3-6 个），便于 BM25 + 向量混合引擎在 5 分钟内完成切片索引。`
  },
  {
    id: 'prompt-stock-audit',
    title: '4. 存量非标文档批量清洗与纠偏清单生成',
    targetScenario: '历史存量文档治理与 100% 合规入库',
    code: `请对照《文档归档与命名标准》第 3 章（DOC_NAME_REGEX）审计以下历史存量文件列表：
1. 逐条列出缺失段（如缺少 YYYYMMDD、业务线码、工单号，或误含「最终版/修改/最新/(2)」噪音词）；
2. 根据文件摘要正文自动推断最匹配的 10 大一级服务目录（catalogL1）与安全密级（S1-S4）；
3. 输出「原文件名 -> 标准新文件名 -> 目标 5 层归档路径」映射确认表，供承接主责人一键批准执行。`
  }
];
