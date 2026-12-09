# @spec ARCH-02, SEC-02
import json
import os
import socket
import subprocess
import time
import urllib.parse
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

            page.goto(f"{base_url}/demo/doc-manager.html", wait_until="networkidle")
            page.wait_for_selector("#kpi-total-docs", timeout=10000)

            assert page.locator("#kpi-total-docs").inner_text().strip() == "20"
            assert page.locator("#kpi-compliance-rate").inner_text().strip() == "80%"
            assert page.locator("#kpi-warehouses").inner_text().strip() == "16 / 4"

            # 1. NL Search + Detail Drawer Top-3 Similar Docs
            page.fill("#dm-search-input", "集团大模型算力统筹与治理")
            page.click("#dm-btn-search")
            page.wait_for_selector('#dm-results-list .dm-doc-card', timeout=5000)
            first_card_text = page.locator("#dm-results-list .dm-doc-card").first.inner_text()
            assert "大模型" in first_card_text and "算力" in first_card_text, f"Unexpected search result: {first_card_text}"

            page.locator("#dm-results-list .ws-btn-open-detail").first.click()
            page.wait_for_selector("#dm-detail-drawer:not([hidden])", timeout=5000)
            drawer_text = page.locator("#dm-detail-drawer").inner_text()
            assert "Top-3 相似历史归档文档推荐" in drawer_text
            page.screenshot(path=str(ARTIFACT_SCRATCH_DIR / "e2e_doc_manager_search.png"))
            page.click("#dm-detail-close")
            page.wait_for_selector("#dm-detail-drawer[hidden]", state="attached", timeout=3000)

            # 2. New Task Similar Doc Recommendation (Anti-reinvention)
            page.click("#dm-tab-similar")
            page.wait_for_selector("#dm-panel-similar:not([hidden])", timeout=3000)
            page.fill("#dm-draft-textarea", "需要编制一份省级政务云等保三级合规评估与整改报告")
            page.click("#dm-btn-find-similar")
            page.wait_for_selector("#dm-similar-results .dm-sim-card", timeout=5000)
            sim_count = page.locator("#dm-similar-results .dm-sim-card").count()
            assert sim_count == 3, f"Expected 3 similar cards, got {sim_count}"
            sim_text = page.locator("#dm-similar-results").inner_text()
            assert "政务云" in sim_text and "等保" in sim_text
            prompt_text = page.locator("#dm-reuse-prompt-output").inner_text()
            assert "AI 起草，人署名" in prompt_text
            page.screenshot(path=str(ARTIFACT_SCRATCH_DIR / "e2e_doc_manager_similar.png"))

            # 3. Auto-archive + Ingest + Batch Normalization to 100%
            page.click("#dm-tab-archive")
            page.wait_for_selector("#dm-panel-archive:not([hidden])", timeout=3000)
            page.click("#dm-btn-ingest")
            page.wait_for_function("() => document.getElementById('kpi-total-docs').innerText.trim() === '21'", timeout=5000)

            page.click("#dm-btn-normalize-all")
            page.wait_for_function("() => document.getElementById('kpi-compliance-rate').innerText.trim() === '100%'", timeout=5000)
            page.screenshot(path=str(ARTIFACT_SCRATCH_DIR / "e2e_doc_manager_archive.png"))

            # 4. Verify embedded Space AI Assistant mounts on doc-manager page
            page.wait_for_selector("#sai-launcher-btn", timeout=5000)

            # 5. Verify both Pack 3 Scenario 15 Word .docx downloads return HTTP 200
            for docx_name in ["文档归档与命名标准.docx", "归档-索引-调用机制.docx"]:
                url = f"{base_url}/docs/{urllib.parse.quote(docx_name)}"
                with urllib.request.urlopen(url, timeout=5) as resp:
                    assert resp.status == 200
                    ctype = resp.headers.get("Content-Type", "")
                    assert "wordprocessingml.document" in ctype, f"Unexpected Content-Type: {ctype}"
                    assert len(resp.read()) > 40000

            assert len(console_errors) == 0, f"Console errors: {console_errors}"
            assert len(page_errors) == 0, f"Page errors: {page_errors}"

            print(json.dumps({
                "status": "PASS",
                "initialDocs": 20,
                "postIngestDocs": 21,
                "postNormalizeCompliance": "100%",
                "similarCards": sim_count,
                "docxVerified": ["文档归档与命名标准.docx", "归档-索引-调用机制.docx"]
            }, ensure_ascii=False))
            browser.close()
    finally:
        server_proc.terminate()
        try:
            server_proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            server_proc.kill()


if __name__ == "__main__":
    main()
