# 数字化咨询中心 · 活水工作台空间 AI 助手通用方案与可运行示例

本项目交付一套立足昆仑数智**「数字化咨询中心 · 智能原生项目空间（活水工作台 · Live-Linked Intelligent Workspace）」**真实业务域与多形态页面架构（主 React SPA 多视图 + `/spaces/*` 独立静态子空间），同时保持**平台无关、零外部依赖、可直接工程落地**的空间 AI 助手设计规范与可运行示例。

## 交付产物总览

1. **产物一：AI 助手通用功能设计文档**
   - **Word 文档**：[docs/空间AI助手通用功能设计文档.docx](file:///home/antigravity/git-azure/space_ai_ask_answer/docs/空间AI助手通用功能设计文档.docx)（纸感森林青主题封面、目录、3 张高清中文架构图/时序图/状态机图、完整规范表格与双向映射）
   - **Markdown 规范源文档**：[docs/space-ai-assistant-design-spec.md](file:///home/antigravity/git-azure/space_ai_ask_answer/docs/space-ai-assistant-design-spec.md)
   - 包含活水工作台接入定位、七大核心模块架构、五类业务交互流（含双绩效口径歧义、8 步工单协同与「AI 起草，人署名；系统建议，人拍板」治理约束）、平台无关可扩展 Schema（111 字段工单与双仓切片扩展模型）、SDK 接口与 14 个标准事件、状态机、Prompt/Token 预算与引用校验规范、10 个错误码与四级降级/兜底文案、三层安全隔离、全量可配置项、埋点与验收标准，以及第 10 章全量 49 项 `Spec ID` 双向追溯表。
2. **产物二：可运行的示例与在线验证体系**
   - **公网在线演示**：https://git-azure.github.io/space_ai_ask_answer/demo/index.html
   - **公网在线自动化验收控制台**：https://git-azure.github.io/space_ai_ask_answer/demo/verify.html
   - **核心引擎与 UI SDK**：`src/core/*`、`src/sdk/*`、`src/ui/*`（纯原生 ESM，同时支持浏览器与 Node.js 运行）。
   - **活水工作台交互示例页**：[demo/index.html](file:///home/antigravity/git-azure/space_ai_ask_answer/demo/index.html)（复刻活水工作台纸感森林青界面，包含经营总览双绩效口径、工单看板 8 步流转与条件禁用飞书督办、AI 转型专项 7 包 21 万 45 场景、10/38/105 三级服务目录、双仓 RAG 与三层安全边界）。
   - **在线验收测试台**：[demo/verify.html](file:///home/antigravity/git-azure/space_ai_ask_answer/demo/verify.html)（浏览器端实时运行 16 项自动化验收用例）。
   - **本地服务与代理**：[server.mjs](file:///home/antigravity/git-azure/space_ai_ask_answer/server.mjs)。
   - **场景设计依据与验证指南**：[docs/verification-and-scenario-guide.md](file:///home/antigravity/git-azure/space_ai_ask_answer/docs/verification-and-scenario-guide.md)。

---

## 关于目标工作空间（`https://82.156.78.36/`）的接入定位

针对昆仑数智活水工作台多形态前端（主 SPA 多路由工作台 + `/spaces/*` 独立静态子空间），通用「空间 AI 助手」SDK 支持通过 `mountSpaceAIAssistant()` 零侵入嵌入：
- 在只读工作空间与 `/spaces/*` 静态页面自动建立内容与操作控件索引，支持双绩效口径歧义澄清、操作前条件提示、引用回跳跨 Tab/折叠区展开定位；
- 严格遵守平台三层权限隔离边界，绝不索引 `/admin` 受口令保护的原始群聊全文与成员发言排行，高危操作仅做位置指引与前置解释，由业务人员最终拍板确认（详见设计文档第 0.3 节与第 8 章）。

---

## 快速启动、构建与验证

### 1. 启动本地示例页面
```bash
npm start
# 在浏览器打开 http://127.0.0.1:4173 （在线验收台：http://127.0.0.1:4173/demo/verify.html）
```

### 2. 重新生成 Word 设计文档（.docx）
```bash
npm run build:docx
```

### 3. 运行全部单元测试与规范双向追溯检查
```bash
npm run test:unit
```

### 4. 运行真实浏览器 E2E 测试（Playwright + Chromium）
```bash
npm run test:e2e
```
