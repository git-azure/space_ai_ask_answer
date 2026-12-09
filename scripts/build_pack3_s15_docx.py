#!/usr/bin/env python3
"""
Build Deliverable 1 (文档归档与命名标准.docx) and Deliverable 2 (归档-索引-调用机制.docx)
for 包3-场景十五（AI文档智能管理场景落地）, reusing the Forest Teal OOXML DocxBuilder.
"""
import os
import sys
import zipfile
from io import BytesIO
from pathlib import Path
from xml.etree import ElementTree as ET

from PIL import Image
from playwright.sync_api import sync_playwright

ROOT_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT_DIR / "scripts"))

from build_spec_docx import DocxBuilder, MAX_IMG_WIDTH_EMU  # noqa: E402

PACK3_DIAGRAM_DIR = Path(
    os.environ.get(
        "PACK3_DIAGRAM_SCRATCH",
        "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/523a12b0-ea91-40e2-bd23-0fe4f48b4515/scratch/pack3_diagrams",
    )
)


def build_pack3_diagram_html() -> dict[str, tuple[str, str]]:
    base_style = """
    <style>
      * { box-sizing: border-box; }
      body {
        margin: 0;
        padding: 16px;
        background: #ffffff;
        font-family: "Noto Sans CJK SC", "Microsoft YaHei", "Inter", sans-serif;
      }
      .canvas {
        display: inline-block;
        background: #ffffff;
        border: 1px solid #e5e0d5;
        border-radius: 10px;
        padding: 16px;
      }
      svg text {
        font-family: "Noto Sans CJK SC", "Microsoft YaHei", "Inter", sans-serif;
      }
    </style>
    """

    archive_tree_html = f"""<!DOCTYPE html><html><head><meta charset="utf-8">{base_style}</head><body>
    <div id="diagram-root" class="canvas">
      <svg width="920" height="460" viewBox="0 0 920 460" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <marker id="pArr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#0f5249"/>
          </marker>
        </defs>

        <!-- Root -->
        <rect x="270" y="16" width="380" height="54" rx="8" fill="#0b3f38" stroke="#0f5249"/>
        <text x="460" y="40" text-anchor="middle" font-size="14" font-weight="700" fill="#ffffff">活水工作台知识资产总库（Dual-Warehouse）</text>
        <text x="460" y="59" text-anchor="middle" font-size="11.5" fill="#d1fae5">全量对齐 10/38/105 服务目录 · 7 类智能文档 · S1–S4 密级</text>

        <!-- W1 & W2 -->
        <rect x="24" y="106" width="540" height="62" rx="8" fill="#ecf6f4" stroke="#0f5249" stroke-width="1.8"/>
        <text x="294" y="132" text-anchor="middle" font-size="13.5" font-weight="700" fill="#0b3f38">W1-INTERNAL 内部经营与项目交付仓（34,630+ 条底座）</text>
        <text x="294" y="153" text-anchor="middle" font-size="11.5" fill="#334155">年度 (2026) → 六大归属编码 (KT / YJ / ZF / YQ / CX / GL) → 工单或任务包</text>

        <rect x="600" y="106" width="296" height="62" rx="8" fill="#fffbeb" stroke="#b48332" stroke-width="1.6"/>
        <text x="748" y="132" text-anchor="middle" font-size="13.5" font-weight="700" fill="#92400e">W2-EXTERNAL 外部情报与学习仓</text>
        <text x="748" y="153" text-anchor="middle" font-size="11.5" fill="#475569">大模型 / 政企合规 / 央企标杆 / 生态专题</text>

        <path d="M 380 70 L 380 88 L 294 88 L 294 104" fill="none" stroke="#0f5249" stroke-width="1.6" marker-end="url(#pArr)"/>
        <path d="M 540 70 L 540 88 L 748 88 L 748 104" fill="none" stroke="#0f5249" stroke-width="1.6" marker-end="url(#pArr)"/>

        <!-- Level 5 Categories -->
        <rect x="24" y="204" width="872" height="82" rx="8" fill="#f6f4ee" stroke="#5ea89e" stroke-width="1.5"/>
        <text x="42" y="228" font-size="12.5" font-weight="700" fill="#0b3f38">L5 标准内容目录（对齐 7 类文档标签 + 龙虾提示词资产编码）</text>
        <g font-size="12" font-weight="700" text-anchor="middle">
          <rect x="40" y="242" width="96" height="32" rx="6" fill="#ffffff" stroke="#0f5249"/><text x="88" y="262" fill="#0b3f38">FA 方案</text>
          <rect x="148" y="242" width="96" height="32" rx="6" fill="#ffffff" stroke="#0f5249"/><text x="196" y="262" fill="#0b3f38">BG 报告</text>
          <rect x="256" y="242" width="96" height="32" rx="6" fill="#ffffff" stroke="#0f5249"/><text x="304" y="262" fill="#0b3f38">ZB 周报</text>
          <rect x="364" y="242" width="96" height="32" rx="6" fill="#ffffff" stroke="#0f5249"/><text x="412" y="262" fill="#0b3f38">JY 纪要</text>
          <rect x="472" y="242" width="96" height="32" rx="6" fill="#ffffff" stroke="#0f5249"/><text x="520" y="262" fill="#0b3f38">FP 复盘</text>
          <rect x="580" y="242" width="96" height="32" rx="6" fill="#ffffff" stroke="#0f5249"/><text x="628" y="262" fill="#0b3f38">CD 沉淀</text>
          <rect x="688" y="242" width="96" height="32" rx="6" fill="#ffffff" stroke="#0f5249"/><text x="736" y="262" fill="#0b3f38">ZT 专题</text>
          <rect x="796" y="242" width="84" height="32" rx="6" fill="#fffbeb" stroke="#b48332"/><text x="838" y="262" fill="#92400e">TS 提示词</text>
        </g>

        <line x1="294" y1="168" x2="294" y2="202" stroke="#0f5249" stroke-width="1.6" marker-end="url(#pArr)"/>
        <line x1="748" y1="168" x2="748" y2="202" stroke="#0f5249" stroke-width="1.6" marker-end="url(#pArr)"/>

        <!-- Standard Filename Breakdown + S4 Redline -->
        <rect x="24" y="314" width="872" height="72" rx="8" fill="#ecf6f4" stroke="#0f5249" stroke-width="1.6"/>
        <text x="42" y="339" font-size="12.5" font-weight="700" fill="#0b3f38">统一 8 段式标准命名公式（DOC_NAME_REGEX 实时机检 ≥90 分合规）</text>
        <text x="42" y="366" font-size="13" font-weight="700" fill="#0f172a">{{YYYYMMDD}} _ {{业务线KT/YJ/ZF/YQ/CX/GL}} _ {{工单/任务包号}} _ {{类型FA~TS}} _ {{核心主题}} _ {{v版本}} _ {{状态}} _ {{署名作者}}.{{ext}}</text>

        <rect x="24" y="402" width="872" height="42" rx="6" fill="#fef2f2" stroke="#dc2626" stroke-width="1.3"/>
        <text x="460" y="428" text-anchor="middle" font-size="12" font-weight="700" fill="#991b1b">安全红线：S4 密级（/admin 原始群聊消息、发言排行、ADMIN_PASSWORD、sk-* 密钥、未脱敏个人 PII）永久拦截严禁入库</text>
      </svg>
    </div></body></html>"""

    lifecycle_loop_html = f"""<!DOCTYPE html><html><head><meta charset="utf-8">{base_style}</head><body>
    <div id="diagram-root" class="canvas">
      <svg width="920" height="400" viewBox="0 0 920 400" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <marker id="lcArr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#0f5249"/>
          </marker>
        </defs>

        <!-- Row 1: 4 Input Sources -->
        <rect x="24" y="18" width="872" height="84" rx="8" fill="#f6f4ee" stroke="#64748b" stroke-width="1.5"/>
        <text x="42" y="42" font-size="13" font-weight="700" fill="#0b3f38">已有四类输入素材底座（标准 0.25 / 机制 0.25 / 工具 0.50 三线协同）</text>
        <g font-size="12" font-weight="700" text-anchor="middle">
          <rect x="42" y="54" width="194" height="36" rx="6" fill="#ffffff" stroke="#0f5249"/><text x="139" y="76" fill="#0f172a">1. 历史工单与交付文档</text>
          <rect x="252" y="54" width="194" height="36" rx="6" fill="#ffffff" stroke="#0f5249"/><text x="349" y="76" fill="#0f172a">2. 38 公开群透明同步摘要</text>
          <rect x="462" y="54" width="204" height="36" rx="6" fill="#fffbeb" stroke="#b48332"/><text x="564" y="76" fill="#92400e">3. 龙虾对话窗与已有提示词</text>
          <rect x="682" y="54" width="196" height="36" rx="6" fill="#ffffff" stroke="#0f5249"/><text x="780" y="76" fill="#0f172a">4. 部门现行 8 步工单规则</text>
        </g>

        <!-- Row 2: 3 Lifecycle Stages -->
        <rect x="24" y="142" width="268" height="114" rx="8" fill="#ecf6f4" stroke="#0f5249" stroke-width="1.8"/>
        <text x="158" y="168" text-anchor="middle" font-size="13.5" font-weight="700" fill="#0b3f38">阶段一 · 自动归档与命名确认</text>
        <text x="158" y="192" text-anchor="middle" font-size="11.5" fill="#334155">• 工单交付审核/已结束自动捕获</text>
        <text x="158" y="212" text-anchor="middle" font-size="11.5" fill="#334155">• 正则校验 + 推荐 W1/W2 标准命名</text>
        <text x="158" y="232" text-anchor="middle" font-size="11.5" fill="#0f5249">• AI 起草命名，责任人确认署名</text>

        <rect x="326" y="142" width="268" height="114" rx="8" fill="#ecf6f4" stroke="#0f5249" stroke-width="1.8"/>
        <text x="460" y="168" text-anchor="middle" font-size="13.5" font-weight="700" fill="#0b3f38">阶段二 · 安全清洗与混合 AI 索引</text>
        <text x="460" y="192" text-anchor="middle" font-size="11.5" fill="#991b1b">• 拦截 S4 /admin 原文并自动脱敏</text>
        <text x="460" y="212" text-anchor="middle" font-size="11.5" fill="#334155">• 400~600 字语义切片（≤5 分钟）</text>
        <text x="460" y="232" text-anchor="middle" font-size="11.5" fill="#334155">• 加权 BM25 + TF-IDF 余弦相似矩阵</text>

        <rect x="628" y="142" width="268" height="114" rx="8" fill="#0b3f38" stroke="#0f5249" stroke-width="1.8"/>
        <text x="762" y="168" text-anchor="middle" font-size="13.5" font-weight="700" fill="#ffffff">阶段三 · 四大智能调用入口</text>
        <text x="762" y="192" text-anchor="middle" font-size="11.5" fill="#d1fae5">• 文档管理工具自然语言搜索</text>
        <text x="762" y="212" text-anchor="middle" font-size="11.5" fill="#d1fae5">• 新任务查重 Top-3 相似文档推荐</text>
        <text x="762" y="232" text-anchor="middle" font-size="11.5" fill="#fde68a">• 工单智能启动包 + 龙虾提示词注入</text>

        <line x1="158" y1="102" x2="158" y2="140" stroke="#0f5249" stroke-width="1.6" marker-end="url(#lcArr)"/>
        <line x1="292" y1="199" x2="324" y2="199" stroke="#0f5249" stroke-width="1.8" marker-end="url(#lcArr)"/>
        <line x1="594" y1="199" x2="626" y2="199" stroke="#0f5249" stroke-width="1.8" marker-end="url(#lcArr)"/>

        <!-- Bottom Feedback Loop -->
        <rect x="24" y="294" width="872" height="82" rx="8" fill="#fffbeb" stroke="#b48332" stroke-width="1.6"/>
        <text x="460" y="320" text-anchor="middle" font-size="13" font-weight="700" fill="#92400e">阶段四 · 知识复用率度量和反哺闭环（减少重复造轮子）</text>
        <text x="460" y="344" text-anchor="middle" font-size="12" fill="#334155">归档及时率 ≥95% · 命名合规率 ≥95%（存量 100%） · 存量索引覆盖率 100% · NL Top-3 命中率 ≥85%</text>
        <text x="460" y="364" text-anchor="middle" font-size="11.5" fill="#92400e">新工单交付复用高分骨架 → 结项产出高质量增量文档 → 自动回流进入 W1-INTERNAL 增强下一轮推荐</text>

        <path d="M 762 256 L 762 292" fill="none" stroke="#0f5249" stroke-width="1.6" marker-end="url(#lcArr)"/>
        <path d="M 158 294 L 158 258" fill="none" stroke="#b48332" stroke-width="1.6" stroke-dasharray="5 3" marker-end="url(#lcArr)"/>
      </svg>
    </div></body></html>"""

    order_doc_seq_html = f"""<!DOCTYPE html><html><head><meta charset="utf-8">{base_style}</head><body>
    <div id="diagram-root" class="canvas">
      <svg width="920" height="440" viewBox="0 0 920 440" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <marker id="sqArr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#0f5249"/>
          </marker>
        </defs>

        <g font-size="12" font-weight="700" text-anchor="middle">
          <rect x="20" y="16" width="130" height="36" rx="6" fill="#0f172a"/><text x="85" y="39" fill="#fff">责任人 / 执行人</text>
          <rect x="190" y="16" width="150" height="36" rx="6" fill="#f6f4ee" stroke="#64748b"/><text x="265" y="39" fill="#0f172a">活水工单看板 (8步)</text>
          <rect x="380" y="16" width="160" height="36" rx="6" fill="#ecf6f4" stroke="#0f5249"/><text x="460" y="39" fill="#0b3f38">文档智能管理工具</text>
          <rect x="580" y="16" width="150" height="36" rx="6" fill="#ecf6f4" stroke="#0f5249"/><text x="655" y="39" fill="#0b3f38">BM25+相似检索引擎</text>
          <rect x="766" y="16" width="134" height="36" rx="6" fill="#fffbeb" stroke="#b48332"/><text x="833" y="39" fill="#92400e">龙虾对话窗口</text>
        </g>

        <g stroke="#cbd5e1" stroke-width="1.5" stroke-dasharray="5 4">
          <line x1="85" y1="52" x2="85" y2="416"/>
          <line x1="265" y1="52" x2="265" y2="416"/>
          <line x1="460" y1="52" x2="460" y2="416"/>
          <line x1="655" y1="52" x2="655" y2="416"/>
          <line x1="833" y1="52" x2="833" y2="416"/>
        </g>

        <g font-size="11.5" fill="#0f172a">
          <line x1="85" y1="86" x2="259" y2="86" stroke="#0f5249" stroke-width="1.6" marker-end="url(#sqArr)"/>
          <text x="175" y="79" text-anchor="middle">1. 承接新工单（明确需求/目录）</text>

          <line x1="265" y1="126" x2="454" y2="126" stroke="#0f5249" stroke-width="1.6" marker-end="url(#sqArr)"/>
          <text x="362" y="119" text-anchor="middle">2. 触发新任务查重请求</text>

          <line x1="460" y1="164" x2="649" y2="164" stroke="#0f5249" stroke-width="1.6" marker-end="url(#sqArr)"/>
          <text x="556" y="157" text-anchor="middle">3. 检索 Top-3 相似文档 + 切片</text>

          <line x1="655" y1="204" x2="271" y2="204" stroke="#0f5249" stroke-width="1.6" stroke-dasharray="5 3" marker-end="url(#sqArr)"/>
          <text x="462" y="197" text-anchor="middle" fill="#0b3f38">4. 推送智能交付启动包与复用提示词</text>

          <line x1="85" y1="244" x2="827" y2="244" stroke="#b48332" stroke-width="1.6" marker-end="url(#sqArr)"/>
          <text x="460" y="237" text-anchor="middle" fill="#92400e">5. 复制复用提示词注入龙虾窗口协同起草交付初稿</text>

          <line x1="85" y1="286" x2="259" y2="286" stroke="#0f5249" stroke-width="1.6" marker-end="url(#sqArr)"/>
          <text x="175" y="279" text-anchor="middle">6. 提交审核（合规审 → 已结束）</text>

          <line x1="265" y1="326" x2="454" y2="326" stroke="#0f5249" stroke-width="1.6" marker-end="url(#sqArr)"/>
          <text x="362" y="319" text-anchor="middle">7. 合规校验 + 推荐 W1 标准命名</text>

          <line x1="460" y1="366" x2="649" y2="366" stroke="#0f5249" stroke-width="1.6" marker-end="url(#sqArr)"/>
          <text x="556" y="359" text-anchor="middle">8. 确认署名归档 → 增量切片更新索引</text>

          <line x1="655" y1="400" x2="91" y2="400" stroke="#16a34a" stroke-width="1.6" stroke-dasharray="5 3" marker-end="url(#sqArr)"/>
          <text x="372" y="393" text-anchor="middle" fill="#166534">9. 知识资产全库可检并计入部门复用率指标</text>
        </g>
      </svg>
    </div></body></html>"""

    return {
        "archive_tree": (archive_tree_html, "图 2-1  双仓多层级归档目录树与 8 段标准命名结构图"),
        "lifecycle_loop": (lifecycle_loop_html, "图 1-1  自动归档—AI索引—智能调用—知识复用反馈全生命周期闭环"),
        "order_doc_seq": (order_doc_seq_html, "图 2-1  工单 8 步流转与自动归档、相似文档推荐联动时序图"),
    }


def render_pack3_diagrams(out_dir: Path) -> dict[str, dict]:
    out_dir.mkdir(parents=True, exist_ok=True)
    pages = build_pack3_diagram_html()
    rendered = {}

    launch_args = ["--no-sandbox", "--disable-dev-shm-usage"]
    with sync_playwright() as p:
        try:
            browser = p.chromium.launch(headless=True, args=launch_args)
        except Exception:
            browser = p.chromium.launch(executable_path="/usr/bin/google-chrome", headless=True, args=launch_args)

        context = browser.new_context(viewport={"width": 1100, "height": 720}, device_scale_factor=2)
        page = context.new_page()
        for idx, (key, (html_str, caption)) in enumerate(pages.items(), start=1):
            png_path = out_dir / f"pack3_{key}.png"
            page.set_content(html_str, wait_until="load")
            page.wait_for_selector("#diagram-root")
            page.locator("#diagram-root").screenshot(path=str(png_path))
            with Image.open(png_path) as im:
                px_w, px_h = im.size
            emu_w = MAX_IMG_WIDTH_EMU
            emu_h = int(round(emu_w * (px_h / max(1, px_w))))
            rendered[key] = {
                "filename": f"pack3_image{idx}.png",
                "path": png_path,
                "caption": caption,
                "emu_w": emu_w,
                "emu_h": emu_h,
                "px_w": px_w,
                "px_h": px_h,
            }
        browser.close()
    return rendered


def verify_pack3_docx(docx_path: Path, expected_diagrams: int):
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
                assert target in names, f"Missing image {target}"
                media_targets.append(target)

        assert len(media_targets) == expected_diagrams, f"Expected {expected_diagrams} diagrams, got {len(media_targets)}"
        for m in media_targets:
            with Image.open(BytesIO(zf.read(m))) as im:
                im.verify()

        doc_root = ET.fromstring(zf.read("word/document.xml"))
        all_text = "".join(el.text or "" for el in doc_root.iter() if el.tag.endswith("}t"))
        for ch_idx in range(1, 8):
            assert f"第 {ch_idx} 章" in all_text, f"Missing Chapter {ch_idx} in {docx_path.name}"

        print(
            f"[OK] Verified {docx_path.name}: {docx_path.stat().st_size} bytes, "
            f"{len(media_targets)} diagrams, Chapters 1-7 complete."
        )


def build_one(md_path: Path, out_path: Path, diagrams: dict, doc_meta: dict, expected_diagrams: int):
    md_text = md_path.read_text(encoding="utf-8")
    builder = DocxBuilder(diagrams, doc_meta=doc_meta)
    builder.parse_markdown(md_text)
    xml_files = builder.build_xml_files()

    out_path.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(out_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for arc_name, data in xml_files.items():
            zf.writestr(arc_name, data)
        for _, fname, local_path in builder.media_rels:
            zf.write(local_path, f"word/media/{fname}")

    verify_pack3_docx(out_path, expected_diagrams=expected_diagrams)


def main():
    all_diagrams = render_pack3_diagrams(PACK3_DIAGRAM_DIR)

    std_diagrams = {"archive_tree": all_diagrams["archive_tree"]}
    std_meta = {
        "eyebrow": "AI 转型专项 · 包3-场景十五 · 交付物 ①（标准线 0.25）",
        "cover_title": "数字化咨询中心 · 活水工作台\n《文档归档与命名标准》",
        "cover_subtitle": "昆仑数智数字化咨询中心「超级组织 · 超级个体」AI 文档智能管理核心标准规范：双仓目录树、8 段统一命名编码、16 项元数据、S1–S4 安全红线与存量治理评分体系",
        "cover_rows": [
            ["任务来源", "AI 转型专项 · 包3-场景十五（AI文档智能管理场景落地）"],
            ["分线归属与权重", "标准线（0.25）· 1 名主责人统筹 + 三线分工 · 全程昌平远程交付"],
            ["适用业务资产", "W1 内部交付仓 / W2 外部情报仓 / 105 三级服务目录 / 7 类文档标签 / 龙虾提示词库"],
            ["已有输入基座", "历史工单与交付文档、38 公开群透明同步摘要、龙虾对话窗口与提示词、111 字段工单规则"],
            ["配套在线工具", "AI 文档智能管理工具（实时校验命名评分、自动推荐归档路径与存量批量清洗）"],
        ],
        "cover_quote": "核心准则：践行「AI 起草，人署名；系统建议，人拍板」。通过可机检的 8 段命名规范与 S4 安全红线，让历史与增量文档在进入工作空间的一刻即具备高度结构化可检索性。",
        "core_title": "文档归档与命名标准（包3-场景十五）",
        "core_subject": "昆仑数智数字化咨询中心包3-场景十五标准线交付物",
        "core_creator": "昆仑数智数字化咨询中心 · 包3-场景十五专项组",
        "header_text": "包3-场景十五 · 交付物①《文档归档与命名标准》 · v1.0",
        "diagram_map": {"flowchart": "archive_tree"},
    }
    build_one(
        ROOT_DIR / "docs" / "doc-archive-naming-standard.md",
        ROOT_DIR / "docs" / "文档归档与命名标准.docx",
        std_diagrams,
        std_meta,
        expected_diagrams=1,
    )

    mech_diagrams = {
        "lifecycle_loop": all_diagrams["lifecycle_loop"],
        "order_doc_seq": all_diagrams["order_doc_seq"],
    }
    mech_meta = {
        "eyebrow": "AI 转型专项 · 包3-场景十五 · 交付物 ②（机制线 0.25）",
        "cover_title": "数字化咨询中心 · 活水工作台\n《归档—索引—调用机制》",
        "cover_subtitle": "昆仑数智数字化咨询中心「超级组织 · 超级个体」AI 文档智能管理运行机制：4 通道自动归档、混合 AI 索引切片 SLA、四大智能调用入口、防重复造轮子与知识复用率运营闭环",
        "cover_rows": [
            ["任务来源", "AI 转型专项 · 包3-场景十五（AI文档智能管理场景落地）"],
            ["分线归属与权重", "机制线（0.25）· 承接人统筹分工与绩效分配 · 全程昌平远程交付"],
            ["流程闭环范围", "自动归档触发 → 安全脱敏与混合索引 → NL 搜索 / 相似推荐 / 龙虾调用 → 复用率复盘"],
            ["工作考核衔接", "对接部门每周 ≥5 单配额与逾期扣 10% 机制，嵌套活水 8 步工单流转与飞书催办"],
            ["配套在线工具", "AI 文档智能管理工具（新任务查重推荐 Top-3 相似文档 + 一键生成复用提示词）"],
        ],
        "cover_quote": "核心机制：以工单流转和对话产出为触发源、以混合 AI 索引与相似推荐为枢纽，推动全中心实现「借鉴 70% 高分历史骨架、聚焦 30% 客户增量创新」，显著减少重复造轮子。",
        "core_title": "归档—索引—调用机制（包3-场景十五）",
        "core_subject": "昆仑数智数字化咨询中心包3-场景十五机制线交付物",
        "core_creator": "昆仑数智数字化咨询中心 · 包3-场景十五专项组",
        "header_text": "包3-场景十五 · 交付物②《归档—索引—调用机制》 · v1.0",
        "diagram_map": {"flowchart": "lifecycle_loop", "sequenceDiagram": "order_doc_seq"},
    }
    build_one(
        ROOT_DIR / "docs" / "doc-archive-index-invoke-mechanism.md",
        ROOT_DIR / "docs" / "归档-索引-调用机制.docx",
        mech_diagrams,
        mech_meta,
        expected_diagrams=2,
    )


if __name__ == "__main__":
    main()
