"""App Store Connect bundle registrar, configurator, $2.99 IAP manager, and staggered submitter
for Invoice Maker PDF - BillSnap (com.luckstone.billsnap).

Usage:
  python store-assets/asc_publish.py --register-bundle-id
  python store-assets/asc_publish.py --status
  python store-assets/asc_publish.py --configure
  python store-assets/asc_publish.py --upload-build-only
  python store-assets/asc_publish.py --attach-build-only
  python store-assets/asc_publish.py --submit-only
"""

import argparse
import hashlib
import http.client
import json
import pathlib
import subprocess
import time
import urllib.error
import urllib.request

import jwt

ISSUER_ID = "dbdf1261-06d5-45bf-83bd-c7d8e3f28147"
KEY_ID = "3UDPNPL2B8"
KEY_PATH = pathlib.Path(r"D:\IOS\AuthKey_3UDPNPL2B8.p8")
BASE_URL = "https://api.appstoreconnect.apple.com"

BUNDLE_ID = "com.luckstone.billsnap"
BUNDLE_ID_NAME = "BillSnap Invoice Maker PDF"
PRO_PRODUCT_ID = "com.luckstone.billsnap.pro"
OPAL_RUSH_VER_ID = "c21135cc-dab4-4064-802b-11e2b35ac687"
ASSET_ROOT = pathlib.Path(__file__).resolve().parent / "app-store"
IPHONE_DIR = ASSET_ROOT / "1_拖进_带灵动岛的iPhone(中等显示屏)"
IPAD_DIR = ASSET_ROOT / "2_拖进_iPad_13英寸显示屏"
IAP_SHOT = ASSET_ROOT / "iap-pro-review.png"

ALLOWED_LOCALES = {"en-US", "zh-Hans", "zh-Hant"}
SUPPORT_URL = "https://625382777.github.io/billsnap/"
MARKETING_URL = "https://625382777.github.io/billsnap/"
PRIVACY_URL = "https://625382777.github.io/billsnap/privacy-policy.html"
COPYRIGHT = "2026 LuckStone Interactive"

EU_TERRITORIES = {
    "AUT", "BEL", "BGR", "CYP", "CZE", "DEU", "DNK", "ESP", "EST",
    "FIN", "FRA", "GRC", "HRV", "HUN", "IRL", "ITA", "LTU", "LUX",
    "LVA", "MLT", "NLD", "POL", "PRT", "ROU", "SVK", "SVN", "SWE",
}

APP_INFO_LOCS = {
    "en-US": {
        "name": "Invoice Maker PDF - BillSnap",
        "subtitle": "Receipt, Estimate & Quote Sign",
        "privacyPolicyUrl": PRIVACY_URL,
    },
    "zh-Hans": {
        "name": "电子收据与报价单制作 - BillSnap",
        "subtitle": "PDF账单开具、客户手写签字与红章",
        "privacyPolicyUrl": PRIVACY_URL,
    },
    "zh-Hant": {
        "name": "電子收據與報價單製作 - BillSnap",
        "subtitle": "PDF帳單開立、客戶手寫簽名與印章",
        "privacyPolicyUrl": PRIVACY_URL,
    },
}

VER_LOCS = {
    "en-US": {
        "keywords": "invoice,maker,receipt,estimate,quote,pdf,billing,bill,generator,tax,ledger,contractor,sign,free",
        "promotionalText": (
            "100% offline PDF invoice, estimate & receipt maker with zero sign-up or ads. "
            "Export clean unwatermarked PDFs free, capture client signatures & track CSV tax ledgers."
        ),
        "description": """Create clean, print-ready PDF invoices, estimates, and paid receipts on-site in 30 seconds — 100% offline on your iPhone and iPad. Zero accounts, zero ads, and zero recurring cloud fees.

KEY FEATURES (FREE FOREVER)
• Instant Invoice, Estimate & Receipt Builder: Create crisp A4 or US Letter PDFs in 9 currencies (USD, EUR, GBP, CAD, AUD, JPY, CNY, HKD, TWD) with % or flat discounts, per-item tax, shipping, and deposits.
• 3 Free Unwatermarked PDF Exports: Share clean PDFs or save JPGs directly with no forced logo watermarks, plus save up to 3 ledger records, 2 clients, and 3 catalog rates locally.
• One-Tap Quote Conversion & Live Sign-on-Glass: Convert an Estimate into an Invoice or Paid Receipt in a single tap, and capture customer handwritten signatures directly on screen.

OPTIONAL BILLSNAP BUSINESS PRO ($2.99 ONE-TIME PURCHASE)
Replace $14.99/mo subscription billing apps with a single lifetime unlock:
• Unlimited Clean PDF & JPG Exports: Send unlimited multi-page invoices, quotes, and receipts year-round.
• Brand Customization & Rubber Stamps: Upload your business logo, choose from Navy, Emerald, Slate, and Amber executive themes, and stamp PAID, APPROVED, or OVERDUE.
• Annual Excel .CSV Tax Ledger Export: Export every document, tax rate, payment total, and balance due into an Excel-ready CSV file anytime.
• Unlimited Clients, Rate Catalog & Offline Archive: Save unlimited customer records, reusable service prices, and full invoice history privately on your device.""",
    },
    "zh-Hans": {
        "keywords": "发票助手,收据制作,报价单,电子账单,PDF发票,对账单,记账,Excel导出,手写签字,离线开单",
        "promotionalText": "纯离线免注册零广告！免费导出 3 份无水印高清 PDF 账单/报价单/收据，支持折扣税率分项计税、客户现场手写签字与一键转已付收据。",
        "description": """无需联网注册、告别昂贵月度会员费！在手机本地 100% 离线 30 秒开具专业打印级 PDF 账单、报价单与已付收据。

免费核心功能
• 一体化开单台：支持账单 (Invoice)、报价单 (Estimate) 与已付收据 (Receipt) 一键互转，覆盖 9 种常用币种及 A4 / 美标 Letter 纸张。
• 精细税率与折扣计算：支持按比例/固定金额减免、每行货品独立设置是否计税、运费及定金扣除，自动算出应付结余。
• 客户现场手写签字：支持在屏幕直接签名并嵌入 PDF 底端，免费体验导出 3 份纯净无水印高清 PDF，另可本地免费保存 3 份账单与常用客户价目。

可选升级 BillSnap 商户专业版（$2.99 一次性买断，绝无订阅）
• 不限次数导出无水印多页 PDF 与图片：多达数十项货品自动精美分页排版。
• 自定义公司 Logo、4 套商务配色与状态红章：自由切换商务深蓝、翡翠绿、质感灰、暖金模板，并盖上 PAID 已付清 / APPROVED 已核准 / OVERDUE 逾期印章。
• 一键导出全年营收与税费 Excel .CSV：方便年终报税与客户对账。
• 无限保存客户档案、单价表与离线账本。""",
    },
    "zh-Hant": {
        "keywords": "發票製作,電子收據,報價單,請款單,PDF帳單,對帳單,Excel匯出,手寫簽名,離線開單,收支帳本",
        "promotionalText": "100% 離線免註冊零廣告！免費匯出 3 份無浮水印高畫質 PDF 請款單、報價單與收據，支援稅額折扣計算、客戶現場手寫簽名與一鍵轉已付收據。",
        "description": """無需註冊帳號、告別高價按月訂閱！於手機本機 100% 離線 30 秒開立專業列印級 PDF 請款單、報價單與已付收據。

免費核心功能
• 三合一開單工作台：支援請款單 (Invoice)、報價單 (Estimate) 與已付收據 (Receipt) 一鍵轉換，支援 9 國貨幣與 A4 / Letter 版面。
• 精準折扣與分項計稅：支援比例或固定金額折扣、單筆品項勾選是否計稅、運費及訂金扣抵，即時計算應付餘額。
• 客戶現場手寫簽名與無浮水印匯出：直接在螢幕手寫簽署並嵌入 PDF 底部，免費匯出 3 份無浮水印 PDF，並可離線儲存 3 份單據、2 位客戶與 3 項價目。

選購升級 BillSnap 商戶專業版（$2.99 一次性永久買斷）
• 無限次匯出無浮水印多頁 PDF 與高畫質圖片。
• 自訂公司 Logo、4 款商務配色主題與 PAID / APPROVED / OVERDUE 電子狀態印章。
• 一鍵匯出全年度營收與稅額 Excel .CSV 報表，對帳報稅輕鬆搞定。
• 離線無限儲存客戶名錄、價目表與歷史帳本。""",
    },
}

IAP_LOCS = {
    "en-US": {
        "name": "BillSnap Business Pro",
        "description": "Unlimited PDFs, custom logo, stamps & Excel CSV export",
    },
    "zh-Hans": {
        "name": "BillSnap 商户专业版",
        "description": "解锁不限次PDF导出、公司Logo、红章与Excel报税导出",
    },
    "zh-Hant": {
        "name": "BillSnap 商戶專業版",
        "description": "解鎖無限PDF匯出、商戶Logo、印章與Excel報稅匯出",
    },
}

REVIEW_NOTES = """Hello App Review Team,

Thank you for reviewing Invoice Maker PDF - BillSnap (v1.0.0) by LuckStone Interactive.

1. Purpose & Privacy:
BillSnap is an offline invoice, estimate, and receipt PDF maker with customer handwritten signature capture and local CSV ledger export (ages 4+). All PDF encoding, calculations, and ledger storage run 100% locally on device with zero cloud servers or sign-in required.

2. Free vs. Paid Utility Testing:
- On launch, the Builder loads a realistic sample service invoice (Apex Home Services -> Oakridge Property Mgmt).
- Users can add/edit line items, switch Invoice / Estimate / Receipt, toggle currencies, preview the formatted A4 PDF sheet, capture a handwritten customer signature on the glass pad ("Sample Sign" / draw -> "Apply to PDF"), and export up to 3 unwatermarked PDFs free (Navy theme, no stamp).

3. In-App Purchase Testing Guide (com.luckstone.billsnap.pro - $2.99 One-Time Non-Consumable):
- Tap the gold "✨ Pro" pill at top-right, or select Emerald/Slate/Amber theme or PAID stamp and tap Export PDF, or tap "Export Excel .CSV" in the Ledger tab to open the StoreKit 2 paywall.
- Complete sandbox purchase ("Unlock Forever · $2.99") or tap "Restore Purchase" to unlock unlimited unwatermarked PDF/JPG exports, all themes & stamps, custom company logo upload, CSV tax ledger export, and unlimited saved records.

Thank you!"""

for _loc, _attrs in APP_INFO_LOCS.items():
    assert len(_attrs["name"]) <= 30 and len(_attrs["subtitle"]) <= 30, f"AppInfo len {_loc}"
for _loc, _attrs in VER_LOCS.items():
    assert len(_attrs["keywords"]) <= 100 and len(_attrs["promotionalText"]) <= 170, f"Ver len {_loc}"
    assert "<" not in _attrs["description"] and ">" not in _attrs["description"], f"Angle bracket in {_loc}"
for _loc, _attrs in IAP_LOCS.items():
    assert len(_attrs["name"]) <= 30 and len(_attrs["description"]) <= 55, f"IAP len {_loc}"


def make_token() -> str:
    now = int(time.time())
    private_key = KEY_PATH.read_text(encoding="utf-8")
    token = jwt.encode(
        {"iss": ISSUER_ID, "iat": now - 60, "exp": now + 900, "aud": "appstoreconnect-v1"},
        private_key,
        algorithm="ES256",
        headers={"kid": KEY_ID, "typ": "JWT"},
    )
    return token.decode("utf-8") if isinstance(token, bytes) else token


def asc_req(method: str, path: str, token: str, body: dict | None = None, allow_codes: tuple[int, ...] = ()) -> tuple[int, dict]:
    url = path if path.startswith("http") else f"{BASE_URL}{path}"
    data = json.dumps(body).encode("utf-8") if body is not None else None
    for attempt in range(3):
        req = urllib.request.Request(
            url,
            data=data,
            method=method,
            headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
        )
        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                raw = resp.read().decode("utf-8")
                return resp.status, (json.loads(raw) if raw else {})
        except urllib.error.HTTPError as exc:
            err_body = exc.read().decode("utf-8", errors="replace")
            if exc.code in allow_codes:
                try:
                    return exc.code, json.loads(err_body)
                except Exception:
                    return exc.code, {"raw": err_body}
            if exc.code >= 500 and attempt < 2:
                time.sleep(1.5 * (attempt + 1))
                continue
            raise RuntimeError(f"HTTP {exc.code} on {method} {url}: {err_body}") from exc
        except (urllib.error.URLError, TimeoutError, OSError, http.client.HTTPException):
            if attempt < 2:
                time.sleep(1.5 * (attempt + 1))
                continue
            raise
    raise RuntimeError(f"Exhausted retries on {method} {url}")


def register_bundle_id(token: str) -> str:
    _, ex = asc_req("GET", f"/v1/bundleIds?filter[identifier]={BUNDLE_ID}", token)
    if ex.get("data"):
        bid = ex["data"][0]["id"]
        print(f"BUNDLE_ID_ALREADY_EXISTS: {BUNDLE_ID} (id={bid})")
        return bid
    _, res = asc_req(
        "POST",
        "/v1/bundleIds",
        token,
        {
            "data": {
                "type": "bundleIds",
                "attributes": {
                    "identifier": BUNDLE_ID,
                    "name": BUNDLE_ID_NAME,
                    "platform": "IOS",
                },
            }
        },
    )
    bid = res["data"]["id"]
    asc_req(
        "POST",
        "/v1/bundleIdCapabilities",
        token,
        {
            "data": {
                "type": "bundleIdCapabilities",
                "attributes": {"capabilityType": "IN_APP_PURCHASE"},
                "relationships": {"bundleId": {"data": {"type": "bundleIds", "id": bid}}},
            }
        },
        allow_codes=(409,),
    )
    print(f"REGISTERED_BUNDLE_ID: {BUNDLE_ID} (id={bid})")
    return bid


def find_app_and_version(token: str) -> tuple[dict, dict]:
    _, apps = asc_req("GET", f"/v1/apps?filter[bundleId]={BUNDLE_ID}", token)
    if not apps.get("data"):
        raise SystemExit(f"APP_NOT_FOUND: Create App '{BUNDLE_ID}' in App Store Connect first.")
    app = apps["data"][0]
    _, vers = asc_req("GET", f"/v1/apps/{app['id']}/appStoreVersions?filter[platform]=IOS&limit=10", token)
    return app, vers["data"][0]


def upload_screenshots(token: str, vloc_id: str, display_type: str, folder: pathlib.Path) -> None:
    pngs = sorted(folder.glob("*.png"))
    assert len(pngs) == 5, f"Expected 5 PNGs in {folder}"
    _, sets = asc_req("GET", f"/v1/appStoreVersionLocalizations/{vloc_id}/appScreenshotSets?include=appScreenshots", token)
    sset_id = None
    existing_shots = []
    for ss in sets.get("data", []):
        if ss["attributes"].get("screenshotDisplayType") == display_type:
            sset_id = ss["id"]
            ids = {x["id"] for x in ss.get("relationships", {}).get("appScreenshots", {}).get("data", [])}
            existing_shots = [i for i in sets.get("included", []) if i.get("type") == "appScreenshots" and i["id"] in ids]
            break
    if not sset_id:
        _, created = asc_req(
            "POST",
            "/v1/appScreenshotSets",
            token,
            {
                "data": {
                    "type": "appScreenshotSets",
                    "attributes": {"screenshotDisplayType": display_type},
                    "relationships": {"appStoreVersionLocalization": {"data": {"type": "appStoreVersionLocalizations", "id": vloc_id}}},
                }
            },
        )
        sset_id = created["data"]["id"]
    if len([s for s in existing_shots if (s.get("attributes", {}).get("assetDeliveryState") or {}).get("state") == "COMPLETE"]) == 5:
        print(f"Screenshot set {display_type} already complete")
        return
    for s in existing_shots:
        asc_req("DELETE", f"/v1/appScreenshots/{s['id']}", token, allow_codes=(404,))
    for png in pngs:
        raw = png.read_bytes()
        md5_hex = hashlib.md5(raw).hexdigest()
        _, res = asc_req(
            "POST",
            "/v1/appScreenshots",
            token,
            {
                "data": {
                    "type": "appScreenshots",
                    "attributes": {"fileName": png.name, "fileSize": len(raw)},
                    "relationships": {"appScreenshotSet": {"data": {"type": "appScreenshotSets", "id": sset_id}}},
                }
            },
        )
        sid = res["data"]["id"]
        for op in res["data"]["attributes"]["uploadOperations"]:
            chunk = raw[op["offset"] : op["offset"] + op["length"]]
            headers = {h["name"]: h["value"] for h in op["requestHeaders"]}
            with urllib.request.urlopen(urllib.request.Request(op["url"], data=chunk, method=op["method"], headers=headers), timeout=60) as r:
                assert r.status in (200, 201, 204)
        asc_req("PATCH", f"/v1/appScreenshots/{sid}", token, {"data": {"type": "appScreenshots", "id": sid, "attributes": {"uploaded": True, "sourceFileChecksum": md5_hex}}})
        print(f"Uploaded {display_type}: {png.name}")


def configure_iap(token: str, app_id: str, exclude_eu: bool = False) -> str:
    _, existing = asc_req("GET", f"/v1/apps/{app_id}/inAppPurchasesV2?filter[productId]={PRO_PRODUCT_ID}", token)
    if existing.get("data"):
        iap_id = existing["data"][0]["id"]
    else:
        _, created = asc_req(
            "POST",
            "/v2/inAppPurchases",
            token,
            {
                "data": {
                    "type": "inAppPurchases",
                    "attributes": {
                        "name": "BillSnap Business Pro",
                        "productId": PRO_PRODUCT_ID,
                        "inAppPurchaseType": "NON_CONSUMABLE",
                        "familySharable": True,
                        "reviewNote": "Tap '✨ Pro' at top-right (or choose Emerald theme / PAID stamp + Export PDF / Ledger Export Excel .CSV) to open the StoreKit 2 paywall and purchase or restore.",
                    },
                    "relationships": {"app": {"data": {"type": "apps", "id": app_id}}},
                }
            },
        )
        iap_id = created["data"]["id"]
    print(f"IAP id={iap_id}")

    _, locs = asc_req("GET", f"/v2/inAppPurchases/{iap_id}/inAppPurchaseLocalizations", token)
    by_loc = {x["attributes"]["locale"]: x["id"] for x in locs.get("data", [])}
    for locale, attrs in IAP_LOCS.items():
        if locale in by_loc:
            asc_req("PATCH", f"/v1/inAppPurchaseLocalizations/{by_loc[locale]}", token, {"data": {"type": "inAppPurchaseLocalizations", "id": by_loc[locale], "attributes": attrs}})
        else:
            asc_req("POST", "/v1/inAppPurchaseLocalizations", token, {"data": {"type": "inAppPurchaseLocalizations", "attributes": {"locale": locale, **attrs}, "relationships": {"inAppPurchaseV2": {"data": {"type": "inAppPurchases", "id": iap_id}}}}})

    sc, sched = asc_req("GET", f"/v2/inAppPurchases/{iap_id}/iapPriceSchedule?include=manualPrices", token, allow_codes=(404,))
    if not (sc == 200 and sched.get("data") and sched.get("included")):
        url = f"/v2/inAppPurchases/{iap_id}/pricePoints?filter[territory]=USA&limit=200"
        pp = None
        while url and not pp:
            _, page = asc_req("GET", url, token)
            pp = next((p for p in page.get("data", []) if str(p["attributes"].get("customerPrice")) in ("2.99", "2.990")), None)
            url = (page.get("links") or {}).get("next")
        assert pp, "USA $2.99 price point not found"
        asc_req(
            "POST",
            "/v1/inAppPurchasePriceSchedules",
            token,
            {
                "data": {
                    "type": "inAppPurchasePriceSchedules",
                    "relationships": {
                        "inAppPurchase": {"data": {"type": "inAppPurchases", "id": iap_id}},
                        "baseTerritory": {"data": {"type": "territories", "id": "USA"}},
                        "manualPrices": {"data": [{"type": "inAppPurchasePrices", "id": "${p1}"}]},
                    },
                },
                "included": [
                    {
                        "type": "inAppPurchasePrices",
                        "id": "${p1}",
                        "attributes": {"startDate": None},
                        "relationships": {
                            "inAppPurchaseV2": {"data": {"type": "inAppPurchases", "id": iap_id}},
                            "inAppPurchasePricePoint": {"data": {"type": "inAppPurchasePricePoints", "id": pp["id"]}},
                        },
                    }
                ],
            },
        )
        print("Configured IAP $2.99 price schedule")

    _, terrs = asc_req("GET", "/v1/territories?limit=200", token)
    chosen = [t["id"] for t in terrs["data"] if t["id"] != "CHN" and (not exclude_eu or t["id"] not in EU_TERRITORIES)]
    sc_av, _ = asc_req("GET", f"/v2/inAppPurchases/{iap_id}/inAppPurchaseAvailability", token, allow_codes=(404,))
    if sc_av == 404 or exclude_eu:
        asc_req(
            "POST",
            "/v1/inAppPurchaseAvailabilities",
            token,
            {
                "data": {
                    "type": "inAppPurchaseAvailabilities",
                    "attributes": {"availableInNewTerritories": False},
                    "relationships": {
                        "inAppPurchase": {"data": {"type": "inAppPurchases", "id": iap_id}},
                        "availableTerritories": {"data": [{"type": "territories", "id": tid} for tid in chosen]},
                    },
                }
            },
        )
        print(f"Configured IAP territories ({len(chosen)})")

    sc_sh, ex_sh = asc_req("GET", f"/v2/inAppPurchases/{iap_id}/appStoreReviewScreenshot", token, allow_codes=(404,))
    if not (sc_sh == 200 and ex_sh.get("data") and (ex_sh["data"]["attributes"].get("assetDeliveryState") or {}).get("state") == "COMPLETE"):
        raw = IAP_SHOT.read_bytes()
        md5_hex = hashlib.md5(raw).hexdigest()
        _, res = asc_req(
            "POST",
            "/v1/inAppPurchaseAppStoreReviewScreenshots",
            token,
            {"data": {"type": "inAppPurchaseAppStoreReviewScreenshots", "attributes": {"fileName": IAP_SHOT.name, "fileSize": len(raw)}, "relationships": {"inAppPurchaseV2": {"data": {"type": "inAppPurchases", "id": iap_id}}}}},
        )
        sid = res["data"]["id"]
        for op in res["data"]["attributes"]["uploadOperations"]:
            chunk = raw[op["offset"] : op["offset"] + op["length"]]
            headers = {h["name"]: h["value"] for h in op["requestHeaders"]}
            with urllib.request.urlopen(urllib.request.Request(op["url"], data=chunk, method=op["method"], headers=headers), timeout=60) as r:
                assert r.status in (200, 201, 204)
        asc_req("PATCH", f"/v1/inAppPurchaseAppStoreReviewScreenshots/{sid}", token, {"data": {"type": "inAppPurchaseAppStoreReviewScreenshots", "id": sid, "attributes": {"uploaded": True, "sourceFileChecksum": md5_hex}}})
        print("Uploaded IAP review screenshot")
    return iap_id


def configure_all(token: str) -> tuple[str, str, str]:
    app, ver = find_app_and_version(token)
    app_id, ver_id = app["id"], ver["id"]
    print(f"Configuring App {app_id} | Version {ver_id}")

    asc_req("PATCH", f"/v1/apps/{app_id}", token, {"data": {"type": "apps", "id": app_id, "attributes": {"contentRightsDeclaration": "DOES_NOT_USE_THIRD_PARTY_CONTENT"}}})
    _, ainfos = asc_req("GET", f"/v1/apps/{app_id}/appInfos?include=appInfoLocalizations,ageRatingDeclaration", token)
    ai = next((x for x in ainfos["data"] if x["attributes"].get("appStoreState") != "READY_FOR_SALE"), ainfos["data"][0])
    ai_id = ai["id"]
    asc_req(
        "PATCH",
        f"/v1/appInfos/{ai_id}",
        token,
        {"data": {"type": "appInfos", "id": ai_id, "relationships": {"primaryCategory": {"data": {"type": "appCategories", "id": "BUSINESS"}}, "secondaryCategory": {"data": {"type": "appCategories", "id": "PRODUCTIVITY"}}}}},
    )

    _, ailocs_resp = asc_req("GET", f"/v1/appInfos/{ai_id}/appInfoLocalizations?limit=50", token)
    ailoc_by_loc = {}
    for l in ailocs_resp.get("data", []):
        loc = l["attributes"].get("locale")
        if loc not in ALLOWED_LOCALES:
            asc_req("DELETE", f"/v1/appInfoLocalizations/{l['id']}", token, allow_codes=(404,))
        else:
            ailoc_by_loc[loc] = l["id"]
    for loc, attrs in APP_INFO_LOCS.items():
        if loc in ailoc_by_loc:
            asc_req("PATCH", f"/v1/appInfoLocalizations/{ailoc_by_loc[loc]}", token, {"data": {"type": "appInfoLocalizations", "id": ailoc_by_loc[loc], "attributes": attrs}})
        else:
            asc_req("POST", "/v1/appInfoLocalizations", token, {"data": {"type": "appInfoLocalizations", "attributes": {"locale": loc, **attrs}, "relationships": {"appInfo": {"data": {"type": "appInfos", "id": ai_id}}}}})

    _, age_resp = asc_req("GET", f"/v1/appInfos/{ai_id}/ageRatingDeclaration", token)
    age_id = age_resp["data"]["id"]
    asc_req(
        "PATCH",
        f"/v1/ageRatingDeclarations/{age_id}",
        token,
        {
            "data": {
                "type": "ageRatingDeclarations",
                "id": age_id,
                "attributes": {
                    "advertising": False, "alcoholTobaccoOrDrugUseOrReferences": "NONE", "contests": "NONE",
                    "datingAndRelationships": False, "gambling": False, "gamblingSimulated": "NONE",
                    "gunsOrOtherWeapons": "NONE", "healthOrWellnessTopics": False, "lootBox": False,
                    "medicalOrTreatmentInformation": "NONE", "messagingAndChat": False, "parentalControls": False,
                    "profanityOrCrudeHumor": "NONE", "ageAssurance": False, "sexualContentGraphicAndNudity": "NONE",
                    "sexualContentOrNudity": "NONE", "sharedLocation": False, "socialMedia": False,
                    "socialMediaAgeRestricted": False, "horrorOrFearThemes": "NONE", "matureOrSuggestiveThemes": "NONE",
                    "unrestrictedWebAccess": False, "userGeneratedContent": False, "violenceCartoonOrFantasy": "NONE",
                    "violenceRealisticProlongedGraphicOrSadistic": "NONE", "violenceRealistic": "NONE",
                    "ageRatingOverrideV2": "NONE", "koreaAgeRatingOverride": "NONE",
                },
            }
        },
    )

    asc_req("PATCH", f"/v1/appStoreVersions/{ver_id}", token, {"data": {"type": "appStoreVersions", "id": ver_id, "attributes": {"versionString": "1.0.0", "copyright": COPYRIGHT, "releaseType": "AFTER_APPROVAL"}}})
    _, vlocs_resp = asc_req("GET", f"/v1/appStoreVersions/{ver_id}/appStoreVersionLocalizations?limit=50", token)
    vloc_by_loc = {}
    for l in vlocs_resp.get("data", []):
        loc = l["attributes"].get("locale")
        if loc not in ALLOWED_LOCALES:
            asc_req("DELETE", f"/v1/appStoreVersionLocalizations/{l['id']}", token, allow_codes=(404,))
        else:
            vloc_by_loc[loc] = l["id"]
    for loc, attrs in VER_LOCS.items():
        full_attrs = {**attrs, "supportUrl": SUPPORT_URL, "marketingUrl": MARKETING_URL}
        if loc in vloc_by_loc:
            asc_req("PATCH", f"/v1/appStoreVersionLocalizations/{vloc_by_loc[loc]}", token, {"data": {"type": "appStoreVersionLocalizations", "id": vloc_by_loc[loc], "attributes": full_attrs}})
        else:
            _, created_vl = asc_req("POST", "/v1/appStoreVersionLocalizations", token, {"data": {"type": "appStoreVersionLocalizations", "attributes": {"locale": loc, **full_attrs}, "relationships": {"appStoreVersion": {"data": {"type": "appStoreVersions", "id": ver_id}}}}})
            vloc_by_loc[loc] = created_vl["data"]["id"]

    en_vloc_id = vloc_by_loc["en-US"]
    upload_screenshots(token, en_vloc_id, "APP_IPHONE_61", IPHONE_DIR)
    upload_screenshots(token, en_vloc_id, "APP_IPAD_PRO_3GEN_129", IPAD_DIR)

    _, opal_rd = asc_req("GET", f"/v1/appStoreVersions/{OPAL_RUSH_VER_ID}/appStoreReviewDetail", token)
    src = opal_rd["data"]["attributes"]
    rd_attrs = {
        "contactFirstName": src["contactFirstName"],
        "contactLastName": src["contactLastName"],
        "contactPhone": src["contactPhone"],
        "contactEmail": src["contactEmail"],
        "demoAccountRequired": False,
        "notes": REVIEW_NOTES,
    }
    sc, ex_rd = asc_req("GET", f"/v1/appStoreVersions/{ver_id}/appStoreReviewDetail", token, allow_codes=(404,))
    if sc == 200 and ex_rd.get("data"):
        asc_req("PATCH", f"/v1/appStoreReviewDetails/{ex_rd['data']['id']}", token, {"data": {"type": "appStoreReviewDetails", "id": ex_rd["data"]["id"], "attributes": rd_attrs}})
    else:
        asc_req("POST", "/v1/appStoreReviewDetails", token, {"data": {"type": "appStoreReviewDetails", "attributes": rd_attrs, "relationships": {"appStoreVersion": {"data": {"type": "appStoreVersions", "id": ver_id}}}}})

    _, pts = asc_req("GET", f"/v1/apps/{app_id}/appPricePoints?filter[territory]=USA&limit=10", token)
    free_pt = next(p for p in pts["data"] if float(p["attributes"]["customerPrice"]) == 0.0)
    asc_req(
        "POST",
        "/v1/appPriceSchedules",
        token,
        {
            "data": {"type": "appPriceSchedules", "relationships": {"app": {"data": {"type": "apps", "id": app_id}}, "baseTerritory": {"data": {"type": "territories", "id": "USA"}}, "manualPrices": {"data": [{"type": "appPrices", "id": "${free}"}]}}},
            "included": [{"type": "appPrices", "id": "${free}", "attributes": {"startDate": None}, "relationships": {"appPricePoint": {"data": {"type": "appPricePoints", "id": free_pt["id"]}}}}],
        },
        allow_codes=(409,),
    )

    _, terrs = asc_req("GET", "/v1/territories?limit=200", token)
    t_ids = [t["id"] for t in terrs["data"]]
    asc_req(
        "POST",
        "/v2/appAvailabilities",
        token,
        {
            "data": {"type": "appAvailabilities", "attributes": {"availableInNewTerritories": False}, "relationships": {"app": {"data": {"type": "apps", "id": app_id}}, "territoryAvailabilities": {"data": [{"type": "territoryAvailabilities", "id": f"${{ta_{t}}}"} for t in t_ids]}}},
            "included": [{"type": "territoryAvailabilities", "id": f"${{ta_{t}}}", "attributes": {"available": t != "CHN", "releaseDate": None, "preOrderEnabled": False}, "relationships": {"territory": {"data": {"type": "territories", "id": t}}}} for t in t_ids],
        },
        allow_codes=(409,),
    )
    iap_id = configure_iap(token, app_id)
    print("CONFIGURE_ALL_COMPLETE")
    return app_id, ver_id, iap_id


def dispatch_cloud_build() -> None:
    proc = subprocess.run(["git", "credential", "fill"], input="protocol=https\nhost=github.com\n\n", text=True, capture_output=True, check=True)
    gh_token = dict(l.split("=", 1) for l in proc.stdout.splitlines() if "=" in l)["password"].strip()
    data = json.dumps({"ref": "main", "inputs": {"upload_to_app_store": True}}).encode("utf-8")
    req = urllib.request.Request(
        "https://api.github.com/repos/625382777/billsnap/actions/workflows/mobile-release.yml/dispatches",
        data=data,
        method="POST",
        headers={"Authorization": f"Bearer {gh_token}", "Accept": "application/vnd.github+json", "Content-Type": "application/json", "User-Agent": "LuckStone-Release/1.0"},
    )
    with urllib.request.urlopen(req, timeout=25) as r:
        print("DISPATCH_UPLOAD_HTTP:", r.status)


def attach_build_only(token: str) -> str:
    app, ver = find_app_and_version(token)
    app_id, ver_id = app["id"], ver["id"]
    _, builds = asc_req("GET", f"/v1/builds?filter[app]={app_id}&sort=-uploadedDate&limit=5", token)
    valid_build = next((b for b in builds.get("data", []) if b["attributes"].get("processingState") == "VALID"), None)
    assert valid_build, "No VALID build found on ASC yet"
    if valid_build["attributes"].get("usesNonExemptEncryption") is None:
        asc_req("PATCH", f"/v1/builds/{valid_build['id']}", token, {"data": {"type": "builds", "id": valid_build["id"], "attributes": {"usesNonExemptEncryption": False}}})
    asc_req("PATCH", f"/v1/appStoreVersions/{ver_id}/relationships/build", token, {"data": {"type": "builds", "id": valid_build["id"]}})
    print(f"ATTACHED_VALID_BUILD: version={valid_build['attributes'].get('version')} id={valid_build['id']} state={ver['attributes'].get('appStoreState')}")
    return valid_build["id"]


def submit_only(token: str) -> None:
    app, ver = find_app_and_version(token)
    app_id, ver_id = app["id"], ver["id"]
    attach_build_only(token)

    _, iaps = asc_req("GET", f"/v1/apps/{app_id}/inAppPurchasesV2?filter[productId]={PRO_PRODUCT_ID}", token)
    iap_id = iaps["data"][0]["id"]
    _, iap_vers = asc_req("GET", f"/v2/inAppPurchases/{iap_id}/versions", token)
    iap_ver_id = iap_vers["data"][0]["id"]

    _, subs = asc_req("GET", f"/v1/apps/{app_id}/reviewSubmissions?filter[state]=READY_FOR_REVIEW,UNRESOLVED_ISSUES", token)
    draft = subs["data"][0] if subs.get("data") else None
    sub_id = (
        draft["id"]
        if draft
        else asc_req("POST", "/v1/reviewSubmissions", token, {"data": {"type": "reviewSubmissions", "attributes": {"platform": "IOS"}, "relationships": {"app": {"data": {"type": "apps", "id": app_id}}}}})[1]["data"]["id"]
    )
    _, ex_items = asc_req("GET", f"/v1/reviewSubmissions/{sub_id}/items?include=appStoreVersion,inAppPurchaseVersion", token)
    attached = set()
    for it in ex_items.get("data", []):
        for rk in ("appStoreVersion", "inAppPurchaseVersion"):
            rd = (it.get("relationships", {}).get(rk) or {}).get("data")
            if rd:
                attached.add(rd["id"])
    if ver_id not in attached:
        asc_req("POST", "/v1/reviewSubmissionItems", token, {"data": {"type": "reviewSubmissionItems", "relationships": {"reviewSubmission": {"data": {"type": "reviewSubmissions", "id": sub_id}}, "appStoreVersion": {"data": {"type": "appStoreVersions", "id": ver_id}}}}})
    if iap_ver_id not in attached:
        asc_req("POST", "/v1/reviewSubmissionItems", token, {"data": {"type": "reviewSubmissionItems", "relationships": {"reviewSubmission": {"data": {"type": "reviewSubmissions", "id": sub_id}}, "inAppPurchaseVersion": {"data": {"type": "inAppPurchaseVersions", "id": iap_ver_id}}}}})
    try:
        asc_req("PATCH", f"/v1/reviewSubmissions/{sub_id}", token, {"data": {"type": "reviewSubmissions", "id": sub_id, "attributes": {"submitted": True}}})
    except RuntimeError as exc:
        if "EU" in str(exc) or "TRADER" in str(exc):
            configure_iap(token, app_id, exclude_eu=True)
            asc_req("PATCH", f"/v1/reviewSubmissions/{sub_id}", token, {"data": {"type": "reviewSubmissions", "id": sub_id, "attributes": {"submitted": True}}})
        else:
            raise
    print(f"SUBMITTED_BILLSNAP_V1_AND_IAP: {sub_id}")


def print_status(token: str) -> None:
    app, ver = find_app_and_version(token)
    print(f"App: {app['attributes'].get('name')} | id={app['id']} | Version {ver['attributes'].get('versionString')} state={ver['attributes'].get('appStoreState')}")
    _, builds = asc_req("GET", f"/v1/builds?filter[app]={app['id']}&sort=-uploadedDate&limit=3", token)
    for b in builds.get("data", []):
        print(f"  Build {b['attributes'].get('version')} id={b['id']} processingState={b['attributes'].get('processingState')}")
    _, iaps = asc_req("GET", f"/v1/apps/{app['id']}/inAppPurchasesV2?limit=5", token)
    for iap in iaps.get("data", []):
        print(f"  IAP {iap['attributes'].get('productId')} id={iap['id']} state={iap['attributes'].get('state')}")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--register-bundle-id", action="store_true")
    parser.add_argument("--status", action="store_true")
    parser.add_argument("--configure", action="store_true")
    parser.add_argument("--upload-build-only", action="store_true")
    parser.add_argument("--attach-build-only", action="store_true")
    parser.add_argument("--submit-only", action="store_true")
    args = parser.parse_args()
    token = make_token()
    if args.register_bundle_id:
        register_bundle_id(token)
    elif args.configure:
        configure_all(token)
    elif args.upload_build_only:
        dispatch_cloud_build()
    elif args.attach_build_only:
        attach_build_only(token)
    elif args.submit_only:
        submit_only(token)
    else:
        print_status(token)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
