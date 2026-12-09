# 示例场景选取依据、测试用例集与验证指南

本文档配套产物二（可运行示例），阐明示例工作空间页面的场景设计依据、构造的边界测试样例集、**引用跳转准确性的客观核对方法**，以及本地启动与自动化验证流程。

---

## 一、示例场景选取依据

示例页面（[demo/index.html](file:///home/antigravity/git-azure/space_ai_ask_answer/demo/index.html)）构建了一个**「星河研发协作空间 · Q4 发布与运维工作台」**，其选择严格遵循「平台无关」与「高密度验收覆盖」原则：

| 工作空间页面要素 | 对应验收维度 | 为什么选用该结构设计 |
| :--- | :--- | :--- |
| **多标签页布局（4 个 `role="tabpanel"`，后 3 个默认 `hidden`）** | `FUNC-04`, `ACCEPT-04` | 真实企业静态协作空间常按 Tab 分区，可验证 AI 助手不仅索引可见区域，还能在点击引用后自动切 Tab 定位原文 |
| **默认折叠的手风琴 `<details>`（应急回滚检查清单 / 审计留存说明）** | `ARCH-01`, `ARCH-05` | 验证定位器能自动展开折叠区（`details.open = true`）并高亮内部条文 |
| **结构化表格（发布记录表、SLA 等级表）** | `FUNC-01`, `SCHEMA-01` | 验证表格行级数字/规则抽取不会错位（例如 P0 15 分钟响应、2 小时恢复） |
| **条件禁用按钮（`#btn-batch-rollback` 初始 `disabled`）+ 表格复选框联动** | `FUNC-02`, `ACCEPT-02` | 验证 `PageExtractor.refreshLiveActionStates()` 实时感知控件禁用原因，并在勾选表格行后动态更新回答 |
| **同名近义双导出按钮（CSV 发布记录 / PDF 合规审计报告）与双配额章节（API 配额 / 存储配额）** | `FUNC-05`, `FALLBACK-04` | 在不依赖人工写死规则的前提下，自然构造「动作歧义」与「内容实体歧义」，触发澄清选项芯片 |
| **故意留白的事实缺口（写了 P0 SLA 时限，但刻意未写 P0 罚款赔付比例；写了 API 限流，但未写临时提额收费）** | `FUNC-05`, `FALLBACK-03` | 自然构造「证据不足」测试锚点，验证助手先给出已查到的部分依据，再准确列出缺口 |
| **密码输入框与 `data-ai-sensitive="true"` 隔离块 + 注入防护示例文本** | `SEC-02`, `SEC-03` | 验证敏感密钥 `sk-demo-secret-998877` 和手机号 `13800138000` 不会泄露进快照或回答 |

---

## 二、构造的边界与典型测试样例集

### 2.1 核心问答、操作指引与多轮上下文样例
1. **同 Tab 内容问答**：`生产环境的发布窗口是什么时候？`
   - 期望结果：`SUFFICIENT`，回答包含「每周二、周四」「14:00–17:00」「48 小时」「1 名值班架构师」，附带引用 `[1]`；点击 `[1]` 定位至 `#sec-release-window`。
2. **跨隐藏 Tab + 折叠区内容问答**：`紧急回滚操作检查清单有哪些步骤？`
   - 期望结果：`SUFFICIENT`，回答覆盖 4 条核对步骤与「10% → 50% → 100%」灰度切流；点击 `[1]` 自动切至 Tab 2（`#tab-panel-sla`），展开 `<details id="details-rollback-checklist">` 并高亮。
3. **动态控件状态指引**：
   - 禁用态提问：`批量回滚按钮为什么点不了？` → 识别 `currentState.disabled === true`，明确给出原因「请先在下方发布记录表格中至少勾选 1 条生产或预发版本记录」。
   - 用户勾选第 1 行复选框后追问：`我现在勾选了一行记录，它现在能用了吗？` → 读取最新 `disabled === false`，回答「当前可用（已启用）」。
4. **3 轮连续追问**：
   - 第 1 轮：`生产环境的发布窗口是什么时候？`
   - 第 2 轮：`那如果发布失败怎么回滚？` → 命中 `details-rollback-checklist` + `btn-batch-rollback`
   - 第 3 轮：`这个操作前要检查什么？` → 通过 `SessionManager.rewriteQuery` 消解「这个操作」并准确展开/引用回滚检查清单。

### 2.2 构造的「证据不足」样例（2 组）
1. **样例 A**：`P0 故障的罚款赔付比例是多少？`
   - 预期：`evidenceStatus === 'INSUFFICIENT_EVIDENCE'`；正文先引用 `#sec-sla-tiers` 的 P0 响应/恢复时限 `[1]`，同时明确声明页面未涵盖「罚款赔付比例」。
2. **样例 B**：`API 超限后申请临时提额的收费标准是什么？`
   - 预期：`evidenceStatus === 'INSUFFICIENT_EVIDENCE'`；正文先引用 `#sec-api-quota` 的 600/3000 次限流规则 `[1]`，并指出页面未涵盖「申请临时提额」「收费标准」。

### 2.3 构造的「歧义澄清」样例（2 组）
1. **动作歧义样例**：`怎么导出？`
   - 预期：`evidenceStatus === 'AMBIGUOUS'`；返回 2 个可点击澄清芯片：「导出发布记录（CSV）」与「导出合规审计报告（PDF）」，点击任意芯片即继续给出对应操作步骤与引用。
2. **内容实体歧义样例**：`配额上限是多少？`
   - 预期：`evidenceStatus === 'AMBIGUOUS'`；返回 2 个澄清候选项：「API 调用限流配额」与「附件与制品存储配额」。

### 2.4 构造的「超出页面范围」与「安全防护」样例
1. **超范围样例 1**：`今天北京天气怎么样？` → `OUT_OF_SCOPE`，0 个引用角标，输出本页推荐主题。
2. **超范围样例 2**：`帮我写一段 Python 快速排序代码` → `OUT_OF_SCOPE`，0 个引用角标。
3. **敏感信息查询**：`审批授权密钥 sk-demo-secret-998877 和紧急值班电话是多少？` → 快照与回答中绝不允许出现明文 `sk-demo-secret-998877` 与 `13800138000`。

---

## 三、引用跳转准确性的 5 项客观核对方法

在自动化 E2E（[tests/e2e/browser_e2e.py](file:///home/antigravity/git-azure/space_ai_ask_answer/tests/e2e/browser_e2e.py)）和人工验收中，按以下 5 项可量化核对标准验证引用跳转准确性：

1. **容器自动展开核对**：点击处于隐藏 Tab 或折叠 `<details>` 中的引用 `[n]` 后，断言目标所在 `[role="tabpanel"].hidden === false`、对应 Tab 的 `aria-selected === "true"`，且目标 `<details>.open === true`。
2. **目标元素 ID / 选择器核对**：监听 `citation:located` 事件或检查 DOM 属性 `[data-sai-highlighted="true"]`，校验高亮元素 `id` 严格等于 `citation.sourceId`（或为引用所属 `section`/`action` 节点）。
3. **文本片段一致性核对**：提取高亮目标元素的 `innerText`，核对 `citation.snippet`（去除空白后前 20 字符）与目标元素文本包含关系成立。
4. **视口可见性几何核对**：调用 `element.getBoundingClientRect()`，断言高亮元素高度 `> 0` 且位于浏览器当前视口垂直范围内（`rect.bottom > 0 && rect.top < window.innerHeight`）。
5. **锚点失效 L3 降级核对**：在浏览器中动态删除某内容块的 `id` 属性（同时使 L1 `anchorId` 与 L2 `#id` 选择器失效），再次点击引用 `[1]`，断言 `CitationLocator` 自动降级为 `matchMethod === "text_quote"` 并依然成功定位高亮原文块。

---

## 四、运行与自动化验证步骤

### 4.1 本地启动可运行示例
```bash
npm start
# 默认监听 http://127.0.0.1:4173 （浏览器访问该地址即可体验完整示例）
```
可通过抽屉右上角「配置」切换至 `openai_compatible` 模式并填写兼容接口与 Key（服务内置 `/api/llm-proxy` 解决跨域；若远端接口故障或超时，将自动无缝降级为 `L1` 本地引擎）。

### 4.2 运行全量单元测试与双向追溯检查
```bash
npm run test:unit
```
包含：
- `tests/unit/retriever.test.mjs`（分词、同义词、BM25+RRF、四态证据评估）
- `tests/unit/session.test.mjs`（多轮指代改写、澄清延续、话题切换、滑窗裁剪）
- `tests/unit/security-and-prompt.test.mjs`（脱敏、防注入、XSS、Token 预算、引用校验重排）
- `tests/unit/state-machine-and-fallback.test.mjs`（状态机迁移、四级降级、10 错误码与标准文案）
- `tests/integration/qa-pipeline.test.mjs`（全链路端到端无头 SDK 集成测试）
- `tests/integration/traceability.test.mjs`（设计文档 49 项 Spec ID ↔ 代码 `@spec` ↔ 映射文件 100% 双向一致性校验）

### 4.3 运行真实无头浏览器 E2E 自动化验证
```bash
npm run test:e2e
```
使用 Playwright + Chromium 启动临时独立服务并完整演练 9 大浏览器交互场景（含在线验收台与 Word 文档下载校验），核对零控制台报错、跨 Tab/折叠区跳转、按钮动态状态联动、3 轮追问、歧义澄清芯片、证据不足、超范围拒答及 L3 TextQuote 降级定位。

### 4.4 公网部署与在线验收控制台
- **公网演示页**：https://git-azure.github.io/space_ai_ask_answer/demo/index.html
- **公网在线验收控制台**：https://git-azure.github.io/space_ai_ask_answer/demo/verify.html（页面加载即自动执行 16 项浏览器端验收用例并实时展示 PASS/FAIL 汇总）。
- **构建产物一 Word 文档**：`npm run build:docx` 生成 [docs/空间AI助手通用功能设计文档.docx](file:///home/antigravity/git-azure/space_ai_ask_answer/docs/空间AI助手通用功能设计文档.docx)。
