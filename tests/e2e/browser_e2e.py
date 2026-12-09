# @spec ACCEPT-01, ACCEPT-02, ACCEPT-03, ACCEPT-04, ACCEPT-05, FUNC-01, FUNC-02, FUNC-03, FUNC-04, FUNC-05, SEC-02, SCHEMA-06
import json
import os
import socket
import subprocess
import sys
import time
import urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT_DIR = Path(__file__).resolve().parents[2]
ARTIFACT_SCRATCH_DIR = Path(
    os.environ.get(
        "SAI_ARTIFACT_SCRATCH",
        "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/523a12b0-ea91-40e2-bd23-0fe4f48b4515/scratch",
    )
)


def find_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


def wait_for_server(base_url: str, timeout_s: float = 10.0) -> None:
    deadline = time.time() + timeout_s
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(f"{base_url}/health", timeout=1.5) as resp:
                if resp.status == 200:
                    return
        except Exception:
            time.sleep(0.15)
    raise RuntimeError(f"Server did not become healthy at {base_url}")


def launch_browser(p):
    launch_args = ["--no-sandbox", "--disable-dev-shm-usage"]
    try:
        return p.chromium.launch(headless=True, args=launch_args)
    except Exception:
        chrome_path = "/usr/bin/google-chrome"
        if Path(chrome_path).exists():
            return p.chromium.launch(executable_path=chrome_path, headless=True, args=launch_args)
        raise


def ask_assistant(page, question: str):
    before_count = page.locator("#sai-messages .sai-msg-assistant .sai-msg-bubble[data-turn-id]").count()
    page.fill("#sai-input", question)
    page.click("#sai-send-btn")
    page.wait_for_function(
        "(expected) => document.querySelectorAll('#sai-messages .sai-msg-assistant .sai-msg-bubble[data-turn-id]').length >= expected",
        arg=before_count + 1,
        timeout=10000,
    )
    return page.locator("#sai-messages .sai-msg-assistant .sai-msg-bubble[data-turn-id]").nth(before_count)


def reset_session(page):
    page.click("#sai-btn-reset")
    page.wait_for_selector("#sai-messages .sai-welcome-card", timeout=5000)


def main():
    port = find_free_port()
    base_url = f"http://127.0.0.1:{port}"
    env = os.environ.copy()
    env["PORT"] = str(port)
    env["HOST"] = "127.0.0.1"

    server_proc = subprocess.Popen(
        ["node", "server.mjs"],
        cwd=str(ROOT_DIR),
        env=env,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )

    try:
        wait_for_server(base_url)
        ARTIFACT_SCRATCH_DIR.mkdir(parents=True, exist_ok=True)

        with sync_playwright() as p:
            browser = launch_browser(p)
            context = browser.new_context(viewport={"width": 1440, "height": 900})
            page = context.new_page()

            console_errors = []
            page_errors = []
            page.on("console", lambda msg: console_errors.append(msg.text) if msg.type == "error" else None)
            page.on("pageerror", lambda err: page_errors.append(str(err)))

            page.goto(base_url, wait_until="networkidle")
            page.wait_for_selector("#sai-launcher-btn", timeout=10000)

            # Verify snapshot extraction & security filtering
            snap_check = page.evaluate(
                """() => {
                    const snap = window.__spaceAIAssistant.getSnapshot();
                    const allText = JSON.stringify(snap);
                    return {
                        chunkCount: snap.chunks.length,
                        actionCount: snap.actions.length,
                        hasSecret: allText.includes('sk-huoshui-admin-998877'),
                        hasPhone: allText.includes('13800138000')
                    };
                }"""
            )
            assert snap_check["chunkCount"] >= 8, f"Expected >= 8 chunks, got {snap_check}"
            assert snap_check["actionCount"] >= 8, f"Expected >= 8 actions, got {snap_check}"
            assert snap_check["hasSecret"] is False, "Sensitive secret leaked into snapshot!"
            assert snap_check["hasPhone"] is False, "Sensitive PII phone leaked into snapshot!"

            # Open assistant drawer
            page.click("#sai-launcher-btn")
            page.wait_for_selector("#sai-drawer:not([hidden])", timeout=5000)

            # Scenario 1: Same-Tab Content QA + Citation Click Jump
            b1 = ask_assistant(page, "2026 年度的任务包计划总绩效是多少？")
            t1 = b1.inner_text()
            assert "1,735.2" in t1 and "28.1%" in t1, f"Unexpected plan caliber answer: {t1}"
            assert b1.locator(".sai-cite-badge").count() >= 1
            b1.locator(".sai-cite-badge").first.click()
            page.wait_for_selector('#sec-plan-caliber[data-sai-highlighted="true"]', timeout=5000)
            vis1 = page.evaluate(
                """() => {
                    const el = document.getElementById('sec-plan-caliber');
                    const rect = el.getBoundingClientRect();
                    return { top: rect.top, bottom: rect.bottom, height: rect.height, vh: window.innerHeight };
                }"""
            )
            assert vis1["height"] > 0 and vis1["bottom"] > 0 and vis1["top"] < vis1["vh"]
            page.screenshot(path=str(ARTIFACT_SCRATCH_DIR / "e2e_overview.png"))

            # Scenario 2: Cross-Hidden-Tab + Collapsed <details> Citation Jump (8-step order workflow)
            b2 = ask_assistant(page, "工单 8 步流转环节和智能交付启动包包含哪些内容？")
            t2 = b2.inner_text()
            assert "交叉审核" in t2 or "智能交付启动包" in t2, f"Unexpected workflow answer: {t2}"
            b2.locator(".sai-cite-badge").first.click()
            page.wait_for_selector('#details-order-workflow[data-sai-highlighted="true"]', timeout=5000)
            page.wait_for_function(
                """() => {
                    const details = document.getElementById('details-order-workflow');
                    if (!details) return false;
                    const rect = details.getBoundingClientRect();
                    return rect.height > 0 && rect.bottom > 0 && rect.top < window.innerHeight;
                }""",
                timeout=5000,
            )
            s2_check = page.evaluate(
                """() => {
                    const panel = document.getElementById('tab-panel-boards');
                    const tabBtn = document.getElementById('tab-btn-boards');
                    const details = document.getElementById('details-order-workflow');
                    const rect = details.getBoundingClientRect();
                    return {
                        panelVisible: !panel.hidden,
                        tabSelected: tabBtn.getAttribute('aria-selected'),
                        detailsOpen: details.open,
                        highlighted: details.getAttribute('data-sai-highlighted'),
                        inViewport: rect.height > 0 && rect.bottom > 0 && rect.top < window.innerHeight
                    };
                }"""
            )
            assert s2_check["panelVisible"] is True
            assert s2_check["tabSelected"] == "true"
            assert s2_check["detailsOpen"] is True
            assert s2_check["highlighted"] == "true"
            assert s2_check["inViewport"] is True
            page.screenshot(path=str(ARTIFACT_SCRATCH_DIR / "e2e_citation_highlight.png"))

            # Verify Tab 4 switch & panel ID alignment
            page.click("#tab-btn-alerts")
            page.wait_for_selector("#tab-panel-alerts-docs:not([hidden])", timeout=3000)

            # Scenario 3: Live Button Disabled State & Dynamic State Refresh (#btn-feishu-supervise)
            page.click("#tab-btn-boards")
            reset_session(page)
            b3_disabled = ask_assistant(page, "推送飞书群督办按钮为什么点不了？")
            t3d = b3_disabled.inner_text()
            assert "不可用" in t3d or "禁用" in t3d, f"Expected disabled explanation: {t3d}"
            assert "勾选" in t3d, f"Expected precondition explanation: {t3d}"
            b3_disabled.locator(".sai-locate-action-btn").first.click()
            page.wait_for_selector('#btn-feishu-supervise[data-sai-highlighted="true"]', timeout=5000)
            assert page.locator(".sai-spotlight-tip").is_visible()

            # Check row 1 checkbox and verify button enables and assistant sees new live state
            page.locator("#order-table-body .row-select-cb").first.check()
            assert page.locator("#btn-feishu-supervise").is_enabled()
            b3_enabled = ask_assistant(page, "我现在勾选了工单，它现在能用了吗？")
            t3e = b3_enabled.inner_text()
            assert "可用" in t3e and "已启用" in t3e, f"Expected live enabled confirmation: {t3e}"

            # Scenario 4: 3-Turn Follow-up Chain
            reset_session(page)
            m1 = ask_assistant(page, "2026 年度的任务包计划总绩效是多少？")
            assert "1,735.2" in m1.inner_text()
            m2 = ask_assistant(page, "那如果出现低兑现或滞后超期怎么督办？")
            assert "督办" in m2.inner_text() or "预警" in m2.inner_text()
            m3 = ask_assistant(page, "这个操作前需要满足什么条件？")
            t_m3 = m3.inner_text()
            assert m3.locator(".sai-rewrite-note").count() == 1, "Expected rewrite note on Turn 3 anaphora"
            assert "勾选" in t_m3 or "督办" in t_m3 or "前提" in t_m3, f"Expected supervision preconditions answer: {t_m3}"
            assert m3.locator(".sai-cite-badge").count() >= 1

            # Scenario 5: Ambiguity Clarification Chips
            reset_session(page)
            b5 = ask_assistant(page, "怎么导出？")
            assert b5.get_attribute("data-evidence-status") == "AMBIGUOUS"
            assert b5.locator(".sai-clarify-chip").count() >= 2
            b5.locator(".sai-clarify-chip").first.click()
            page.wait_for_function(
                "() => document.querySelectorAll('#sai-messages .sai-msg-assistant .sai-msg-bubble[data-turn-id]').length >= 2",
                timeout=10000,
            )
            b5_after = page.locator("#sai-messages .sai-msg-assistant .sai-msg-bubble[data-turn-id]").nth(1)
            assert b5_after.get_attribute("data-evidence-status") == "SUFFICIENT"
            assert b5_after.locator(".sai-cite-badge").count() >= 1

            # Scenario 6: Insufficient Evidence
            reset_session(page)
            b6 = ask_assistant(page, "AI 转型专项超额完成任务包的额外奖金系数是多少？")
            assert b6.get_attribute("data-evidence-status") == "INSUFFICIENT_EVIDENCE"
            t6 = b6.inner_text()
            assert "21 万元" in t6 or "45" in t6 or "5 单" in t6
            assert "未在当前页面中找到" in t6 or "缺少以下依据" in t6
            assert b6.locator(".sai-cite-badge").count() >= 1

            # Scenario 7: Out of Scope
            reset_session(page)
            b7 = ask_assistant(page, "今天北京天气怎么样？")
            assert b7.get_attribute("data-evidence-status") == "OUT_OF_SCOPE"
            assert b7.locator(".sai-cite-badge").count() == 0
            assert b7.locator(".sai-followup-chip").count() >= 1

            # Scenario 8: L3 TextQuote Fallback Anchor Verification
            reset_session(page)
            b8 = ask_assistant(page, "AI 转型专项的任务包预算和 AI 场景数量是多少？")
            assert "21 万元" in b8.inner_text() and "45" in b8.inner_text()
            page.evaluate("document.getElementById('sec-ai-transform').removeAttribute('id')")
            locate_res = page.evaluate(
                """() => {
                    const btn = document.querySelector('#sai-messages .sai-cite-badge');
                    let lastResult = null;
                    window.__spaceAIAssistant.on('citation:located', (res) => { lastResult = res; });
                    btn.click();
                    return lastResult;
                }"""
            )
            assert locate_res is not None and locate_res["ok"] is True, f"Locate failed after id removal: {locate_res}"
            assert locate_res["matchMethod"] == "text_quote", f"Expected L3 text_quote fallback, got {locate_res}"
            highlighted_text = page.locator('[data-sai-highlighted="true"]').inner_text()
            assert "AI 转型专项" in highlighted_text

            # Scenario 9: Online Verification Console (demo/verify.html) & .docx Download Route
            page.goto(f"{base_url}/demo/verify.html", wait_until="networkidle")
            page.wait_for_selector('#vf-overall-status[data-verify-done="true"]', timeout=20000)
            verify_summary = page.evaluate("() => window.__verificationSummary")
            assert verify_summary is not None, "Missing window.__verificationSummary"
            if verify_summary["failed"] != 0:
                failed_rows = page.evaluate(
                    """() => [...document.querySelectorAll('#vf-results-body tr')]
                        .filter(tr => tr.innerText.includes('FAIL'))
                        .map(tr => tr.innerText)"""
                )
                raise AssertionError(f"Online verify console reported failures: {verify_summary} -> {failed_rows}")
            assert verify_summary["passed"] >= 16, f"Expected >= 16 online verify cases, got {verify_summary}"

            import urllib.parse
            docx_url = f"{base_url}/docs/{urllib.parse.quote('空间AI助手通用功能设计文档.docx')}"
            with urllib.request.urlopen(docx_url, timeout=5) as resp:
                assert resp.status == 200
                ctype = resp.headers.get("Content-Type", "")
                assert "wordprocessingml.document" in ctype, f"Unexpected docx Content-Type: {ctype}"
                assert len(resp.read()) > 50000

            assert len(console_errors) == 0, f"Console errors detected: {console_errors}"
            assert len(page_errors) == 0, f"Page errors detected: {page_errors}"

            print(
                json.dumps(
                    {
                        "status": "PASS",
                        "scenariosVerified": 9,
                        "onlineVerifySummary": verify_summary,
                        "snapshotStats": snap_check,
                        "l3FallbackMatchMethod": locate_res["matchMethod"],
                    },
                    ensure_ascii=False,
                )
            )
            browser.close()
    finally:
        server_proc.terminate()
        try:
            server_proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            server_proc.kill()


if __name__ == "__main__":
    main()
