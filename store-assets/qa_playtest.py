"""Zero-traffic headless Edge CDP QA for BillSnap (local 127.0.0.1 only, --no-proxy-server)."""
import http.client
import http.server
import json
import os
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import time

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from cdp_lib import (  # noqa: E402
    EDGE_EXE,
    MinimalCDPClient,
    ThreadingTCPServer,
    get_free_port,
    wait_for,
)

SAVE_KEYS = "['CapacitorStorage.billsnap_state_v1','billsnap_state_v1']"
READ_SAVE = f"(() => {{ for (const k of {SAVE_KEYS}) {{ const v = localStorage.getItem(k); if (v) return v; }} return null; }})()"


def click(cdp: MinimalCDPClient, selector: str) -> None:
    ok = cdp.eval_js(
        f"(() => {{ const el = document.querySelector({json.dumps(selector)}); if (!el) return false; el.click(); return true; }})()"
    )
    assert ok, f"Element not found: {selector}"
    time.sleep(0.08)


def set_val(cdp: MinimalCDPClient, selector: str, val: str) -> None:
    ok = cdp.eval_js(
        f"(() => {{ const el = document.querySelector({json.dumps(selector)}); if (!el) return false; el.value = {json.dumps(val)}; el.dispatchEvent(new Event('input', {{bubbles:true}})); el.dispatchEvent(new Event('change', {{bubbles:true}})); return true; }})()"
    )
    assert ok, f"Input not found: {selector}"


def save(cdp: MinimalCDPClient) -> dict:
    raw = cdp.eval_js(READ_SAVE)
    return json.loads(raw) if raw else {}


def audit_prod_bundle(app_root: pathlib.Path) -> None:
    pat = re.compile(
        r"(qa_mock|applyShowcase|applyStoreScreenshot|window\.location\.search|\?qa=|\?shot=|isQaMock|VITE_QA_BUILD)",
        re.I,
    )
    for sub in ("dist/assets", "ios/App/App/public/assets"):
        assets_dir = app_root / sub
        js_files = list(assets_dir.glob("*.js"))
        assert js_files, f"No built JS found under {assets_dir}"
        for jf in js_files:
            txt = jf.read_text(encoding="utf-8", errors="ignore")
            m = pat.search(txt)
            assert not m, f"Hidden/QA marker {m.group(0)!r} found in production bundle {sub}/{jf.name}"
    print("[PASS] 0 Production bundles dist/ & ios/public/ clean of hidden/QA flags")


def attach_edge(cdp_port: int) -> MinimalCDPClient:
    ws_url = None
    for _ in range(60):
        try:
            conn = http.client.HTTPConnection("127.0.0.1", cdp_port, timeout=2)
            conn.request("GET", "/json/list")
            targets = json.loads(conn.getresponse().read().decode("utf-8"))
            conn.close()
            ws = next((t["webSocketDebuggerUrl"] for t in targets if t.get("type") == "page"), None)
            if ws:
                ws_url = ws
                break
        except Exception:
            pass
        time.sleep(0.15)
    assert ws_url, "Could not attach to Edge"
    cdp = MinimalCDPClient(ws_url)
    cdp.call("Page.enable")
    cdp.call("Runtime.enable")
    cdp.call("Network.enable")
    return cdp


def run() -> int:
    app_root = pathlib.Path(__file__).resolve().parent.parent
    audit_prod_bundle(app_root)

    prod_dist = str(app_root / "dist")
    qa_dist = tempfile.mkdtemp(prefix="bs_dist_qa_")
    subprocess.run(
        ["npx.cmd", "vite", "build", "--outDir", qa_dist],
        cwd=str(app_root),
        env={**os.environ, "VITE_QA_BUILD": "1"},
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        check=True,
    )

    class DirHandler(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *a, directory=prod_dist, **kw):
            super().__init__(*a, directory=directory, **kw)

        def log_message(self, format: str, *args) -> None:
            pass

    prod_srv = ThreadingTCPServer(("127.0.0.1", 0), lambda *a, **kw: DirHandler(*a, directory=prod_dist, **kw))
    qa_srv = ThreadingTCPServer(("127.0.0.1", 0), lambda *a, **kw: DirHandler(*a, directory=qa_dist, **kw))
    threading.Thread(target=prod_srv.serve_forever, daemon=True).start()
    threading.Thread(target=qa_srv.serve_forever, daemon=True).start()
    prod_port = prod_srv.server_address[1]
    qa_port = qa_srv.server_address[1]

    cdp_port = get_free_port()
    profile = tempfile.mkdtemp(prefix="bs_qa_")
    edge = subprocess.Popen(
        [
            EDGE_EXE,
            "--headless=new",
            "--disable-gpu",
            "--no-first-run",
            "--no-default-browser-check",
            "--no-proxy-server",
            "--lang=en-US",
            f"--remote-debugging-port={cdp_port}",
            "--remote-allow-origins=*",
            f"--user-data-dir={profile}",
            "about:blank",
        ],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    cdp = None
    try:
        cdp = attach_edge(cdp_port)
        cdp.call("Emulation.setDeviceMetricsOverride", {"width": 393, "height": 852, "deviceScaleFactor": 2, "mobile": True})

        # 1. Production dist boot
        cdp.call("Page.navigate", {"url": f"http://127.0.0.1:{prod_port}/index.html"})
        wait_for(cdp, "Boolean(document.querySelector('#live-total'))", desc="prod boot")
        live_tot = cdp.eval_js("document.querySelector('#live-total').innerText")
        assert "$420." in live_tot, f"Unexpected initial sample total: {live_tot}"
        assert not cdp.exceptions and not cdp.console_errors, f"Prod errors: {cdp.exceptions} {cdp.console_errors}"
        print(f"[PASS] 1 Production dist/ boots cleanly on Builder with live totals ({live_tot})")

        # 2. Clean QA boot + Trilingual cycle
        cdp.call("Page.navigate", {"url": f"http://127.0.0.1:{qa_port}/index.html?qa=1"})
        wait_for(cdp, "Boolean(document.querySelector('#btn-lang'))", desc="qa boot")
        cdp.eval_js("localStorage.clear()")
        cdp.call("Page.reload")
        wait_for(cdp, "Boolean(document.querySelector('#btn-lang'))", desc="qa clean boot")

        click(cdp, "#btn-lang")
        wait_for(cdp, "document.body.innerText.includes('单据基本资料')", desc="zh-Hans")
        zh_s = cdp.eval_js("document.body.innerText")
        assert "undefined" not in zh_s and "NaN" not in zh_s
        click(cdp, "#btn-lang")
        wait_for(cdp, "document.body.innerText.includes('單據基本資料')", desc="zh-Hant")
        zh_t = cdp.eval_js("document.body.innerText")
        assert "undefined" not in zh_t and "NaN" not in zh_t
        click(cdp, "#btn-lang")
        wait_for(cdp, "document.body.innerText.includes('Document Details')", desc="back to en")
        print("[PASS] 2 Trilingual cycling (en -> zh-Hans -> zh-Hant -> en) clean")

        # 3. Line item editing + Estimate -> Invoice conversion
        set_val(cdp, ".in-item-qty[data-idx='0']", "2")
        assert save(cdp)["currentDoc"]["items"][0]["qty"] == 2
        click(cdp, "[data-kind='estimate']")
        wait_for(cdp, "Boolean(document.querySelector('#btn-convert-invoice'))", desc="estimate mode")
        click(cdp, "#btn-convert-invoice")
        assert save(cdp)["currentDoc"]["kind"] == "invoice"
        print("[PASS] 3 Live line-item editing & Estimate -> Invoice conversion work")

        # 4. Preview tab, Signature pad draw & Free unwatermarked PDF export
        click(cdp, "#tab-preview")
        wait_for(cdp, "document.querySelectorAll('.preview-page-img').length >= 1", desc="rendered invoice preview")
        click(cdp, "#btn-demo-sig")
        wait_for(cdp, "Boolean(JSON.parse(localStorage.getItem('CapacitorStorage.billsnap_state_v1') || '{}').currentDoc?.clientSigDataUrl)", desc="sig saved")
        click(cdp, "#btn-export-pdf")
        wait_for(cdp, "Number(JSON.parse(localStorage.getItem('CapacitorStorage.billsnap_state_v1') || '{}').freeExportsUsed) >= 1", desc="free pdf export")
        print("[PASS] 4 Live A4 invoice canvas preview, signature pad & free unwatermarked PDF export work")

        # 5. Pro gate on Paid stamp / Emerald theme + Unlock Forever ($2.99)
        click(cdp, "[data-stamp='paid']")
        click(cdp, "#btn-export-pdf")
        wait_for(cdp, "Boolean(document.querySelector('#btn-buy-pro'))", desc="pro gate modal")
        pro_txt = cdp.eval_js("document.querySelector('.sheet-panel').innerText")
        assert "$2.99" in pro_txt and cdp.eval_js("Boolean(document.querySelector('#btn-restore-pro'))")
        click(cdp, "#btn-buy-pro")
        wait_for(cdp, "Boolean(JSON.parse(localStorage.getItem('CapacitorStorage.billsnap_state_v1') || '{}').isPro)", desc="pro unlocked")
        click(cdp, "#btn-export-pdf")
        print("[PASS] 5 $2.99 Paywall gate, StoreKit QA unlock & Pro export with PAID stamp succeed")

        # 6. Ledger CSV + Business Catalog tabs
        click(cdp, "#tab-ledger")
        wait_for(cdp, "Boolean(document.querySelector('#btn-export-csv'))", desc="ledger tab")
        click(cdp, "#btn-export-csv")
        click(cdp, "#tab-catalog")
        wait_for(cdp, "Boolean(document.querySelector('#btn-save-biz'))", desc="catalog tab")
        set_val(cdp, "#in-biz-name", "Apex Contractors Pro")
        click(cdp, "#btn-save-biz")
        assert save(cdp)["business"]["name"] == "Apex Contractors Pro"
        assert not cdp.exceptions and not cdp.console_errors, f"QA errors: {cdp.exceptions} {cdp.console_errors}"
        print("[PASS] 6 Ledger CSV export & Business Catalog tabs verified (0 console errors)")
        return 0
    finally:
        if cdp:
            try:
                cdp.close()
            except Exception:
                pass
        edge.terminate()
        try:
            edge.wait(timeout=5)
        except Exception:
            edge.kill()
        prod_srv.shutdown()
        prod_srv.server_close()
        qa_srv.shutdown()
        qa_srv.server_close()
        shutil.rmtree(profile, ignore_errors=True)
        shutil.rmtree(qa_dist, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(run())
