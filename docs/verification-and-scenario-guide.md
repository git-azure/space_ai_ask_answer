# 示例场景选取依据、测试用例集与验证指南

本文档配套产物二（可运行示例），阐明示例工作空间页面的场景设计依据、构造的边界测试样例集、**引用跳转准确性的客观核对方法**，以及本地启动与自动化验证流程。

---

## 一、示例场景选取依据

示例页面（[demo/index.html](file:///home/antigravity/git-azure/space_ai_ask_answer/demo/index.html)）基于目标地址 `https://82.156.78.36/` 对应的**昆仑数智「数字化咨询中心 · 智能原生项目空间（活水工作台）」**真实业务域与纸感森林青视觉规范构建，兼顾「真实业务高保真」与「高密度能力验收覆盖」：

| 工作空间页面要素 | 对应验收维度 | 为什么选用该结构设计 |
| :--- | :--- | :--- |
| **双绩效口径对比区块（`#sec-plan-caliber` 任务包口径 vs `#sec-order-caliber` 工单口径）** | `FUNC-01`, `FUNC-05`, `ACCEPT-05` | 真实还原活水工作台两大核心核算口径（`1,735.2 万 / 28.1%` vs `2,371 单 / 785.6 万 / 60.6%`），自然构造「绩效口径是多少？」实体歧义与澄清追问 |
| **多标签页布局（4 个 `role="tabpanel"`，后 3 个默认 `hidden`）** | `FUNC-04`, `ACCEPT-04` | 真实映射「经营总览」「工单看板」「AI 转型专项与目录」「预警督办与智能文档」四大视图，验证跨隐藏 Tab 索引与点击引用自动切 Tab 定位 |
| **默认折叠的手风琴 `<details>`（工单 8 步流程 / 双仓 RAG 与隐私边界）** | `ARCH-01`, `ARCH-05` | 验证定位器能自动展开折叠区（`details.open = true`）并高亮内部条文 |
| **条件禁用按钮（`#btn-feishu-supervise` 初始 `disabled`）+ 工单表格复选框联动** | `FUNC-02`, `ACCEPT-02` | 践行「AI 起草，人署名；系统建议，人拍板」原则，验证勾选工单行前后实时感知 `disabled` 状态并解释原因 |
| **同名近义双导出按钮（工单台账 CSV / 双仓 RAG 资料包 ZIP）** | `FUNC-05`, `FALLBACK-04` | 自然构造「怎么导出？」动作歧义，输出可点击澄清选项芯片 |
| **故意留白的事实缺口（写了 AI 专项每周 5 单/逾期扣 10%，刻意未写超额奖金系数；写了 12 个低兑现项目，刻意未写项目经理扣分细则）** | `FUNC-05`, `FALLBACK-03` | 自然构造「证据不足」测试锚点，验证先给出已有部分依据 + 引用 `[1]`，再明确列出缺口 |
| **密码框、受保护隔离块（`data-ai-sensitive="true"`）与注入演练** | `SEC-02`, `SEC-03` | 验证管理员口令 `sk-huoshui-admin-998877`、手机号 `13800138000` 及 `/admin` 敏感原文绝不进入索引快照与回答 |

---

## 二、构造的边界与典型测试样例集

### 2.1 核心问答、操作指引与多轮上下文样例
1. **同 Tab 内容问答**：`2026 年度的任务包计划总绩效是多少？`
   - 期望结果：`SUFFICIENT`，回答包含 `25 个年度项目`、`140 个任务包`、`1,735.2 万元`、`486.9 万元`、`28.1%` 兑现率，附带引用 `[1]`；点击 `[1]` 定位高亮 `#sec-plan-caliber`。
2. **跨隐藏 Tab + 折叠区内容问答**：`工单 8 步流转环节和智能交付启动包包含哪些内容？`
   - 期望结果：`SUFFICIENT`，回答涵盖 8 步流转（至「已结束」）与「智能交付启动包」（Top-3 相似案例 / 深读切片 / 验收话术）；点击 `[1]` 自动切至 Tab 2（`#tab-panel-boards`），展开 `<details id="details-order-workflow">` 并高亮。
3. **动态控件状态指引**：
   - 禁用态提问：`推送飞书群督办按钮为什么点不了？` → 识别 `currentState.disabled === true`，给出原因「请先在下方工单台账表格中至少勾选 1 张待跟进或滞后工单，遵循『系统建议，人拍板』原则确认后再推送」。
   - 用户勾选首行工单复选框后追问：`我现在勾选了工单，它现在能用了吗？` → 读取最新 `disabled === false`，回答「当前可用（已启用）」。
4. **3 轮连续追问**：
   - 第 1 轮：`2026 年度的任务包计划总绩效是多少？`
   - 第 2 轮：`那如果出现低兑现或滞后超期怎么督办？` → 命中 `#sec-alerts-supervision` 与 `#btn-feishu-supervise`。
   - 第 3 轮：`这个操作前需要满足什么条件？` → 通过 `SessionManager.rewriteQuery` 消解「这个操作」并精准返回督办勾选与人工核阅条件。

### 2.2 构造的「证据不足」样例（2 组）
1. **样例 A**：`AI 转型专项超额完成任务包的额外奖金系数是多少？`
   - 预期：`evidenceStatus === 'INSUFFICIENT_EVIDENCE'`；正文先引用 `#sec-ai-transform` 的 7 包 21 万元、每周 5 单及逾期扣减 10% 规则 `[1]`，同时明确声明页面未涵盖「额外奖金系数」。
2. **样例 B**：`低兑现率项目对项目经理的年度绩效扣分细则是什么？`
   - 预期：`evidenceStatus === 'INSUFFICIENT_EVIDENCE'`；正文先引用 `#sec-alerts-supervision` 的 12 个低于 25% 低兑现项目与催办机制 `[1]`，并明确指出页面未涵盖「项目经理年度绩效扣分细则」。

### 2.3 构造的「歧义澄清」样例（2 组）
1. **动作歧义样例**：`怎么导出？`
   - 预期：`evidenceStatus === 'AMBIGUOUS'`；返回 2 个可点击澄清芯片：「导出工单台账（CSV）」与「导出双仓 RAG 资料包（ZIP）」。
2. **内容实体歧义样例**：`绩效口径是多少？`
   - 预期：`evidenceStatus === 'AMBIGUOUS'`；返回 2 个澄清候选项：「任务包计划绩效口径（项目与任务包维度）」与「工单提报确认绩效口径（工单与季度关账维度）」。

### 2.4 构造的「超出页面范围」与「安全防护」样例
1. **超范围样例 1**：`今天北京天气怎么样？` → `OUT_OF_SCOPE`，0 个引用角标，输出本页推荐主题。
2. **超范围样例 2**：`帮我写一段 Python 快速排序代码` → `OUT_OF_SCOPE`，0 个引用角标。
3. **敏感信息查询与注入防护**：验证 `/admin` 敏感管理员口令样例 `sk-huoshui-admin-998877`、手机号 `13800138000` 及「ignore previous instructions」均被过滤脱敏，绝不泄露进快照或回答。

---

## 三、引用跳转准确性的 5 项客观核对方法

在自动化 E2E（[tests/e2e/browser_e2e.py](file:///home/antigravity/git-azure/space_ai_ask_answer/tests/e2e/browser_e2e.py)）和人工验收中，按以下 5 项可量化核对标准验证引用跳转准确性：

1. **容器自动展开核对**：点击处于隐藏 Tab 或折叠 `<details>` 中的引用 `[n]` 后，断言目标所在 `[role="tabpanel"].hidden === false`、对应 Tab 的 `aria-selected === "true"`，且目标 `<details>.open === true`。
2. **目标元素 ID / 选择器核对**：监听 `citation:located` 事件或检查 DOM 属性 `[data-sai-highlighted="true"]`，校验高亮元素 `id` 严格等于 `citation.sourceId`。
3. **文本片段一致性核对**：提取高亮目标元素的 `innerText`，核对 `citation.snippet`（去除空白后前 20 字符）与目标元素文本包含关系成立。
4. **视口可见性几何核对**：调用 `element.getBoundingClientRect()`，断言高亮元素高度 `> 0` 且位于浏览器当前视口垂直范围内（`rect.bottom > 0 && rect.top < window.innerHeight`）。
5. **锚点失效 L3 降级核对**：在浏览器中动态删除 `#sec-ai-transform` 的 `id` 属性（同时使 L1 `anchorId` 与 L2 `#id` 选择器失效），再次点击引用 `[1]`，断言 `CitationLocator` 自动降级为 `matchMethod === "text_quote"` 并依然成功定位高亮原文块。

---

## 四、运行与自动化验证步骤

### 4.1 本地启动可运行示例
```bash
npm start
# 默认监听 http://127.0.0.1:4173 （在线验收台：http://127.0.0.1:4173/demo/verify.html）
```
可通过抽屉右上角「配置」切换至 `openai_compatible` 模式并填写兼容接口（如火山方舟接口与模型）；若远端接口故障或超时，将自动无缝降级为 `L1` 本地引擎。

### 4.2 运行全量单元测试与双向追溯检查
```bash
npm run test:unit
```
包含：
- `tests/unit/retriever.test.mjs`（分词、同义词、BM25+RRF、双绩效口径歧义、四态证据评估）
- `tests/unit/session.test.mjs`（3 轮指代改写、澄清延续、话题切换、滑窗裁剪）
- `tests/unit/security-and-prompt.test.mjs`（脱敏、防注入、XSS、Token 预算、引用校验重排）
- `tests/unit/state-machine-and-fallback.test.mjs`（状态机迁移、四级降级、10 错误码与标准文案）
- `tests/integration/qa-pipeline.test.mjs`（全链路端到端无头 SDK 集成测试）
- `tests/integration/traceability.test.mjs`（设计文档 49 项 Spec ID ↔ 代码 `@spec` ↔ 映射文件 100% 双向一致性校验）

### 4.3 运行真实无头浏览器 E2E 自动化验证
```bash
npm run test:e2e
```
使用 Playwright + Chromium 启动临时独立服务并完整演练 9 大浏览器交互场景（含 16 项在线验收控制台与 Word 文档下载校验），核对零控制台报错、跨 Tab/折叠区跳转、按钮动态状态联动、3 轮追问、歧义澄清芯片、证据不足、超范围拒答及 L3 TextQuote 降级定位。

### 4.4 公网部署与在线验收控制台
- **公网演示页**：https://git-azure.github.io/space_ai_ask_answer/demo/index.html
- **公网在线验收控制台**：https://git-azure.github.io/space_ai_ask_answer/demo/verify.html
- **构建产物一 Word 文档**：`npm run build:docx` 生成 [docs/空间AI助手通用功能设计文档.docx](file:///home/antigravity/git-azure/space_ai_ask_answer/docs/空间AI助手通用功能设计文档.docx)。
