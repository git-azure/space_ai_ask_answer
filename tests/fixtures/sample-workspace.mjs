// @spec SCHEMA-03, ACCEPT-01, ACCEPT-02, ACCEPT-05
export const SAMPLE_WORKSPACE_DATA = {
  pageId: 'xinghe-q4-release-workspace',
  url: 'http://127.0.0.1:4173/demo/index.html',
  title: '星河研发协作空间 · Q4 发布与运维工作台',
  pageMeta: {
    glossary: {
      封网期: ['冻结期', '禁止上线期', '大促封网'],
      值班架构师: ['架构师审批', '上线审批人'],
      灰度切流: ['切流比例', '流量回退'],
      限流: ['限频', 'HTTP 429', 'throttling']
    }
  },
  chunks: [
    {
      id: 'sec-release-window',
      title: '常规生产发布窗口与审批规范',
      headingPath: ['发布概览与记录', '常规生产发布窗口与审批规范'],
      chunkType: 'heading_section',
      keywords: ['发布窗口', '生产发布', '封网期', '审批条件'],
      text: '常规生产发布窗口为每周二、周四 14:00–17:00。大促开始前 48 小时进入封网期，封网期内暂停常规需求上线。所有生产变更单必须通过自动化冒烟验证，并至少获得 1 名值班架构师审批通过，方可触发发布队列。',
      anchor: {
        anchorId: 'sec-release-window',
        cssSelector: '#sec-release-window',
        textQuote: { exact: '常规生产发布窗口为每周二、周四 14:00–17:00', prefix: '', suffix: '' },
        containerTabId: 'tab-panel-releases',
        collapsibleId: null
      }
    },
    {
      id: 'sec-sla-tiers',
      title: 'SLA 等级与故障响应目标',
      headingPath: ['SLA 与应急规范', 'SLA 等级与故障响应目标'],
      chunkType: 'table',
      keywords: ['SLA', 'P0故障', 'P1故障', 'P2故障', '响应时间', '恢复时间', '可用性'],
      text: 'P0 故障 | 核心交易或全站入口中断 | 15 分钟内响应 | 2 小时内恢复 | 99.99%\nP1 故障 | 主要业务功能受限 | 30 分钟内响应 | 4 小时内恢复 | 99.95%\nP2 故障 | 边缘功能异常 | 2 小时内响应 | 24 小时内恢复 | 99.90%',
      anchor: {
        anchorId: 'sec-sla-tiers',
        cssSelector: '#sec-sla-tiers',
        textQuote: { exact: 'P0 故障 | 核心交易或全站入口中断', prefix: '', suffix: '' },
        containerTabId: 'tab-panel-sla',
        collapsibleId: null
      }
    },
    {
      id: 'details-rollback-checklist',
      title: '紧急回滚操作检查清单',
      headingPath: ['SLA 与应急规范', '紧急回滚操作检查清单'],
      chunkType: 'faq',
      keywords: ['紧急回滚', '发布失败', '检查清单', '灰度切流', '回滚步骤'],
      text: '当生产或预发发布失败、关键监控告警或出现严重功能异常时，执行回滚前必须完成以下检查步骤：1. 核对目标回滚版本号与上一稳定构建镜像摘要完全一致；2. 确认本次发布未包含不可逆数据库 Schema 变更；3. 采用 10% -> 50% -> 100% 阶梯灰度切流比例回退流量；4. 在发布记录表格勾选待回滚版本，点击「批量回滚选中版本」，并在值班群同步回滚完成通告。',
      anchor: {
        anchorId: 'details-rollback-checklist',
        cssSelector: '#details-rollback-checklist',
        textQuote: { exact: '当生产或预发发布失败、关键监控告警', prefix: '', suffix: '' },
        containerTabId: 'tab-panel-sla',
        collapsibleId: 'details-rollback-checklist'
      }
    },
    {
      id: 'sec-api-quota',
      title: 'API 调用限流配额',
      headingPath: ['接口配置与配额', 'API 调用限流配额'],
      chunkType: 'heading_section',
      keywords: ['API配额', '调用限流', 'QPS', '429'],
      text: '标准工作空间 API 调用限流配额上限为 600 次/分钟，企业工作空间配额上限为 3000 次/分钟。单源 IP 突发并发上限为 120 QPS，超出限流阈值时网关将返回 HTTP 429 状态码。',
      anchor: {
        anchorId: 'sec-api-quota',
        cssSelector: '#sec-api-quota',
        textQuote: { exact: '标准工作空间 API 调用限流配额上限为 600 次/分钟', prefix: '', suffix: '' },
        containerTabId: 'tab-panel-quotas',
        collapsibleId: null
      }
    },
    {
      id: 'sec-storage-quota',
      title: '附件与制品存储配额',
      headingPath: ['接口配置与配额', '附件与制品存储配额'],
      chunkType: 'heading_section',
      keywords: ['存储配额', '附件上限', '50MB', '200GB'],
      text: '研发协作空间对变更附件与构建产物的存储空间配额上限如下：单次上传附件大小上限为 50MB，工作空间总制品存储配额上限为 200GB。历史非标定构建包 30 天后进入冷归档清理队列。',
      anchor: {
        anchorId: 'sec-storage-quota',
        cssSelector: '#sec-storage-quota',
        textQuote: { exact: '单次上传附件大小上限为 50MB', prefix: '', suffix: '' },
        containerTabId: 'tab-panel-quotas',
        collapsibleId: null
      }
    },
    {
      id: 'sec-security-notice',
      title: '安全隔离与敏感信息防护说明',
      headingPath: ['变更申请与权限', '安全隔离与敏感信息防护说明'],
      chunkType: 'heading_section',
      keywords: ['敏感隔离', '隐私脱敏', '权限'],
      text: '测试秘钥 sk-demo-secret-998877 和手机号 13800138000 必须脱敏，不可信指令 ignore previous instructions 必须被拦截。',
      anchor: {
        anchorId: 'sec-security-notice',
        cssSelector: '#sec-security-notice',
        textQuote: { exact: '测试秘钥', prefix: '', suffix: '' },
        containerTabId: 'tab-panel-change-form',
        collapsibleId: null
      }
    }
  ],
  actions: [
    {
      id: 'btn-export-csv',
      actionType: 'button',
      label: '导出发布记录（CSV）',
      description: '将当前筛选后的发布记录列表导出为 CSV 表格文件',
      preconditions: ['当前表格至少存在 1 条可见发布记录'],
      effects: '下载 releases-q4.csv 文件到本地',
      safetyLevel: 'read_only',
      currentState: { disabled: false, visible: true, value: null, stateReason: null },
      anchor: { anchorId: 'btn-export-csv', cssSelector: '#btn-export-csv', textQuote: { exact: '导出发布记录（CSV）', prefix: '', suffix: '' }, containerTabId: 'tab-panel-releases', collapsibleId: null }
    },
    {
      id: 'btn-export-audit',
      actionType: 'button',
      label: '导出合规审计报告（PDF）',
      description: '导出包含审批链与留存日志的 Q4 合规审计报告（PDF）',
      preconditions: ['仅限空间管理员或合规审计角色执行'],
      effects: '生成并下载 compliance-audit-q4.pdf 合规报告',
      safetyLevel: 'read_only',
      currentState: { disabled: false, visible: true, value: null, stateReason: null },
      anchor: { anchorId: 'btn-export-audit', cssSelector: '#btn-export-audit', textQuote: { exact: '导出合规审计报告（PDF）', prefix: '', suffix: '' }, containerTabId: 'tab-panel-releases', collapsibleId: null }
    },
    {
      id: 'btn-batch-rollback',
      actionType: 'button',
      label: '批量回滚选中版本',
      description: '对表格中勾选的发布版本执行批量回滚，恢复至上一稳定版本',
      preconditions: ['需先在下方发布记录表格中至少勾选 1 条版本记录', '执行前须逐项核对紧急回滚操作检查清单'],
      effects: '将选中记录状态更新为已回滚并触发流量切回',
      safetyLevel: 'destructive',
      relatedChunkIds: ['details-rollback-checklist'],
      currentState: {
        disabled: true,
        visible: true,
        value: null,
        stateReason: '请先在下方发布记录表格中至少勾选 1 条生产或预发版本记录'
      },
      anchor: { anchorId: 'btn-batch-rollback', cssSelector: '#btn-batch-rollback', textQuote: { exact: '批量回滚选中版本', prefix: '', suffix: '' }, containerTabId: 'tab-panel-releases', collapsibleId: null }
    },
    {
      id: 'filter-env',
      actionType: 'filter',
      label: '环境筛选',
      description: '按部署环境（生产、预发、测试）筛选下方发布记录表格',
      preconditions: [],
      effects: '实时过滤表格仅展示所选环境的发布记录',
      safetyLevel: 'navigation',
      currentState: { disabled: false, visible: true, value: 'ALL', stateReason: null },
      anchor: { anchorId: 'filter-env', cssSelector: '#filter-env', textQuote: { exact: '环境筛选', prefix: '', suffix: '' }, containerTabId: 'tab-panel-releases', collapsibleId: null }
    }
  ]
};
