// @spec SCHEMA-06, FUNC-02
const INITIAL_RELEASES = [
  { id: 'rel-1', version: 'v4.12.0', service: 'order-gateway', env: '生产', status: '已发布', owner: '陈明', time: '2026-12-03 14:30' },
  { id: 'rel-2', version: 'v4.11.4', service: 'billing-core', env: '生产', status: '已发布', owner: '林静', time: '2026-12-01 15:10' },
  { id: 'rel-3', version: 'v4.13.0-rc1', service: 'search-indexer', env: '预发', status: '进行中', owner: '周宇', time: '2026-12-08 11:20' },
  { id: 'rel-4', version: 'v4.10.9', service: 'notify-worker', env: '生产', status: '已回滚', owner: '王蕾', time: '2026-11-28 16:05' },
  { id: 'rel-5', version: 'v4.13.0-dev', service: 'auth-session', env: '测试', status: '已发布', owner: '赵凯', time: '2026-12-08 09:45' },
  { id: 'rel-6', version: 'v4.12.2', service: 'quota-guard', env: '预发', status: '已发布', owner: '陈明', time: '2026-12-05 16:40' }
];

let releases = [...INITIAL_RELEASES];
const selectedIds = new Set();

function showToast(msg) {
  const toast = document.getElementById('ws-toast');
  if (!toast) return;
  toast.textContent = msg;
  toast.hidden = false;
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => {
    toast.hidden = true;
  }, 3200);
}

function getFilteredReleases() {
  const envVal = document.getElementById('filter-env')?.value || 'ALL';
  const statusVal = document.getElementById('filter-status')?.value || 'ALL';
  const keyword = (document.getElementById('filter-search')?.value || '').trim().toLowerCase();

  return releases.filter((item) => {
    if (envVal !== 'ALL' && item.env !== envVal) return false;
    if (statusVal !== 'ALL' && item.status !== statusVal) return false;
    if (keyword) {
      const hay = `${item.version} ${item.service} ${item.owner} ${item.env}`.toLowerCase();
      if (!hay.includes(keyword)) return false;
    }
    return true;
  });
}

function syncBatchRollbackState() {
  const btn = document.getElementById('btn-batch-rollback');
  if (!btn) return;
  const count = selectedIds.size;
  if (count === 0) {
    btn.disabled = true;
    btn.textContent = '批量回滚选中版本';
    btn.setAttribute('data-ai-state-reason', '请先在下方发布记录表格中至少勾选 1 条生产或预发版本记录');
  } else {
    btn.disabled = false;
    btn.textContent = `批量回滚选中版本 (${count})`;
    btn.setAttribute('data-ai-state-reason', `已勾选 ${count} 条发布记录，确认检查清单后可点击执行批量回滚`);
  }
}

function renderReleaseTable() {
  const tbody = document.getElementById('release-table-body');
  if (!tbody) return;
  const rows = getFilteredReleases();

  if (rows.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7">暂无匹配当前筛选条件的发布记录。</td></tr>';
    syncBatchRollbackState();
    return;
  }

  tbody.innerHTML = rows
    .map((item) => {
      const pillClass =
        item.status === '已发布' ? 'ws-pill-ok' : item.status === '进行中' ? 'ws-pill-warn' : 'ws-pill-danger';
      const checkedAttr = selectedIds.has(item.id) ? 'checked' : '';
      return `
        <tr>
          <td>
            <input type="checkbox" class="row-select-cb" data-release-id="${item.id}" aria-label="选择版本 ${item.version}" ${checkedAttr} />
          </td>
          <td><code>${item.version}</code></td>
          <td>${item.service}</td>
          <td>${item.env}</td>
          <td><span class="ws-pill ${pillClass}">${item.status}</span></td>
          <td>${item.owner}</td>
          <td>${item.time}</td>
        </tr>
      `;
    })
    .join('');

  tbody.querySelectorAll('.row-select-cb').forEach((cb) => {
    cb.addEventListener('change', (e) => {
      const id = e.target.getAttribute('data-release-id');
      if (e.target.checked) {
        selectedIds.add(id);
      } else {
        selectedIds.delete(id);
      }
      syncBatchRollbackState();
    });
  });

  syncBatchRollbackState();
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
  document.getElementById('filter-env')?.addEventListener('change', renderReleaseTable);
  document.getElementById('filter-status')?.addEventListener('change', renderReleaseTable);
  document.getElementById('filter-search')?.addEventListener('input', renderReleaseTable);

  document.getElementById('btn-reset-filters')?.addEventListener('click', () => {
    document.getElementById('filter-env').value = 'ALL';
    document.getElementById('filter-status').value = 'ALL';
    document.getElementById('filter-search').value = '';
    renderReleaseTable();
    showToast('已重置所有发布记录筛选条件。');
  });

  document.getElementById('btn-export-csv')?.addEventListener('click', () => {
    const count = getFilteredReleases().length;
    showToast(`已生成 releases-q4.csv（包含 ${count} 条发布记录）。`);
  });

  document.getElementById('btn-export-audit')?.addEventListener('click', () => {
    showToast('已生成 Q4 合规审计报告 compliance-audit-q4.pdf。');
  });

  document.getElementById('btn-batch-rollback')?.addEventListener('click', () => {
    if (selectedIds.size === 0) return;
    releases = releases.map((r) => (selectedIds.has(r.id) ? { ...r, status: '已回滚' } : r));
    const count = selectedIds.size;
    selectedIds.clear();
    renderReleaseTable();
    showToast(`已提交 ${count} 条版本记录的回滚任务。`);
  });

  const modal = document.getElementById('modal-new-release');
  document.getElementById('btn-new-release')?.addEventListener('click', () => {
    if (modal) modal.hidden = false;
  });
  document.getElementById('btn-close-modal')?.addEventListener('click', () => {
    if (modal) modal.hidden = true;
  });
  document.getElementById('form-new-release-modal')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const svc = document.getElementById('modal-service').value.trim() || 'core-api';
    const ver = document.getElementById('modal-version').value.trim() || 'v4.14.0';
    const env = document.getElementById('modal-env').value;
    releases.unshift({
      id: `rel-${Date.now()}`,
      version: ver,
      service: svc,
      env,
      status: '进行中',
      owner: '当前用户',
      time: '2026-12-08 18:30'
    });
    if (modal) modal.hidden = true;
    renderReleaseTable();
    showToast(`已创建发布计划 ${ver}（${svc} · ${env}）。`);
  });

  document.getElementById('form-change-request')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const svc = document.getElementById('change-service').value;
    showToast(`已提交「${svc}」变更审批申请，正在等待值班架构师审批。`);
  });
}

function bootDemoWorkspace() {
  initTabs();
  initToolbarAndModals();
  renderReleaseTable();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootDemoWorkspace);
} else {
  bootDemoWorkspace();
}
