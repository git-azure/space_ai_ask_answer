// @spec SCHEMA-06, FUNC-02
const INITIAL_ORDERS = [
  { id: 'WO-2026Q4-418', title: '集团大模型算力统筹与治理方案', line: '集团科技业务线', clientType: '集团部门', status: '工单执行人填写中', owner: '张明', due: '2026-12-15', perf: '3.2 万' },
  { id: 'WO-2026Q4-415', title: '重点省份政务云安全等保合规评估', line: '政府支持业务线', clientType: '政企客户', status: '工单委托人审核', owner: '林静', due: '2026-12-12', perf: '2.8 万' },
  { id: 'WO-2026Q4-409', title: '央企数字化成熟度对标诊断报告', line: '央企咨询业务线', clientType: '央企集团', status: '交叉审核', owner: '陈宇', due: '2026-12-10', perf: '4.5 万' },
  { id: 'WO-2026Q4-402', title: '2026Q4 行业大模型标杆案例深读切片汇编', line: '公司研究业务线', clientType: '公司管理层', status: '已结束', owner: '王蕾', due: '2026-12-05', perf: '2.4 万' },
  { id: 'WO-2026Q4-396', title: '智能客服知识图谱与语义底座原型验证', line: '服务创新业务线', clientType: '生态伙伴', status: '标准小组审核', owner: '赵凯', due: '2026-12-18', perf: '1.9 万' },
  { id: 'WO-2026Q4-388', title: '超级个体 AI 提效工具包 45 场景验收归档', line: '集团科技业务线', clientType: '数字化咨询中心内部', status: '已结束', owner: '张明', due: '2026-12-01', perf: '3.0 万' }
];

let orders = [...INITIAL_ORDERS];
const selectedOrderIds = new Set();

function showToast(msg) {
  const toast = document.getElementById('ws-toast');
  if (!toast) return;
  toast.textContent = msg;
  toast.hidden = false;
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => {
    toast.hidden = true;
  }, 3400);
}

function getFilteredOrders() {
  const lineVal = document.getElementById('filter-line')?.value || 'ALL';
  const statusVal = document.getElementById('filter-status')?.value || 'ALL';
  const keyword = (document.getElementById('filter-search')?.value || '').trim().toLowerCase();

  return orders.filter((item) => {
    if (lineVal !== 'ALL' && item.line !== lineVal) return false;
    if (statusVal !== 'ALL' && item.status !== statusVal) return false;
    if (keyword) {
      const hay = `${item.id} ${item.title} ${item.line} ${item.owner} ${item.clientType}`.toLowerCase();
      if (!hay.includes(keyword)) return false;
    }
    return true;
  });
}

function syncSuperviseButtonState() {
  const btn = document.getElementById('btn-feishu-supervise');
  if (!btn) return;
  const count = selectedOrderIds.size;
  if (count === 0) {
    btn.disabled = true;
    btn.textContent = '推送飞书群督办';
    btn.setAttribute(
      'data-ai-state-reason',
      '请先在下方工单台账表格中至少勾选 1 张待跟进或滞后工单，遵循「系统建议，人拍板」原则确认后再推送'
    );
  } else {
    btn.disabled = false;
    btn.textContent = `推送飞书群督办 (${count})`;
    btn.setAttribute(
      'data-ai-state-reason',
      `已勾选 ${count} 张工单，可推送督办消息至关联项目飞书群`
    );
  }
}

function renderOrderTable() {
  const tbody = document.getElementById('order-table-body');
  if (!tbody) return;
  const rows = getFilteredOrders();

  if (rows.length === 0) {
    tbody.innerHTML = '<tr><td colspan="8">暂无匹配当前筛选条件的工单记录。</td></tr>';
    syncSuperviseButtonState();
    return;
  }

  tbody.innerHTML = rows
    .map((item) => {
      const pillClass =
        item.status === '已结束' ? 'ws-pill-ok' : item.status === '工单执行人填写中' ? 'ws-pill-danger' : 'ws-pill-warn';
      const checkedAttr = selectedOrderIds.has(item.id) ? 'checked' : '';
      return `
        <tr>
          <td>
            <input type="checkbox" class="row-select-cb" data-order-id="${item.id}" aria-label="选择工单 ${item.id}" ${checkedAttr} />
          </td>
          <td><code>${item.id}</code></td>
          <td>${item.title}</td>
          <td>${item.line}</td>
          <td>${item.owner}</td>
          <td><span class="ws-pill ${pillClass}">${item.status}</span></td>
          <td>${item.due}</td>
          <td>${item.perf}</td>
        </tr>
      `;
    })
    .join('');

  tbody.querySelectorAll('.row-select-cb').forEach((cb) => {
    cb.addEventListener('change', (e) => {
      const id = e.target.getAttribute('data-order-id');
      if (e.target.checked) {
        selectedOrderIds.add(id);
      } else {
        selectedOrderIds.delete(id);
      }
      syncSuperviseButtonState();
    });
  });

  syncSuperviseButtonState();
}

function initTabs() {
  const tabs = [...document.querySelectorAll('[role="tab"]')];
  const panels = [...document.querySelectorAll('[role="tabpanel"]')];

  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const targetId = tab.getAttribute('aria-controls');
      tabs.forEach((t) => t.setAttribute('aria-selected', t === tab ? 'true' : 'false'));
      panels.forEach((panel) => {
        panel.hidden = panel.id !== targetId;
      });
    });
  });
}

function initToolbarAndModals() {
  document.getElementById('filter-line')?.addEventListener('change', renderOrderTable);
  document.getElementById('filter-status')?.addEventListener('change', renderOrderTable);
  document.getElementById('filter-search')?.addEventListener('input', renderOrderTable);

  document.getElementById('btn-reset-filters')?.addEventListener('click', () => {
    document.getElementById('filter-line').value = 'ALL';
    document.getElementById('filter-status').value = 'ALL';
    document.getElementById('filter-search').value = '';
    renderOrderTable();
    showToast('已重置业务线、流程态与关键词筛选条件。');
  });

  document.getElementById('btn-export-orders-csv')?.addEventListener('click', () => {
    const count = getFilteredOrders().length;
    showToast(`已生成 111 字段标准工单台账 huoshui-orders-2026Q4.csv（包含 ${count} 条记录）。`);
  });

  document.getElementById('btn-export-rag-zip')?.addEventListener('click', () => {
    showToast('已打包双仓 RAG 语料导出任务（内部交付仓 34,630 条 + 外部情报仓 55 条）。');
  });

  document.getElementById('btn-feishu-supervise')?.addEventListener('click', () => {
    if (selectedOrderIds.size === 0) return;
    const count = selectedOrderIds.size;
    selectedOrderIds.clear();
    renderOrderTable();
    showToast(`已按「系统建议，人拍板」确认：向关联飞书群推送 ${count} 张工单督办提醒。`);
  });

  const modal = document.getElementById('modal-new-order');
  document.getElementById('btn-new-order')?.addEventListener('click', () => {
    if (modal) modal.hidden = false;
  });
  document.getElementById('btn-close-modal')?.addEventListener('click', () => {
    if (modal) modal.hidden = true;
  });
  document.getElementById('btn-ai-prefill-order')?.addEventListener('click', () => {
    document.getElementById('modal-order-title').value = '政务支持线智能问数指标口径梳理专项';
    document.getElementById('modal-order-line').value = '政府支持业务线';
    document.getElementById('modal-order-catalog').value = '轻咨询服务 / 数据治理咨询';
    showToast('已通过「零·说人话」语义解析自动填充服务对象、三级目录与费用渠道。');
  });
  document.getElementById('form-new-order-modal')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const title = document.getElementById('modal-order-title').value.trim() || '新建咨询支持工单';
    const line = document.getElementById('modal-order-line').value;
    orders.unshift({
      id: `WO-2026Q4-${Math.floor(420 + Math.random() * 80)}`,
      title,
      line,
      clientType: '集团部门',
      status: '工单执行人填写中',
      owner: '当前承接人',
      due: '2026-12-22',
      perf: '待核算'
    });
    if (modal) modal.hidden = true;
    renderOrderTable();
    showToast(`已发起工单「${title}」（${line}），进入工单承接负责人确认环节。`);
  });

  document.getElementById('form-supervision-draft')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const targetDoc = document.getElementById('draft-doc-category').value;
    showToast(`已触发「${targetDoc}」AI 起草任务（遵循 AI 起草、人署名原则）。`);
  });
}

function bootDemoWorkspace() {
  initTabs();
  initToolbarAndModals();
  renderOrderTable();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootDemoWorkspace);
} else {
  bootDemoWorkspace();
}
