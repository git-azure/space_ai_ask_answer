#!/usr/bin/env python3
"""
Build Product 1 Word Specification (.docx) from docs/space-ai-assistant-design-spec.md
with rendered high-DPI Chinese vector diagrams, cover page, TOC, styled tables, code blocks,
headers/footers, and full OOXML + content integrity verification.
"""
import html
import os
import re
import zipfile
from io import BytesIO
from pathlib import Path
from xml.etree import ElementTree as ET

from PIL import Image
from playwright.sync_api import sync_playwright

ROOT_DIR = Path(__file__).resolve().parents[1]
SPEC_MD_PATH = ROOT_DIR / "docs" / "space-ai-assistant-design-spec.md"
OUT_DOCX_PATH = ROOT_DIR / "docs" / "空间AI助手通用功能设计文档.docx"
DIAGRAM_DIR = Path(
    os.environ.get(
        "SAI_DIAGRAM_SCRATCH",
        "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/523a12b0-ea91-40e2-bd23-0fe4f48b4515/scratch/docx_diagrams",
    )
)

EXPECTED_SPEC_IDS = [
    "ARCH-01", "ARCH-02", "ARCH-03", "ARCH-04", "ARCH-05", "ARCH-06", "ARCH-07",
    "FUNC-01", "FUNC-02", "FUNC-03", "FUNC-04", "FUNC-05",
    "SCHEMA-01", "SCHEMA-02", "SCHEMA-03", "SCHEMA-04", "SCHEMA-05", "SCHEMA-06",
    "API-01", "API-02", "API-03", "API-04", "API-05", "API-06",
    "STATE-01", "STATE-02", "STATE-03",
    "PROMPT-01", "PROMPT-02", "PROMPT-03", "PROMPT-04",
    "FALLBACK-01", "FALLBACK-02", "FALLBACK-03", "FALLBACK-04", "FALLBACK-05",
    "SEC-01", "SEC-02", "SEC-03", "SEC-04",
    "TELEMETRY-01", "TELEMETRY-02",
    "CONFIG-01",
    "ACCEPT-01", "ACCEPT-02", "ACCEPT-03", "ACCEPT-04", "ACCEPT-05", "ACCEPT-06",
]

# Word OOXML dimensions (A4, 1 inch = 1440 twips = 914400 EMU)
PAGE_W_TWIPS = 11906
PAGE_H_TWIPS = 16838
MARGIN_TWIPS = 1440
CONTENT_W_TWIPS = PAGE_W_TWIPS - 2 * MARGIN_TWIPS  # 9026 twips (~15.92 cm)
MAX_IMG_WIDTH_EMU = 5720000  # ~15.89 cm


def clean_xml_text(s: str) -> str:
    return re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]", "", str(s or ""))


def xml_escape(s: str) -> str:
    return (
        clean_xml_text(s)
        .replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
        .replace('"', "&quot;")
    )


def wt_xml(text: str) -> str:
    clean = clean_xml_text(text)
    escaped = xml_escape(clean)
    return f'<w:t xml:space="preserve">{escaped}</w:t>'


def build_diagram_html_pages() -> dict[str, tuple[str, str]]:
    """Return {key: (html_str, caption)} for the 3 core architectural diagrams."""
    base_style = """
    <style>
      * { box-sizing: border-box; }
      body {
        margin: 0;
        padding: 16px;
        background: #ffffff;
        font-family: "Noto Sans CJK SC", "Microsoft YaHei", "Inter", sans-serif;
        color: #0f172a;
      }
      .canvas {
        display: inline-block;
        background: #ffffff;
        border: 1px solid #e5e0d5;
        border-radius: 10px;
        padding: 16px;
      }
    </style>
    """

    arch_html = f"""<!DOCTYPE html><html><head><meta charset="utf-8">{base_style}</head><body>
    <div id="diagram-root" class="canvas">
      <svg width="920" height="540" viewBox="0 0 920 540" xmlns="http://www.w3.org/2000/svg" font-family="Noto Sans CJK SC, sans-serif">
        <defs>
          <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#334155"/>
          </marker>
          <marker id="arrowBlue" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#0f5249"/>
          </marker>
        </defs>

        <!-- Top Host Layer -->
        <rect x="24" y="18" width="415" height="64" rx="8" fill="#f6f4ee" stroke="#64748b" stroke-width="1.5"/>
        <text x="231" y="44" text-anchor="middle" font-size="14" font-weight="700" fill="#0f172a">活水工作台宿主页面 DOM</text>
        <text x="231" y="66" text-anchor="middle" font-size="12" fill="#475569">React SPA 多路由 / spaces 静态子空间 / 表格与表单</text>

        <rect x="480" y="18" width="416" height="64" rx="8" fill="#f6f4ee" stroke="#64748b" stroke-width="1.5"/>
        <text x="688" y="44" text-anchor="middle" font-size="14" font-weight="700" fill="#0f172a">渐进增强声明清单 (SCHEMA-06)</text>
        <text x="688" y="66" text-anchor="middle" font-size="12" fill="#475569">data-ai-* 微格式属性 &amp; application/space-ai-manifest+json</text>

        <!-- Core Engine Boundary -->
        <rect x="24" y="114" width="872" height="304" rx="10" fill="#f6f4ee" stroke="#0f5249" stroke-width="1.8" stroke-dasharray="6 4"/>
        <text x="42" y="138" font-size="13" font-weight="700" fill="#0b3f38">空间 AI 助手核心引擎（同构 ESM，浏览器 / Node.js 双运行）</text>

        <!-- Row 1 inside Core -->
        <rect x="44" y="156" width="250" height="70" rx="8" fill="#ecf6f4" stroke="#0f5249" stroke-width="1.5"/>
        <text x="169" y="183" text-anchor="middle" font-size="13" font-weight="700" fill="#0b3f38">ARCH-01 页面内容与功能获取</text>
        <text x="169" y="205" text-anchor="middle" font-size="11.5" fill="#334155">PageExtractor + 实时状态同步</text>

        <rect x="334" y="156" width="250" height="70" rx="8" fill="#fef2f2" stroke="#dc2626" stroke-width="1.5"/>
        <text x="459" y="183" text-anchor="middle" font-size="13" font-weight="700" fill="#991b1b">ARCH-07 安全与脱敏守卫</text>
        <text x="459" y="205" text-anchor="middle" font-size="11.5" fill="#334155">SecurityGuard（三层权限 / 群聊隔离）</text>

        <rect x="624" y="156" width="250" height="70" rx="8" fill="#ecf6f4" stroke="#0f5249" stroke-width="1.5"/>
        <text x="749" y="183" text-anchor="middle" font-size="13" font-weight="700" fill="#0b3f38">ARCH-02 内容索引与混合检索</text>
        <text x="749" y="205" text-anchor="middle" font-size="11.5" fill="#334155">Tokenizer + BM25/RRF + 充分性评估</text>

        <!-- Row 2 inside Core -->
        <rect x="44" y="252" width="250" height="70" rx="8" fill="#ffffff" stroke="#475569" stroke-width="1.5"/>
        <text x="169" y="279" text-anchor="middle" font-size="13" font-weight="700" fill="#0f172a">ARCH-03 多轮会话管理</text>
        <text x="169" y="301" text-anchor="middle" font-size="11.5" fill="#475569">SessionManager（指代消解 / 滑窗）</text>

        <rect x="334" y="252" width="250" height="70" rx="8" fill="#ecf6f4" stroke="#0f5249" stroke-width="2"/>
        <text x="459" y="279" text-anchor="middle" font-size="13" font-weight="700" fill="#0b3f38">ARCH-04 模型编排与校验</text>
        <text x="459" y="301" text-anchor="middle" font-size="11.5" fill="#334155">ModelOrchestrator + 引用校验器</text>

        <rect x="624" y="252" width="250" height="70" rx="8" fill="#fffbeb" stroke="#b48332" stroke-width="1.5"/>
        <text x="749" y="279" text-anchor="middle" font-size="13" font-weight="700" fill="#92400e">PROMPT-01~02 提示词拼装</text>
        <text x="749" y="301" text-anchor="middle" font-size="11.5" fill="#475569">PromptBuilder（Token 预算裁剪）</text>

        <!-- Row 3 inside Core (shifted slightly left/right to leave clean center vertical channels) -->
        <rect x="44" y="344" width="250" height="60" rx="8" fill="#fffbeb" stroke="#b48332" stroke-width="1.5"/>
        <text x="169" y="369" text-anchor="middle" font-size="13" font-weight="700" fill="#92400e">ARCH-06 兜底与四级降级</text>
        <text x="169" y="389" text-anchor="middle" font-size="11.5" fill="#475569">FallbackManager（L0~L3 / 10 错误码）</text>

        <rect x="624" y="344" width="250" height="60" rx="8" fill="#f0fdf4" stroke="#16a34a" stroke-width="1.5"/>
        <text x="749" y="369" text-anchor="middle" font-size="13" font-weight="700" fill="#166534">ARCH-05 引用与动作定位</text>
        <text x="749" y="389" text-anchor="middle" font-size="11.5" fill="#475569">CitationLocator（跨Tab / 折叠 / L1~L3）</text>

        <!-- Bottom Layer: UI & Remote LLM -->
        <rect x="44" y="454" width="400" height="64" rx="8" fill="#0b3f38" stroke="#0f5249"/>
        <text x="244" y="481" text-anchor="middle" font-size="14" font-weight="700" fill="#ffffff">纸感森林青侧边栏 UI (AssistantWidget)</text>
        <text x="244" y="503" text-anchor="middle" font-size="12" fill="#d1fae5">.sai-* 样式隔离 / 安全 Markdown / [n] 跳转 / 调试检视</text>

        <rect x="490" y="454" width="384" height="64" rx="8" fill="#f6f4ee" stroke="#64748b" stroke-width="1.5"/>
        <text x="682" y="481" text-anchor="middle" font-size="14" font-weight="700" fill="#0f172a">推理适配层 (PROMPT-04)</text>
        <text x="682" y="503" text-anchor="middle" font-size="12" fill="#475569">local_grounded 本地引擎 / 火山方舟兼容接口（回退 L1）</text>

        <!-- Clean non-overlapping connectors -->
        <line x1="169" y1="82" x2="169" y2="154" stroke="#334155" stroke-width="1.5" marker-end="url(#arrow)"/>
        <path d="M 688 82 L 688 98 L 210 98 L 210 154" fill="none" stroke="#334155" stroke-width="1.5" marker-end="url(#arrow)"/>
        <line x1="294" y1="191" x2="332" y2="191" stroke="#334155" stroke-width="1.5" marker-end="url(#arrow)"/>
        <line x1="584" y1="191" x2="622" y2="191" stroke="#334155" stroke-width="1.5" marker-end="url(#arrow)"/>
        <line x1="749" y1="226" x2="749" y2="250" stroke="#334155" stroke-width="1.5" marker-end="url(#arrow)"/>
        <line x1="294" y1="287" x2="332" y2="287" stroke="#0f5249" stroke-width="1.5" marker-end="url(#arrowBlue)"/>
        <line x1="624" y1="287" x2="586" y2="287" stroke="#0f5249" stroke-width="1.5" marker-end="url(#arrowBlue)"/>
        <!-- ARCH-04 to ARCH-06 -->
        <path d="M 380 322 L 380 374 L 296 374" fill="none" stroke="#b48332" stroke-width="1.5" marker-end="url(#arrow)"/>
        <!-- UI straight up center channel to ARCH-04 -->
        <line x1="416" y1="454" x2="416" y2="324" stroke="#0f5249" stroke-width="1.7" marker-end="url(#arrowBlue)"/>
        <!-- UI to ARCH-05 through center gap -->
        <path d="M 436 454 L 436 432 L 700 432 L 700 406" fill="none" stroke="#16a34a" stroke-width="1.6" marker-end="url(#arrow)"/>
        <!-- ARCH-04 down center channel to Inference Adapter -->
        <path d="M 526 322 L 526 452" fill="none" stroke="#334155" stroke-width="1.6" marker-end="url(#arrow)"/>
        <!-- Locate back to Host along outer right lane -->
        <path d="M 874 374 L 906 374 L 906 50 L 441 50" fill="none" stroke="#16a34a" stroke-width="1.6" stroke-dasharray="5 3" marker-end="url(#arrow)"/>
        <rect x="850" y="92" width="66" height="22" rx="4" fill="#ffffff" stroke="#bbf7d0"/>
        <text x="883" y="107" text-anchor="middle" font-size="11" font-weight="700" fill="#166534">展开定位</text>
      </svg>
    </div></body></html>"""

    seq_html = f"""<!DOCTYPE html><html><head><meta charset="utf-8">{base_style}</head><body>
    <div id="diagram-root" class="canvas">
      <svg width="920" height="495" viewBox="0 0 920 495" xmlns="http://www.w3.org/2000/svg" font-family="Noto Sans CJK SC, sans-serif">
        <defs>
          <marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#1e293b"/>
          </marker>
          <marker id="arrDashed" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#0f5249"/>
          </marker>
        </defs>

        <!-- Participants -->
        <g font-size="12" font-weight="700" text-anchor="middle">
          <rect x="20" y="16" width="96" height="36" rx="6" fill="#0f172a"/><text x="68" y="39" fill="#fff">用户</text>
          <rect x="140" y="16" width="120" height="36" rx="6" fill="#ecf6f4" stroke="#0f5249"/><text x="200" y="39" fill="#0b3f38">AssistantWidget</text>
          <rect x="286" y="16" width="132" height="36" rx="6" fill="#ecf6f4" stroke="#0f5249"/><text x="352" y="39" fill="#0b3f38">ModelOrchestrator</text>
          <rect x="444" y="16" width="112" height="36" rx="6" fill="#f6f4ee" stroke="#64748b"/><text x="500" y="39" fill="#0f172a">PageExtractor</text>
          <rect x="580" y="16" width="106" height="36" rx="6" fill="#f6f4ee" stroke="#64748b"/><text x="633" y="39" fill="#0f172a">SessionManager</text>
          <rect x="708" y="16" width="100" height="36" rx="6" fill="#f6f4ee" stroke="#64748b"/><text x="758" y="39" fill="#0f172a">Retriever</text>
          <rect x="826" y="16" width="80" height="36" rx="6" fill="#f0fdf4" stroke="#16a34a"/><text x="866" y="39" fill="#166534">Locator</text>
        </g>

        <!-- Lifelines -->
        <g stroke="#cbd5e1" stroke-width="1.5" stroke-dasharray="4 4">
          <line x1="68" y1="52" x2="68" y2="475"/>
          <line x1="200" y1="52" x2="200" y2="475"/>
          <line x1="352" y1="52" x2="352" y2="475"/>
          <line x1="500" y1="52" x2="500" y2="475"/>
          <line x1="633" y1="52" x2="633" y2="475"/>
          <line x1="758" y1="52" x2="758" y2="475"/>
          <line x1="866" y1="52" x2="866" y2="475"/>
        </g>

        <!-- Messages -->
        <g font-size="11.5" fill="#0f172a">
          <line x1="68" y1="84" x2="196" y2="84" stroke="#1e293b" stroke-width="1.5" marker-end="url(#arr)"/>
          <text x="132" y="77" text-anchor="middle">1. 输入问题并提交</text>

          <line x1="200" y1="116" x2="348" y2="116" stroke="#1e293b" stroke-width="1.5" marker-end="url(#arr)"/>
          <text x="274" y="109" text-anchor="middle">2. assistant.ask(query)</text>

          <line x1="352" y1="148" x2="496" y2="148" stroke="#1e293b" stroke-width="1.5" marker-end="url(#arr)"/>
          <text x="426" y="141" text-anchor="middle">3. 同步控件实时状态</text>

          <line x1="352" y1="184" x2="629" y2="184" stroke="#1e293b" stroke-width="1.5" marker-end="url(#arr)"/>
          <text x="490" y="177" text-anchor="middle">4. rewriteQuery() &amp; classifyIntent()</text>

          <line x1="352" y1="220" x2="754" y2="220" stroke="#1e293b" stroke-width="1.5" marker-end="url(#arr)"/>
          <text x="553" y="213" text-anchor="middle">5. retrieve(rewrittenQuery) → chunks + actions + evidenceStatus</text>

          <!-- Alt box -->
          <rect x="274" y="238" width="510" height="106" rx="6" fill="#ecf6f4" fill-opacity="0.55" stroke="#5ea89e" stroke-width="1.2"/>
          <text x="286" y="255" font-weight="700" fill="#0b3f38">6. 证据评估分支与模型推理（含 L1 自动降级保护）</text>
          <text x="292" y="277" fill="#334155">• OUT_OF_SCOPE / AMBIGUOUS → 生成标准拒答推荐或可点击澄清芯片</text>
          <text x="292" y="299" fill="#334155">• SUFFICIENT / INSUFFICIENT → 拼装预算上下文并调用主推理适配器</text>
          <text x="292" y="321" fill="#b45309">• 远端超时/异常 → 触发 L1 降级至 LocalGroundedAdapter + 引用后验校验</text>

          <line x1="352" y1="366" x2="629" y2="366" stroke="#1e293b" stroke-width="1.5" marker-end="url(#arr)"/>
          <text x="490" y="359" text-anchor="middle">7. appendTurn(turnRecord) 写入滑窗记忆</text>

          <line x1="352" y1="398" x2="204" y2="398" stroke="#0f5249" stroke-width="1.5" stroke-dasharray="5 3" marker-end="url(#arrDashed)"/>
          <text x="278" y="391" text-anchor="middle" fill="#0f5249">8. 返回 AssistantTurn（Markdown + [n] + 操作卡）</text>

          <line x1="68" y1="432" x2="196" y2="432" stroke="#1e293b" stroke-width="1.5" marker-end="url(#arr)"/>
          <text x="132" y="425" text-anchor="middle">9. 点击引用角标 [n]</text>

          <line x1="200" y1="460" x2="862" y2="460" stroke="#16a34a" stroke-width="1.8" marker-end="url(#arr)"/>
          <text x="531" y="452" text-anchor="middle" fill="#166534" font-weight="700">10. locateCitation() → 切 Tab / 展开 &lt;details&gt; / 三层锚点高亮原文</text>
        </g>
      </svg>
    </div></body></html>"""

    state_html = f"""<!DOCTYPE html><html><head><meta charset="utf-8">{base_style}</head><body>
    <div id="diagram-root" class="canvas">
      <svg width="920" height="400" viewBox="0 0 920 400" xmlns="http://www.w3.org/2000/svg" font-family="Noto Sans CJK SC, sans-serif">
        <defs>
          <marker id="stArr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#334155"/>
          </marker>
        </defs>

        <!-- States -->
        <g font-size="12" font-weight="700" text-anchor="middle">
          <circle cx="48" cy="70" r="11" fill="#0f172a"/>
          <rect x="92" y="46" width="100" height="48" rx="8" fill="#f6f4ee" stroke="#475569" stroke-width="1.6"/><text x="142" y="75" fill="#0f172a">IDLE</text>
          <rect x="242" y="46" width="120" height="48" rx="8" fill="#ecf6f4" stroke="#0f5249" stroke-width="1.5"/><text x="302" y="75" fill="#0b3f38">REWRITING</text>
          <rect x="412" y="46" width="120" height="48" rx="8" fill="#ecf6f4" stroke="#0f5249" stroke-width="1.5"/><text x="472" y="75" fill="#0b3f38">RETRIEVING</text>
          <rect x="582" y="46" width="180" height="48" rx="8" fill="#ecf6f4" stroke="#0f5249" stroke-width="2"/><text x="672" y="75" fill="#0b3f38">EVALUATING_EVIDENCE</text>

          <!-- Branch states -->
          <rect x="176" y="176" width="156" height="48" rx="8" fill="#f1f5f9" stroke="#64748b" stroke-width="1.5"/><text x="254" y="205" fill="#334155">OUT_OF_SCOPE (L2)</text>
          <rect x="388" y="176" width="144" height="48" rx="8" fill="#fffbeb" stroke="#b48332" stroke-width="1.5"/><text x="460" y="205" fill="#92400e">CLARIFYING</text>
          <rect x="606" y="176" width="144" height="48" rx="8" fill="#ecf6f4" stroke="#0f5249" stroke-width="1.5"/><text x="678" y="205" fill="#0b3f38">GENERATING</text>

          <rect x="752" y="254" width="148" height="46" rx="8" fill="#fef3c7" stroke="#b48332" stroke-width="1.5"/><text x="826" y="282" fill="#92400e">FALLBACK_LOCAL (L1)</text>
          <rect x="556" y="294" width="170" height="48" rx="8" fill="#f0fdf4" stroke="#16a34a" stroke-width="1.5"/><text x="641" y="323" fill="#166534">VERIFYING_CITATIONS</text>
          <rect x="260" y="294" width="140" height="48" rx="8" fill="#0f172a"/><text x="330" y="323" fill="#ffffff">COMPLETED</text>
        </g>

        <!-- Transitions -->
        <g font-size="11" fill="#334155">
          <line x1="59" y1="70" x2="90" y2="70" stroke="#334155" stroke-width="1.5" marker-end="url(#stArr)"/>
          <line x1="192" y1="70" x2="240" y2="70" stroke="#334155" stroke-width="1.5" marker-end="url(#stArr)"/>
          <text x="216" y="61" text-anchor="middle">ask()</text>

          <line x1="362" y1="70" x2="410" y2="70" stroke="#334155" stroke-width="1.5" marker-end="url(#stArr)"/>
          <text x="386" y="61" text-anchor="middle">改写</text>

          <line x1="532" y1="70" x2="580" y2="70" stroke="#334155" stroke-width="1.5" marker-end="url(#stArr)"/>
          <text x="556" y="61" text-anchor="middle">检索</text>

          <path d="M 610 94 L 254 174" fill="none" stroke="#334155" stroke-width="1.4" marker-end="url(#stArr)"/>
          <rect x="330" y="114" width="168" height="18" rx="4" fill="#ffffff"/>
          <text x="414" y="127" text-anchor="middle">NO_RESULT / OUT_OF_SCOPE</text>

          <path d="M 648 94 L 460 174" fill="none" stroke="#334155" stroke-width="1.4" marker-end="url(#stArr)"/>
          <rect x="524" y="128" width="76" height="18" rx="4" fill="#ffffff"/>
          <text x="562" y="141" text-anchor="middle">AMBIGUOUS</text>

          <line x1="678" y1="94" x2="678" y2="174" stroke="#334155" stroke-width="1.5" marker-end="url(#stArr)"/>
          <rect x="688" y="128" width="150" height="18" rx="4" fill="#ffffff"/>
          <text x="763" y="141" text-anchor="middle">SUFFICIENT / INSUFFICIENT</text>

          <line x1="641" y1="224" x2="641" y2="292" stroke="#334155" stroke-width="1.5" marker-end="url(#stArr)"/>
          <text x="630" y="264" text-anchor="end">model_ok</text>

          <path d="M 750 202 L 826 202 L 826 252" fill="none" stroke="#b48332" stroke-width="1.5" marker-end="url(#stArr)"/>
          <text x="836" y="228" text-anchor="start" fill="#b45309">超时/异常</text>

          <path d="M 752 284 L 728 308" fill="none" stroke="#334155" stroke-width="1.5" marker-end="url(#stArr)"/>
          <line x1="556" y1="318" x2="402" y2="318" stroke="#334155" stroke-width="1.5" marker-end="url(#stArr)"/>
          <text x="480" y="310" text-anchor="middle">citations_verified</text>

          <line x1="254" y1="224" x2="300" y2="292" stroke="#334155" stroke-width="1.4" marker-end="url(#stArr)"/>
          <line x1="460" y1="224" x2="365" y2="292" stroke="#334155" stroke-width="1.4" marker-end="url(#stArr)"/>

          <path d="M 260 318 L 142 318 L 142 96" fill="none" stroke="#0f5249" stroke-width="1.6" stroke-dasharray="5 3" marker-end="url(#stArr)"/>
          <text x="142" y="356" text-anchor="middle" fill="#0b3f38">ready_next（落库并等待下一轮提问）</text>
        </g>
      </svg>
    </div></body></html>"""

    return {
        "arch": (arch_html, "图 1-1  空间 AI 助手总体架构与核心模块交互契约"),
        "sequence": (seq_html, "图 1-2  端到端单轮问答与引用回跳时序图"),
        "state": (state_html, "图 5-1  会话与单轮问答状态机（TurnStateMachine）"),
    }


def render_diagrams(out_dir: Path) -> dict[str, dict]:
    out_dir.mkdir(parents=True, exist_ok=True)
    pages = build_diagram_html_pages()
    rendered = {}

    launch_args = ["--no-sandbox", "--disable-dev-shm-usage"]
    with sync_playwright() as p:
        try:
            browser = p.chromium.launch(headless=True, args=launch_args)
        except Exception:
            browser = p.chromium.launch(executable_path="/usr/bin/google-chrome", headless=True, args=launch_args)

        context = browser.new_context(viewport={"width": 1100, "height": 760}, device_scale_factor=2)
        page = context.new_page()
        for idx, (key, (html_str, caption)) in enumerate(pages.items(), start=1):
            png_path = out_dir / f"diagram_{key}.png"
            page.set_content(html_str, wait_until="load")
            page.wait_for_selector("#diagram-root")
            page.locator("#diagram-root").screenshot(path=str(png_path))
            with Image.open(png_path) as im:
                px_w, px_h = im.size
            # Compute EMU preserving aspect ratio within MAX_IMG_WIDTH_EMU
            emu_w = MAX_IMG_WIDTH_EMU
            emu_h = int(round(emu_w * (px_h / max(1, px_w))))
            rendered[key] = {
                "filename": f"image{idx}.png",
                "path": png_path,
                "caption": caption,
                "emu_w": emu_w,
                "emu_h": emu_h,
                "px_w": px_w,
                "px_h": px_h,
            }
        browser.close()

    return rendered


class DocxBuilder:
    def __init__(self, diagrams: dict[str, dict], doc_meta: dict | None = None):
        self.diagrams = diagrams
        meta = doc_meta or {}
        self.doc_meta = {
            "eyebrow": meta.get("eyebrow", "KUNLUN DIGITAL · LIVE-LINKED INTELLIGENT WORKSPACE · V2.0.0"),
            "cover_title": meta.get("cover_title", "数字化咨询中心 · 活水工作台\n空间 AI 助手通用功能设计文档"),
            "cover_subtitle": meta.get(
                "cover_subtitle",
                "昆仑数智数字化咨询中心「活水工作台 · Live-Linked Intelligent Workspace」多形态工作空间（主 SPA + /spaces/* 静态子空间）通用方案：内容检索、操作指引、引用回跳与「AI 起草，人署名；系统建议，人拍板」安全架构规范",
            ),
            "cover_rows": meta.get(
                "cover_rows",
                [
                    ["文档版本", "v2.0.0（2026-12-09 活水工作台重构版）"],
                    ["业务域映射", "昆仑数智数字化咨询中心 · 智能原生项目空间（25 项目 / 179 任务包 / 2,371 工单 / 105 服务目录 / 双仓 RAG）"],
                    ["规范条目覆盖", "全量 49 项 Spec ID（ARCH / FUNC / SCHEMA / API / STATE / PROMPT / FALLBACK / SEC / TELEMETRY / CONFIG / ACCEPT）"],
                    ["适用平台与接入方式", "活水工作台主 SPA 多路由与 /spaces/* 独立静态子空间（ESM 零侵入嵌入 + data-ai-* / JSON Manifest 渐进增强）"],
                    ["配套交付产物", "活水工作台可运行示例、16 项浏览器在线验收台与零依赖 Node.js ESM 测试套件"],
                    ["双向追溯验证", "文档 Spec ID ↔ 源码 @spec 标注 ↔ 单元测试/E2E 用例 100% 自动化闭环"],
                ],
            ),
            "cover_quote": meta.get(
                "cover_quote",
                "核心定位：本设计文档基于昆仑数智「活水工作台」真实业务域与人机协同治理原则（AI 起草，人署名；系统建议，人拍板）构建，"
                "既可直接作为研发架构评审方案，也可作为大模型（LLM）代码生成的完整输入规范。文档第 10 章提供全量 49 项 Spec ID 双向追溯映射。",
            ),
            "core_title": meta.get("core_title", "数字化咨询中心 · 活水工作台空间 AI 助手通用功能设计文档"),
            "core_subject": meta.get("core_subject", "活水工作台（Live-Linked Intelligent Workspace）空间 AI 助手架构规范与 LLM 代码生成输入标准"),
            "core_creator": meta.get("core_creator", "昆仑数智数字化咨询中心 · Space AI Architecture Team"),
            "header_text": meta.get("header_text", "数字化咨询中心 · 活水工作台空间 AI 助手通用功能设计文档 · v2.0.0"),
            "diagram_map": meta.get(
                "diagram_map",
                {
                    "flowchart": "arch",
                    "sequenceDiagram": "sequence",
                    "stateDiagram": "state",
                },
            ),
        }
        self.body_elements: list[str] = []
        self.ordered_list_counter = 2  # numId 1 = bullet, 2+ = decimal lists
        self.doc_pr_id = 1
        self.next_rid_num = 4  # rId1=styles, rId2=numbering, rId3=header, rId4=footer
        self.media_rels: list[tuple[str, str, Path]] = []  # (rId, targetFilename, localPath)
        self.diagram_rids: dict[str, str] = {}
        self.used_num_ids: list[int] = [1, 2]

        for key, info in self.diagrams.items():
            self.next_rid_num += 1
            rid = f"rId{self.next_rid_num}"
            self.diagram_rids[key] = rid
            self.media_rels.append((rid, info["filename"], info["path"]))

    def _next_id(self) -> int:
        val = self.doc_pr_id
        self.doc_pr_id += 1
        return val

    def _render_inline_runs(self, text: str, base_color: str = "1E293B", base_bold: bool = False, base_sz: int = 21) -> str:
        """Parse inline markdown (**bold**, `code`, [label](url)) safely into <w:r> elements."""
        # Normalize markdown links [text](url) -> text
        text = re.sub(r"\[([^\]]+)\]\((https?://[^)]+)\)", r"\1 (\2)", text)
        tokens = re.split(r"(\*\*[^*]+\*\*|`[^`]+`)", text)
        runs = []
        for tok in tokens:
            if not tok:
                continue
            if tok.startswith("**") and tok.endswith("**") and len(tok) > 4:
                inner = tok[2:-2]
                runs.append(
                    f'<w:r><w:rPr><w:rFonts w:ascii="Segoe UI" w:hAnsi="Segoe UI" w:eastAsia="微软雅黑"/>'
                    f'<w:b/><w:color w:val="{base_color}"/><w:sz w:val="{base_sz}"/><w:szCs w:val="{base_sz}"/></w:rPr>'
                    f'{wt_xml(inner)}</w:r>'
                )
            elif tok.startswith("`") and tok.endswith("`") and len(tok) > 2:
                inner = tok[1:-1]
                runs.append(
                    f'<w:r><w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:eastAsia="微软雅黑"/>'
                    f'<w:color w:val="0F172A"/><w:shd w:val="clear" w:color="auto" w:fill="F1F5F9"/>'
                    f'<w:sz w:val="{max(17, base_sz - 2)}"/><w:szCs w:val="{max(17, base_sz - 2)}"/></w:rPr>'
                    f'{wt_xml(inner)}</w:r>'
                )
            else:
                b_xml = "<w:b/>" if base_bold else ""
                runs.append(
                    f'<w:r><w:rPr><w:rFonts w:ascii="Segoe UI" w:hAnsi="Segoe UI" w:eastAsia="微软雅黑"/>'
                    f'{b_xml}<w:color w:val="{base_color}"/><w:sz w:val="{base_sz}"/><w:szCs w:val="{base_sz}"/></w:rPr>'
                    f'{wt_xml(tok)}</w:r>'
                )
        return "".join(runs) if runs else f"<w:r>{wt_xml('')}</w:r>"

    def add_heading(self, text: str, level: int, page_break_before: bool = False):
        style_id = f"Heading{min(3, max(1, level))}"
        pb = "<w:pageBreakBefore/>" if page_break_before else ""
        color = "0B3F38" if level == 1 else ("0F172A" if level == 2 else "0F5249")
        sz = 32 if level == 1 else (26 if level == 2 else 22)
        p_xml = (
            f"<w:p><w:pPr><w:pStyle w:val=\"{style_id}\"/>{pb}<w:keepNext/></w:pPr>"
            f"{self._render_inline_runs(text, base_color=color, base_bold=True, base_sz=sz)}</w:p>"
        )
        self.body_elements.append(p_xml)

    def add_paragraph(self, text: str, space_after: int = 120):
        runs = self._render_inline_runs(text, base_color="1E293B", base_bold=False, base_sz=21)
        self.body_elements.append(
            f'<w:p><w:pPr><w:spacing w:before="40" w:after="{space_after}" w:line="312" w:lineRule="auto"/></w:pPr>{runs}</w:p>'
        )

    def add_list_item(self, text: str, ordered: bool, num_id: int, ilvl: int = 0):
        runs = self._render_inline_runs(text, base_color="1E293B", base_bold=False, base_sz=21)
        self.body_elements.append(
            f'<w:p><w:pPr><w:numPr><w:ilvl w:val="{ilvl}"/><w:numId w:val="{num_id}"/></w:numPr>'
            f'<w:spacing w:before="30" w:after="70" w:line="300" w:lineRule="auto"/></w:pPr>{runs}</w:p>'
        )

    def add_blockquote(self, lines: list[str]):
        inner_ps = []
        for ln in lines:
            clean_ln = ln.lstrip("> ").strip()
            if not clean_ln:
                continue
            runs = self._render_inline_runs(clean_ln, base_color="0B3F38", base_bold=False, base_sz=20)
            inner_ps.append(
                f'<w:p><w:pPr><w:spacing w:before="40" w:after="40" w:line="290" w:lineRule="auto"/></w:pPr>{runs}</w:p>'
            )
        if not inner_ps:
            inner_ps.append("<w:p/>")
        self.body_elements.append(
            f'<w:tbl>'
            f'<w:tblPr><w:tblW w:w="{CONTENT_W_TWIPS}" w:type="dxa"/>'
            f'<w:tblBorders>'
            f'<w:top w:val="single" w:sz="4" w:space="0" w:color="99D5CC"/>'
            f'<w:left w:val="single" w:sz="24" w:space="0" w:color="0F5249"/>'
            f'<w:bottom w:val="single" w:sz="4" w:space="0" w:color="99D5CC"/>'
            f'<w:right w:val="single" w:sz="4" w:space="0" w:color="99D5CC"/>'
            f'</w:tblBorders></w:tblPr>'
            f'<w:tblGrid><w:gridCol w:w="{CONTENT_W_TWIPS}"/></w:tblGrid>'
            f'<w:tr><w:trPr><w:cantSplit/></w:trPr><w:tc>'
            f'<w:tcPr><w:tcW w:w="{CONTENT_W_TWIPS}" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="ECF6F4"/>'
            f'<w:tcMar><w:top w:w="110" w:type="dxa"/><w:left w:w="180" w:type="dxa"/><w:bottom w:w="110" w:type="dxa"/><w:right w:w="150" w:type="dxa"/></w:tcMar>'
            f'</w:tcPr>{"".join(inner_ps)}</w:tc></w:tr></w:tbl>'
            f'<w:p><w:pPr><w:spacing w:before="0" w:after="80"/></w:pPr></w:p>'
        )

    def add_code_block(self, lines: list[str], lang: str = ""):
        code_ps = []
        if lang:
            code_ps.append(
                f'<w:p><w:pPr><w:spacing w:before="20" w:after="50"/></w:pPr>'
                f'<w:r><w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:eastAsia="微软雅黑"/>'
                f'<w:b/><w:color w:val="0F5249"/><w:sz w:val="16"/><w:szCs w:val="16"/></w:rPr>'
                f'{wt_xml(lang.upper())}</w:r></w:p>'
            )
        for ln in lines:
            code_ps.append(
                f'<w:p><w:pPr><w:spacing w:before="10" w:after="10" w:line="240" w:lineRule="auto"/></w:pPr>'
                f'<w:r><w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:eastAsia="微软雅黑"/>'
                f'<w:color w:val="0F172A"/><w:sz w:val="17"/><w:szCs w:val="17"/></w:rPr>'
                f'{wt_xml(ln if ln else " ")}</w:r></w:p>'
            )
        if not code_ps:
            code_ps.append("<w:p/>")
        self.body_elements.append(
            f'<w:tbl>'
            f'<w:tblPr><w:tblW w:w="{CONTENT_W_TWIPS}" w:type="dxa"/>'
            f'<w:tblBorders>'
            f'<w:top w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>'
            f'<w:left w:val="single" w:sz="18" w:space="0" w:color="0F5249"/>'
            f'<w:bottom w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>'
            f'<w:right w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>'
            f'</w:tblBorders></w:tblPr>'
            f'<w:tblGrid><w:gridCol w:w="{CONTENT_W_TWIPS}"/></w:tblGrid>'
            f'<w:tr><w:trPr><w:cantSplit/></w:trPr><w:tc>'
            f'<w:tcPr><w:tcW w:w="{CONTENT_W_TWIPS}" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="F8FAFC"/>'
            f'<w:tcMar><w:top w:w="100" w:type="dxa"/><w:left w:w="160" w:type="dxa"/><w:bottom w:w="100" w:type="dxa"/><w:right w:w="140" w:type="dxa"/></w:tcMar>'
            f'</w:tcPr>{"".join(code_ps)}</w:tc></w:tr></w:tbl>'
            f'<w:p><w:pPr><w:spacing w:before="0" w:after="90"/></w:pPr></w:p>'
        )

    def add_table(self, headers: list[str], rows: list[list[str]]):
        num_cols = max(1, len(headers))

        def visual_len(s: str) -> int:
            return sum(2 if ord(ch) > 127 else 1 for ch in s)

        col_weights = []
        for c_idx in range(num_cols):
            w = max(8, visual_len(headers[c_idx]) if c_idx < len(headers) else 8)
            for row in rows[:25]:
                if c_idx < len(row):
                    w = max(w, min(48, visual_len(row[c_idx])))
            col_weights.append(w)

        total_w = sum(col_weights)
        col_widths = [max(900, int(CONTENT_W_TWIPS * (w / total_w))) for w in col_weights]
        diff = CONTENT_W_TWIPS - sum(col_widths)
        col_widths[-1] += diff

        grid_xml = "".join(f'<w:gridCol w:w="{w}"/>' for w in col_widths)
        all_rows_xml = []

        # Header row
        hdr_cells = []
        for idx, h_text in enumerate(headers):
            runs = self._render_inline_runs(h_text, base_color="0B3F38", base_bold=True, base_sz=19)
            hdr_cells.append(
                f'<w:tc><w:tcPr><w:tcW w:w="{col_widths[idx]}" w:type="dxa"/>'
                f'<w:shd w:val="clear" w:color="auto" w:fill="ECF6F4"/>'
                f'<w:tcMar><w:top w:w="95" w:type="dxa"/><w:left w:w="110" w:type="dxa"/><w:bottom w:w="95" w:type="dxa"/><w:right w:w="110" w:type="dxa"/></w:tcMar>'
                f'</w:tcPr><w:p><w:pPr><w:spacing w:before="20" w:after="20" w:line="260" w:lineRule="auto"/></w:pPr>{runs}</w:p></w:tc>'
            )
        all_rows_xml.append(f'<w:tr><w:trPr><w:tblHeader/><w:cantSplit/></w:trPr>{"".join(hdr_cells)}</w:tr>')

        # Data rows
        for r_idx, row in enumerate(rows):
            fill = "FFFFFF" if r_idx % 2 == 0 else "F8FAFC"
            cells_xml = []
            for c_idx in range(num_cols):
                val = row[c_idx] if c_idx < len(row) else ""
                runs = self._render_inline_runs(val, base_color="1E293B", base_bold=False, base_sz=18)
                cells_xml.append(
                    f'<w:tc><w:tcPr><w:tcW w:w="{col_widths[c_idx]}" w:type="dxa"/>'
                    f'<w:shd w:val="clear" w:color="auto" w:fill="{fill}"/>'
                    f'<w:tcMar><w:top w:w="80" w:type="dxa"/><w:left w:w="110" w:type="dxa"/><w:bottom w:w="80" w:type="dxa"/><w:right w:w="110" w:type="dxa"/></w:tcMar>'
                    f'</w:tcPr><w:p><w:pPr><w:spacing w:before="20" w:after="20" w:line="260" w:lineRule="auto"/></w:pPr>{runs}</w:p></w:tc>'
                )
            all_rows_xml.append(f'<w:tr><w:trPr><w:cantSplit/></w:trPr>{"".join(cells_xml)}</w:tr>')

        self.body_elements.append(
            f'<w:tbl><w:tblPr><w:tblW w:w="{CONTENT_W_TWIPS}" w:type="dxa"/>'
            f'<w:tblBorders>'
            f'<w:top w:val="single" w:sz="8" w:space="0" w:color="5EA89E"/>'
            f'<w:left w:val="none"/><w:right w:val="none"/>'
            f'<w:bottom w:val="single" w:sz="8" w:space="0" w:color="5EA89E"/>'
            f'<w:insideH w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/>'
            f'<w:insideV w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/>'
            f'</w:tblBorders></w:tblPr><w:tblGrid>{grid_xml}</w:tblGrid>{"".join(all_rows_xml)}</w:tbl>'
            f'<w:p><w:pPr><w:spacing w:before="0" w:after="90"/></w:pPr></w:p>'
        )

    def add_diagram(self, key: str):
        info = self.diagrams[key]
        rid = self.diagram_rids[key]
        cx = info["emu_w"]
        cy = info["emu_h"]
        doc_id = self._next_id()
        pic_id = self._next_id()
        img_name = xml_escape(info["filename"])

        drawing_p = (
            f'<w:p><w:pPr><w:jc w:val="center"/><w:keepNext/><w:spacing w:before="120" w:after="60"/></w:pPr>'
            f'<w:r><w:drawing>'
            f'<wp:inline distT="0" distB="0" distL="0" distR="0">'
            f'<wp:extent cx="{cx}" cy="{cy}"/>'
            f'<wp:effectExtent l="0" t="0" r="0" b="0"/>'
            f'<wp:docPr id="{doc_id}" name="Picture {doc_id}"/>'
            f'<wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr>'
            f'<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">'
            f'<a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">'
            f'<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">'
            f'<pic:nvPicPr><pic:cNvPr id="{pic_id}" name="{img_name}"/><pic:cNvPicPr/></pic:nvPicPr>'
            f'<pic:blipFill><a:blip r:embed="{rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>'
            f'<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="{cx}" cy="{cy}"/></a:xfrm>'
            f'<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>'
            f'</pic:pic></a:graphicData></a:graphic>'
            f'</wp:inline></w:drawing></w:r></w:p>'
        )
        caption_p = (
            f'<w:p><w:pPr><w:pStyle w:val="Caption"/><w:jc w:val="center"/><w:spacing w:before="20" w:after="140"/></w:pPr>'
            f'<w:r><w:rPr><w:rFonts w:ascii="Segoe UI" w:hAnsi="Segoe UI" w:eastAsia="微软雅黑"/>'
            f'<w:color w:val="475569"/><w:sz w:val="18"/><w:szCs w:val="18"/></w:rPr>'
            f'{wt_xml(info["caption"])}</w:r></w:p>'
        )
        self.body_elements.append(drawing_p + caption_p)

    def add_cover_and_toc(self, chapters: list[str]):
        # Cover spacer + Accent bar + Title
        self.body_elements.append(
            f'<w:p><w:pPr><w:spacing w:before="1440" w:after="160"/></w:pPr>'
            f'<w:r><w:rPr><w:rFonts w:ascii="Segoe UI" w:hAnsi="Segoe UI" w:eastAsia="微软雅黑"/>'
            f'<w:b/><w:color w:val="0F5249"/><w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr>'
            f'{wt_xml(self.doc_meta["eyebrow"])}</w:r></w:p>'
        )
        self.body_elements.append(
            f'<w:p><w:pPr><w:spacing w:before="60" w:after="180"/></w:pPr>'
            f'<w:r><w:rPr><w:rFonts w:ascii="Segoe UI" w:hAnsi="Segoe UI" w:eastAsia="微软雅黑"/>'
            f'<w:b/><w:color w:val="0F172A"/><w:sz w:val="52"/><w:szCs w:val="52"/></w:rPr>'
            f'{wt_xml(self.doc_meta["cover_title"])}</w:r></w:p>'
        )
        self.body_elements.append(
            f'<w:p><w:pPr><w:spacing w:before="40" w:after="480"/></w:pPr>'
            f'<w:r><w:rPr><w:rFonts w:ascii="Segoe UI" w:hAnsi="Segoe UI" w:eastAsia="微软雅黑"/>'
            f'<w:color w:val="475569"/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr>'
            f'{wt_xml(self.doc_meta["cover_subtitle"])}</w:r></w:p>'
        )

        self.add_table(
            ["文档属性", "规范信息"],
            self.doc_meta["cover_rows"],
        )

        self.add_blockquote([self.doc_meta["cover_quote"]])

        # Page break to TOC
        self.body_elements.append('<w:p><w:r><w:br w:type="page"/></w:r></w:p>')

        # TOC Header + native Word TOC field + Quick Chapter Table
        self.body_elements.append(
            f'<w:p><w:pPr><w:spacing w:before="80" w:after="180"/></w:pPr>'
            f'<w:r><w:rPr><w:rFonts w:ascii="Segoe UI" w:hAnsi="Segoe UI" w:eastAsia="微软雅黑"/>'
            f'<w:b/><w:color w:val="0B3F38"/><w:sz w:val="34"/><w:szCs w:val="34"/></w:rPr>'
            f'{wt_xml("目  录")}</w:r></w:p>'
        )

        # Native Word TOC field (auto-updates in Word when opened or F9 pressed)
        self.body_elements.append(
            '<w:p><w:pPr><w:spacing w:before="40" w:after="160"/></w:pPr>'
            '<w:r><w:fldChar w:fldCharType="begin" w:dirty="true"/></w:r>'
            '<w:r><w:instrText xml:space="preserve"> TOC \\o "1-3" \\h \\z \\u </w:instrText></w:r>'
            '<w:r><w:fldChar w:fldCharType="separate"/></w:r>'
            '<w:r><w:rPr><w:color w:val="64748B"/><w:sz w:val="18"/></w:rPr>'
            f'{wt_xml("（在 Microsoft Word 中右键目录区域并选择「更新域」可刷新精确页码；下方为章节速览索引）")}'
            '</w:r>'
            '<w:r><w:fldChar w:fldCharType="end"/></w:r></w:p>'
        )

        toc_rows = [[str(i), ch] for i, ch in enumerate(chapters)]
        self.add_table(["序号", "文档章节索引"], toc_rows)
        self.body_elements.append('<w:p><w:r><w:br w:type="page"/></w:r></w:p>')

    def parse_markdown(self, md_text: str):
        lines = md_text.splitlines()
        chapters = [
            re.sub(r"^##\s+", "", ln).strip()
            for ln in lines
            if ln.startswith("## ")
        ]
        self.add_cover_and_toc(chapters)

        i = 0
        n = len(lines)
        first_h2 = True

        while i < n:
            line = lines[i]
            stripped = line.strip()

            # Skip top H1 (already on cover) & horizontal rules
            if i == 0 and stripped.startswith("# "):
                i += 1
                continue
            if stripped == "---":
                i += 1
                continue
            if not stripped:
                i += 1
                continue

            # Fenced code block or mermaid block
            if stripped.startswith("```"):
                lang = stripped[3:].strip()
                i += 1
                block_lines = []
                while i < n and not lines[i].strip().startswith("```"):
                    block_lines.append(lines[i])
                    i += 1
                i += 1  # consume closing ```

                if lang.lower() == "mermaid":
                    joined = "\n".join(block_lines)
                    dmap = self.doc_meta["diagram_map"]
                    matched_key = None
                    for token, dkey in dmap.items():
                        if token in joined and dkey in self.diagrams:
                            matched_key = dkey
                            break
                    if matched_key:
                        self.add_diagram(matched_key)
                    else:
                        self.add_code_block(block_lines, lang="mermaid")
                else:
                    self.add_code_block(block_lines, lang=lang)
                continue

            # Headings
            if stripped.startswith("## "):
                self.add_heading(stripped[3:].strip(), level=1, page_break_before=(not first_h2))
                first_h2 = False
                i += 1
                continue
            if stripped.startswith("### "):
                self.add_heading(stripped[4:].strip(), level=2)
                i += 1
                continue
            if stripped.startswith("#### "):
                self.add_heading(stripped[5:].strip(), level=3)
                i += 1
                continue

            # Blockquote
            if stripped.startswith(">"):
                q_lines = []
                while i < n and lines[i].strip().startswith(">"):
                    q_lines.append(lines[i].strip())
                    i += 1
                self.add_blockquote(q_lines)
                continue

            # Markdown Table
            if stripped.startswith("|") and i + 1 < n and re.match(r"^\|\s*:?-{2,}", lines[i + 1].strip()):
                header_cells = [c.strip() for c in stripped.strip("|").split("|")]
                i += 2  # skip header and separator
                rows = []
                while i < n and lines[i].strip().startswith("|"):
                    row_cells = [c.strip() for c in lines[i].strip().strip("|").split("|")]
                    rows.append(row_cells)
                    i += 1
                self.add_table(header_cells, rows)
                continue

            # Lists (unordered or ordered, including 2-space nested)
            if re.match(r"^(?:\s*[-*]\s+|\s*\d+\.\s+)", line):
                is_ordered_root = bool(re.match(r"^\s*\d+\.\s+", line))
                current_num_id = 1
                if is_ordered_root:
                    self.ordered_list_counter += 1
                    current_num_id = self.ordered_list_counter
                    self.used_num_ids.append(current_num_id)

                while i < n and (re.match(r"^(?:\s*[-*]\s+|\s*\d+\.\s+)", lines[i]) or (lines[i].startswith("  ") and lines[i].strip().startswith(">"))):
                    raw_li = lines[i]
                    if raw_li.strip().startswith(">"):
                        self.add_blockquote([raw_li.strip()])
                        i += 1
                        continue
                    indent = len(raw_li) - len(raw_li.lstrip(" "))
                    ilvl = 1 if indent >= 2 else 0
                    m_ord = re.match(r"^\s*\d+\.\s+(.*)$", raw_li)
                    m_bul = re.match(r"^\s*[-*]\s+(.*)$", raw_li)
                    if m_ord:
                        if ilvl == 0 and not is_ordered_root:
                            self.ordered_list_counter += 1
                            current_num_id = self.ordered_list_counter
                            self.used_num_ids.append(current_num_id)
                            is_ordered_root = True
                        self.add_list_item(m_ord.group(1).strip(), ordered=True, num_id=current_num_id if ilvl == 0 else 2, ilvl=ilvl)
                    elif m_bul:
                        self.add_list_item(m_bul.group(1).strip(), ordered=False, num_id=1, ilvl=ilvl)
                    i += 1
                continue

            # Standard paragraph
            para_lines = [stripped]
            i += 1
            while i < n:
                nxt = lines[i].strip()
                if (
                    not nxt
                    or nxt == "---"
                    or nxt.startswith("#")
                    or nxt.startswith("```")
                    or nxt.startswith(">")
                    or nxt.startswith("|")
                    or re.match(r"^(?:[-*]\s+|\d+\.\s+)", nxt)
                ):
                    break
                para_lines.append(nxt)
                i += 1
            self.add_paragraph(" ".join(para_lines))

    def build_xml_files(self) -> dict[str, bytes]:
        ns_w = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'
        ns_r = 'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"'

        content_types = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="png" ContentType="image/png"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
  <Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>
  <Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>
  <Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>
  <Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
  <Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
</Types>"""

        root_rels = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>
</Relationships>"""

        core_xml = f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties"
  xmlns:dc="http://purl.org/dc/elements/1.1/"
  xmlns:dcterms="http://purl.org/dc/terms/"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <dc:title>{xml_escape(self.doc_meta["core_title"])}</dc:title>
  <dc:subject>{xml_escape(self.doc_meta["core_subject"])}</dc:subject>
  <dc:creator>{xml_escape(self.doc_meta["core_creator"])}</dc:creator>
  <cp:revision>2</cp:revision>
  <dcterms:created xsi:type="dcterms:W3CDTF">2026-12-08T18:30:00Z</dcterms:created>
  <dcterms:modified xsi:type="dcterms:W3CDTF">2026-12-09T03:50:00Z</dcterms:modified>
</cp:coreProperties>"""

        app_xml = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties">
  <Application>Space AI Spec Docx Builder</Application>
  <AppVersion>2.0.0</AppVersion>
</Properties>"""

        doc_rels_entries = [
            '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>',
            '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>',
            '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>',
            '<Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>',
        ]
        for rid, fname, _ in self.media_rels:
            doc_rels_entries.append(
                f'<Relationship Id="{rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/{fname}"/>'
            )
        doc_rels = (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            + "".join(doc_rels_entries)
            + "</Relationships>"
        )

        # styles.xml (<w:docDefaults> MUST come BEFORE <w:style> elements)
        styles_xml = f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles {ns_w}>
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="Segoe UI" w:hAnsi="Segoe UI" w:eastAsia="微软雅黑" w:cs="Segoe UI"/>
        <w:color w:val="1E293B"/>
        <w:sz w:val="21"/>
        <w:szCs w:val="21"/>
      </w:rPr>
    </w:rPrDefault>
    <w:pPrDefault>
      <w:pPr><w:spacing w:before="40" w:after="100" w:line="300" w:lineRule="auto"/></w:pPr>
    </w:pPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading1">
    <w:name w:val="heading 1"/>
    <w:basedOn w:val="Normal"/>
    <w:next w:val="Normal"/>
    <w:pPr>
      <w:keepNext/>
      <w:pBdr><w:bottom w:val="single" w:sz="12" w:space="6" w:color="0F5249"/></w:pBdr>
      <w:spacing w:before="240" w:after="160"/>
      <w:outlineLvl w:val="0"/>
    </w:pPr>
    <w:rPr><w:b/><w:color w:val="0B3F38"/><w:sz w:val="32"/><w:szCs w:val="32"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading2">
    <w:name w:val="heading 2"/>
    <w:basedOn w:val="Normal"/>
    <w:next w:val="Normal"/>
    <w:pPr>
      <w:keepNext/>
      <w:spacing w:before="220" w:after="110"/>
      <w:outlineLvl w:val="1"/>
    </w:pPr>
    <w:rPr><w:b/><w:color w:val="0F172A"/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading3">
    <w:name w:val="heading 3"/>
    <w:basedOn w:val="Normal"/>
    <w:next w:val="Normal"/>
    <w:pPr>
      <w:keepNext/>
      <w:spacing w:before="160" w:after="80"/>
      <w:outlineLvl w:val="2"/>
    </w:pPr>
    <w:rPr><w:b/><w:color w:val="0F5249"/><w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Caption">
    <w:name w:val="caption"/>
    <w:basedOn w:val="Normal"/>
    <w:pPr><w:jc w:val="center"/></w:pPr>
    <w:rPr><w:color w:val="475569"/><w:sz w:val="18"/><w:szCs w:val="18"/></w:rPr>
  </w:style>
</w:styles>"""

        # numbering.xml (<w:abstractNum> MUST precede ALL <w:num>)
        abstract_nums = """
  <w:abstractNum w:abstractNumId="0">
    <w:lvl w:ilvl="0">
      <w:start w:val="1"/>
      <w:numFmt w:val="bullet"/>
      <w:lvlText w:val="•"/>
      <w:lvlJc w:val="left"/>
      <w:pPr><w:ind w:left="420" w:hanging="240"/></w:pPr>
      <w:rPr><w:rFonts w:ascii="Segoe UI" w:hAnsi="Segoe UI" w:eastAsia="微软雅黑"/><w:color w:val="0F5249"/></w:rPr>
    </w:lvl>
    <w:lvl w:ilvl="1">
      <w:start w:val="1"/>
      <w:numFmt w:val="bullet"/>
      <w:lvlText w:val="◦"/>
      <w:lvlJc w:val="left"/>
      <w:pPr><w:ind w:left="780" w:hanging="240"/></w:pPr>
    </w:lvl>
  </w:abstractNum>
  <w:abstractNum w:abstractNumId="1">
    <w:lvl w:ilvl="0">
      <w:start w:val="1"/>
      <w:numFmt w:val="decimal"/>
      <w:lvlText w:val="%1."/>
      <w:lvlJc w:val="left"/>
      <w:pPr><w:ind w:left="420" w:hanging="240"/></w:pPr>
      <w:rPr><w:b/><w:color w:val="0B3F38"/></w:rPr>
    </w:lvl>
    <w:lvl w:ilvl="1">
      <w:start w:val="1"/>
      <w:numFmt w:val="decimal"/>
      <w:lvlText w:val="%2."/>
      <w:lvlJc w:val="left"/>
      <w:pPr><w:ind w:left="780" w:hanging="240"/></w:pPr>
    </w:lvl>
  </w:abstractNum>"""

        nums = ['  <w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>']
        for nid in sorted(set(self.used_num_ids)):
            if nid == 1:
                continue
            nums.append(
                f'  <w:num w:numId="{nid}"><w:abstractNumId w:val="1"/>'
                f'<w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride></w:num>'
            )
        numbering_xml = f'<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:numbering {ns_w}>{abstract_nums}\n' + "\n".join(nums) + "\n</w:numbering>"

        header_xml = f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:hdr {ns_w}>
  <w:p>
    <w:pPr>
      <w:jc w:val="right"/>
      <w:pBdr><w:bottom w:val="single" w:sz="4" w:space="4" w:color="E5E0D5"/></w:pBdr>
    </w:pPr>
    <w:r><w:rPr><w:rFonts w:ascii="Segoe UI" w:hAnsi="Segoe UI" w:eastAsia="微软雅黑"/><w:color w:val="64748B"/><w:sz w:val="17"/></w:rPr>
      {wt_xml(self.doc_meta["header_text"])}
    </w:r>
  </w:p>
</w:hdr>"""

        footer_xml = f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:ftr {ns_w}>
  <w:p>
    <w:pPr><w:jc w:val="center"/></w:pPr>
    <w:r><w:rPr><w:rFonts w:ascii="Segoe UI" w:hAnsi="Segoe UI" w:eastAsia="微软雅黑"/><w:color w:val="64748B"/><w:sz w:val="17"/></w:rPr>{wt_xml("第 ")}</w:r>
    <w:r><w:fldChar w:fldCharType="begin"/></w:r>
    <w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r>
    <w:r><w:fldChar w:fldCharType="separate"/></w:r>
    <w:r><w:rPr><w:color w:val="64748B"/><w:sz w:val="17"/></w:rPr>{wt_xml("1")}</w:r>
    <w:r><w:fldChar w:fldCharType="end"/></w:r>
    <w:r><w:rPr><w:rFonts w:ascii="Segoe UI" w:hAnsi="Segoe UI" w:eastAsia="微软雅黑"/><w:color w:val="64748B"/><w:sz w:val="17"/></w:rPr>{wt_xml(" 页 / 共 ")}</w:r>
    <w:r><w:fldChar w:fldCharType="begin"/></w:r>
    <w:r><w:instrText xml:space="preserve"> NUMPAGES </w:instrText></w:r>
    <w:r><w:fldChar w:fldCharType="separate"/></w:r>
    <w:r><w:rPr><w:color w:val="64748B"/><w:sz w:val="17"/></w:rPr>{wt_xml("1")}</w:r>
    <w:r><w:fldChar w:fldCharType="end"/></w:r>
    <w:r><w:rPr><w:rFonts w:ascii="Segoe UI" w:hAnsi="Segoe UI" w:eastAsia="微软雅黑"/><w:color w:val="64748B"/><w:sz w:val="17"/></w:rPr>{wt_xml(" 页")}</w:r>
  </w:p>
</w:ftr>"""

        sect_pr = (
            f'<w:sectPr>'
            f'<w:headerReference w:type="default" r:id="rId3"/>'
            f'<w:footerReference w:type="default" r:id="rId4"/>'
            f'<w:titlePg/>'
            f'<w:pgSz w:w="{PAGE_W_TWIPS}" w:h="{PAGE_H_TWIPS}"/>'
            f'<w:pgMar w:top="{MARGIN_TWIPS}" w:right="{MARGIN_TWIPS}" w:bottom="{MARGIN_TWIPS}" w:left="{MARGIN_TWIPS}" w:header="720" w:footer="720" w:gutter="0"/>'
            f'</w:sectPr>'
        )

        document_xml = (
            f'<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            f'<w:document {ns_w} {ns_r} '
            f'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" '
            f'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" '
            f'xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">'
            f'<w:body>{"".join(self.body_elements)}{sect_pr}</w:body></w:document>'
        )

        files = {
            "[Content_Types].xml": content_types.encode("utf-8"),
            "_rels/.rels": root_rels.encode("utf-8"),
            "docProps/core.xml": core_xml.encode("utf-8"),
            "docProps/app.xml": app_xml.encode("utf-8"),
            "word/_rels/document.xml.rels": doc_rels.encode("utf-8"),
            "word/styles.xml": styles_xml.encode("utf-8"),
            "word/numbering.xml": numbering_xml.encode("utf-8"),
            "word/header1.xml": header_xml.encode("utf-8"),
            "word/footer1.xml": footer_xml.encode("utf-8"),
            "word/document.xml": document_xml.encode("utf-8"),
        }
        return files


def verify_docx_archive(docx_path: Path):
    with zipfile.ZipFile(docx_path, "r") as zf:
        names = set(zf.namelist())
        for name in names:
            if name.endswith(".xml") or name.endswith(".rels"):
                ET.fromstring(zf.read(name))

        rels_root = ET.fromstring(zf.read("word/_rels/document.xml.rels"))
        media_targets = []
        for rel in rels_root:
            if rel.attrib.get("Type", "").endswith("/image"):
                target = "word/" + rel.attrib["Target"]
                assert target in names, f"Missing referenced image in zip: {target}"
                media_targets.append(target)

        assert len(media_targets) == 3, f"Expected 3 embedded diagrams, got {len(media_targets)}"
        for m in media_targets:
            with Image.open(BytesIO(zf.read(m))) as im:
                im.verify()

        doc_root = ET.fromstring(zf.read("word/document.xml"))
        all_text = "".join(
            el.text or ""
            for el in doc_root.iter()
            if el.tag.endswith("}t")
        )
        for ch_idx in range(11):
            assert f"第 {ch_idx} 章" in all_text, f"Missing Chapter {ch_idx} in generated docx"
        for spec_id in EXPECTED_SPEC_IDS:
            assert spec_id in all_text, f"Missing Spec ID {spec_id} in generated docx"

        print(
            f"[OK] Verified {docx_path.name}: {docx_path.stat().st_size} bytes, "
            f"{len(media_targets)} diagrams, 11 chapters, {len(EXPECTED_SPEC_IDS)}/{len(EXPECTED_SPEC_IDS)} Spec IDs."
        )


def main():
    md_text = SPEC_MD_PATH.read_text(encoding="utf-8")
    diagrams = render_diagrams(DIAGRAM_DIR)
    builder = DocxBuilder(diagrams)
    builder.parse_markdown(md_text)
    xml_files = builder.build_xml_files()

    OUT_DOCX_PATH.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(OUT_DOCX_PATH, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for arc_name, data in xml_files.items():
            zf.writestr(arc_name, data)
        for _, fname, local_path in builder.media_rels:
            zf.write(local_path, f"word/media/{fname}")

    verify_docx_archive(OUT_DOCX_PATH)


if __name__ == "__main__":
    main()
