# 空间 AI 助手（Space AI Assistant）通用方案与可运行示例

本项目交付一套**平台无关、零外部依赖、可直接工程落地**的工作空间 AI 助手设计规范与可运行本地示例。

## 交付产物总览

1. **产物一：AI 助手通用功能设计文档**
   - **Word 文档**：[docs/空间AI助手通用功能设计文档.docx](file:///home/antigravity/git-azure/space_ai_ask_answer/docs/空间AI助手通用功能设计文档.docx)（含封面、目录、高清中文架构图/时序图/状态机图、规范表格与双向映射）
   - **Markdown 规范源文档**：[docs/space-ai-assistant-design-spec.md](file:///home/antigravity/git-azure/space_ai_ask_answer/docs/space-ai-assistant-design-spec.md)
   - 包含完整架构设计、交互流程、平台无关可扩展 Schema、SDK 接口与 14 个标准事件、状态机、Prompt/Token 预算与引用校验规范、10 个错误码与四级降级/兜底文案、权限安全隔离、全量可配置项、埋点与验收标准，以及第 10 章全量 49 项 `Spec ID` 双向追溯表。
2. **产物二：可运行的示例与在线验证体系**
   - **公网在线演示**：https://git-azure.github.io/space_ai_ask_answer/demo/index.html
   - **公网在线自动化验收控制台**：https://git-azure.github.io/space_ai_ask_answer/demo/verify.html
   - **核心引擎与 UI SDK**：`src/core/*`、`src/sdk/*`、`src/ui/*`（纯原生 ESM，同时支持浏览器与 Node.js 运行）。
   - **静态工作空间演示页**：[demo/index.html](file:///home/antigravity/git-azure/space_ai_ask_answer/demo/index.html)（星河研发协作空间 · Q4 发布与运维工作台）。
   - **在线验收测试台**：[demo/verify.html](file:///home/antigravity/git-azure/space_ai_ask_answer/demo/verify.html)（浏览器端实时运行 16 项自动化验收用例）。
   - **本地服务与代理**：[server.mjs](file:///home/antigravity/git-azure/space_ai_ask_answer/server.mjs)。
   - **场景设计依据与验证指南**：[docs/verification-and-scenario-guide.md](file:///home/antigravity/git-azure/space_ai_ask_answer/docs/verification-and-scenario-guide.md)。

---

## 关于目标工作空间链接的说明

针对指定工作空间链接 `https://klsz.share.workbuddyenterprise.link/p/97Mu4StEY9obj4mbYfAmGU?source=2`：经实测检查，该地址会直接重定向至企业 SSO 设备登录确认页面（`https://klsz.copilot.qq.com/login/...`），未登录环境下无法提取其私有 DOM。因此本方案采用**平台无关的零侵入集成架构**——只需在任意静态托管页面引入 `src/sdk/index.mjs` 并调用 `mountSpaceAIAssistant(...)`，即可在用户鉴权后的浏览器会话内自动抽取内容与功能控件（详见设计文档第 0.3 节与第 8.5 节）。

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
