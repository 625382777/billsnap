import './styles.css';
import { App as CapApp } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { STRINGS } from './i18n.ts';
import {
  CURRENCIES,
  TEMPLATE_THEMES,
  calculateDocTotals,
  convertDocKind,
  exportLedgerToCsv,
  formatMoney,
  nextDocNumber,
  prefixForKind
} from './logic/calcEngine.ts';
import { renderInvoicePages } from './logic/invoiceRenderer.ts';
import { encodeImagesToPdfBytes, pdfBytesToDataUrl, utf8TextToDataUrl } from './logic/pdfEncoder.ts';
import { exportDataUrlFile, exportImageOrSavePhotos } from './services/fileExport.ts';
import {
  DEFAULT_PRICE_DISPLAY,
  buyPro,
  checkProEntitlement,
  fetchProProduct,
  isNativeIos,
  listenEntitlementUpdates,
  restorePro
} from './services/iap.ts';
import {
  FREE_CATALOG_LIMIT,
  FREE_CLIENT_LIMIT,
  FREE_EXPORT_LIMIT,
  FREE_LEDGER_LIMIT,
  loadState,
  saveState
} from './storage.ts';
import type {
  AppLang,
  AppState,
  BillDocument,
  CurrencyCode,
  DocKind,
  PaperFormatId,
  StampId,
  TabId,
  TemplateThemeId
} from './types.ts';

let state: AppState;
let proPriceDisplay = DEFAULT_PRICE_DISPLAY;
let previewImages: string[] = [];
let showPaywall = false;
let toastMsg = '';
let toastTimer: number | null = null;
let pickerMode: 'client' | 'catalog' | null = null;
let renderSeq = 0;

function t() {
  return STRINGS[state.lang] || STRINGS.en;
}

function showToast(msg: string): void {
  toastMsg = msg;
  const el = document.querySelector('#toast-box') as HTMLElement | null;
  if (el) {
    el.textContent = msg;
    el.hidden = false;
  }
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toastMsg = '';
    const box = document.querySelector('#toast-box') as HTMLElement | null;
    if (box) box.hidden = true;
  }, 2400);
}

function haptic(): void {
  if (isNativeIos()) {
    void Haptics.impact({ style: ImpactStyle.Light }).catch(() => {});
  }
}

function esc(s: string | number): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function persist(): void {
  void saveState(state);
}

function cycleLang(): void {
  const order: AppLang[] = ['en', 'zh-Hans', 'zh-Hant'];
  const idx = order.indexOf(state.lang);
  state.lang = order[(idx + 1) % order.length];
  persist();
  renderApp();
}

function setTab(tab: TabId): void {
  state.activeTab = tab;
  persist();
  renderApp();
}

function upsertDocInLedger(doc: BillDocument, enforceFreeLimit = true): boolean {
  const idx = state.savedDocs.findIndex((d) => d.id === doc.id);
  const updated: BillDocument = { ...doc, updatedAt: new Date().toISOString() };
  if (idx >= 0) {
    state.savedDocs[idx] = updated;
    return true;
  }
  if (enforceFreeLimit && !state.isPro && state.savedDocs.length >= FREE_LEDGER_LIMIT) {
    showPaywall = true;
    renderApp();
    return false;
  }
  state.savedDocs.unshift(updated);
  return true;
}

function updateLiveTotalsUi(): void {
  const totals = calculateDocTotals(state.currentDoc);
  const cur = state.currentDoc.currency;
  const subEl = document.querySelector('#live-subtotal');
  const taxEl = document.querySelector('#live-tax');
  const totEl = document.querySelector('#live-total');
  const dueEl = document.querySelector('#live-due');
  if (subEl) subEl.textContent = formatMoney(totals.subtotal, cur);
  if (taxEl) taxEl.textContent = formatMoney(totals.taxAmount, cur);
  if (totEl) totEl.textContent = formatMoney(totals.grandTotal, cur);
  if (dueEl) dueEl.textContent = formatMoney(totals.balanceDue, cur);
}

async function refreshPreviewImages(): Promise<void> {
  if (state.activeTab !== 'preview') return;
  const mySeq = ++renderSeq;
  const pages = await renderInvoicePages(state.currentDoc, state.business, state.lang, 1240);
  if (mySeq !== renderSeq) return;
  previewImages = pages.map((p) => p.jpegDataUrl);
  const container = document.querySelector('#preview-pages-wrap');
  if (container) {
    container.innerHTML = previewImages
      .map((src, i) => `<img class="preview-page-img" src="${src}" alt="Page ${i + 1}" />`)
      .join('');
  }
}

async function handleExportPdf(): Promise<void> {
  const doc = state.currentDoc;
  const themeMeta = TEMPLATE_THEMES[doc.theme] || TEMPLATE_THEMES.navy;
  const usesProStyle = themeMeta.proOnly || doc.stamp !== 'none' || Boolean(state.business.logoDataUrl);
  if (!state.isPro && (usesProStyle || state.freeExportsUsed >= FREE_EXPORT_LIMIT)) {
    showPaywall = true;
    renderApp();
    return;
  }
  haptic();
  const pages = await renderInvoicePages(doc, state.business, state.lang, 1654);
  const pdfBytes = encodeImagesToPdfBytes(pages, doc.paperFormat, true);
  const dataUrl = pdfBytesToDataUrl(pdfBytes);
  const safeNo = (doc.docNumber || 'BillSnap').replace(/[^A-Za-z0-9_-]/g, '_');
  await exportDataUrlFile(dataUrl, `${safeNo}.pdf`);
  if (!state.isPro) {
    state.freeExportsUsed += 1;
  }
  upsertDocInLedger(doc, false);
  persist();
  renderApp();
  showToast(t().toastExportedPdf);
}

async function handleExportImage(): Promise<void> {
  const doc = state.currentDoc;
  const themeMeta = TEMPLATE_THEMES[doc.theme] || TEMPLATE_THEMES.navy;
  const usesProStyle = themeMeta.proOnly || doc.stamp !== 'none' || Boolean(state.business.logoDataUrl);
  if (!state.isPro && (usesProStyle || state.freeExportsUsed >= FREE_EXPORT_LIMIT)) {
    showPaywall = true;
    renderApp();
    return;
  }
  haptic();
  const pages = await renderInvoicePages(doc, state.business, state.lang, 1654);
  if (pages.length > 0) {
    const safeNo = (doc.docNumber || 'BillSnap').replace(/[^A-Za-z0-9_-]/g, '_');
    await exportImageOrSavePhotos(pages[0].jpegDataUrl, `${safeNo}.jpg`);
    if (!state.isPro) state.freeExportsUsed += 1;
    persist();
    renderApp();
    showToast(t().toastExportedJpg);
  }
}

async function handleExportCsv(): Promise<void> {
  if (!state.isPro) {
    showPaywall = true;
    renderApp();
    return;
  }
  haptic();
  const csv = exportLedgerToCsv(state.savedDocs);
  const dataUrl = utf8TextToDataUrl(csv, 'text/csv;charset=utf-8');
  await exportDataUrlFile(dataUrl, `BillSnap_Ledger_${new Date().toISOString().slice(0, 10)}.csv`);
  showToast(t().toastExportedCsv);
}

function renderTopBar(): string {
  const s = t();
  const proCls = state.isPro ? 'pill-btn pro-done' : 'pill-btn pro-gold';
  const proText = state.isPro ? s.proActive : s.proBadge;
  return `
    <header class="top-bar">
      <div class="brand-wrap">
        <h1>${esc(s.appName)}</h1>
        <p>${esc(s.subtitle)}</p>
      </div>
      <div class="top-actions">
        <button id="btn-lang" class="pill-btn" type="button">${esc(s.langBtn)}</button>
        <button id="btn-open-pro" class="${proCls}" type="button">${esc(proText)}</button>
      </div>
    </header>
  `;
}

function renderBuilderTab(): string {
  const s = t();
  const d = state.currentDoc;
  const totals = calculateDocTotals(d);
  const cur = d.currency;

  const itemsHtml = d.items
    .map(
      (it, idx) => `
    <div class="item-row" data-item-idx="${idx}">
      <div class="field">
        <label>${esc(s.lblItemDesc)}</label>
        <input class="in-item-desc" data-idx="${idx}" type="text" value="${esc(it.description)}" />
      </div>
      <div class="item-metrics">
        <div class="field">
          <label>${esc(s.lblQty)}</label>
          <input class="in-item-qty" data-idx="${idx}" type="number" step="0.5" min="0" value="${it.qty}" />
        </div>
        <div class="field">
          <label>${esc(s.lblRate)} (${esc(cur)})</label>
          <input class="in-item-rate" data-idx="${idx}" type="number" step="0.01" min="0" value="${it.unitPrice}" />
        </div>
        <label class="tax-check">
          <input class="in-item-taxable" data-idx="${idx}" type="checkbox" ${it.taxable ? 'checked' : ''} />
          ${esc(s.lblTaxable)}
        </label>
        <button class="btn-danger-sm btn-del-item" data-idx="${idx}" type="button">✕</button>
      </div>
    </div>
  `
    )
    .join('');

  const curOptions = (Object.keys(CURRENCIES) as CurrencyCode[])
    .map((c) => `<option value="${c}" ${d.currency === c ? 'selected' : ''}>${c} (${CURRENCIES[c].symbol})</option>`)
    .join('');

  return `
    <section class="card">
      <div class="seg-bar">
        <button class="seg-btn ${d.kind === 'invoice' ? 'active' : ''}" data-kind="invoice" type="button">${esc(s.kindInvoice)}</button>
        <button class="seg-btn ${d.kind === 'estimate' ? 'active' : ''}" data-kind="estimate" type="button">${esc(s.kindEstimate)}</button>
        <button class="seg-btn ${d.kind === 'receipt' ? 'active' : ''}" data-kind="receipt" type="button">${esc(s.kindReceipt)}</button>
      </div>
    </section>

    <section class="card">
      <div class="card-title">
        <span>${esc(s.sectionDocMeta)}</span>
        <button id="btn-new-doc" class="btn btn-outline btn-sm" type="button">${esc(s.btnNewDoc)}</button>
      </div>
      <div class="grid-2">
        <div class="field">
          <label>${esc(s.lblDocNo)}</label>
          <input id="in-doc-no" type="text" value="${esc(d.docNumber)}" />
        </div>
        <div class="field">
          <label>${esc(s.lblIssueDate)}</label>
          <input id="in-issue-date" type="date" value="${esc(d.issueDate)}" />
        </div>
        <div class="field">
          <label>${esc(s.lblDueTerms)}</label>
          <input id="in-due-terms" type="text" value="${esc(d.dueTerms)}" />
        </div>
        <div class="field">
          <label>${esc(s.lblCurrency)}</label>
          <select id="in-currency">${curOptions}</select>
        </div>
      </div>
      <div class="field" style="margin-top:8px">
        <label>${esc(s.lblPaper)}</label>
        <select id="in-paper">
          <option value="a4" ${d.paperFormat === 'a4' ? 'selected' : ''}>A4 (210 × 297 mm)</option>
          <option value="letter" ${d.paperFormat === 'letter' ? 'selected' : ''}>US Letter (8.5 × 11 in)</option>
        </select>
      </div>
    </section>

    <section class="card">
      <div class="card-title">
        <span>${esc(s.sectionClient)}</span>
        <button id="btn-pick-client" class="btn btn-outline btn-sm" type="button">${esc(s.btnPickClient)}</button>
      </div>
      <div class="grid-2 responsive">
        <div class="field">
          <label>${esc(s.lblClientName)}</label>
          <input id="in-client-name" type="text" value="${esc(d.clientName)}" />
        </div>
        <div class="field">
          <label>${esc(s.lblClientContact)}</label>
          <input id="in-client-contact" type="text" value="${esc(d.clientContact)}" />
        </div>
      </div>
      <div class="field" style="margin-top:8px">
        <label>${esc(s.lblClientAddress)}</label>
        <input id="in-client-address" type="text" value="${esc(d.clientAddress)}" />
      </div>
    </section>

    <section class="card">
      <div class="card-title">
        <span>${esc(s.sectionItems)} (${d.items.length})</span>
        <button id="btn-pick-catalog" class="btn btn-outline btn-sm" type="button">${esc(s.btnAddFromCatalog)}</button>
      </div>
      <div id="items-list">${itemsHtml}</div>
      <button id="btn-add-item" class="btn btn-outline" style="width:100%" type="button">${esc(s.btnAddItem)}</button>
    </section>

    <section class="card">
      <div class="card-title"><span>${esc(s.sectionAdjustments)}</span></div>
      <div class="grid-2">
        <div class="field">
          <label>${esc(s.lblDiscount)} (${d.discountMode === 'percent' ? s.discPercent : cur})</label>
          <input id="in-discount-val" type="number" step="0.5" min="0" value="${d.discountValue}" />
        </div>
        <div class="field">
          <label>&nbsp;</label>
          <select id="in-discount-mode">
            <option value="percent" ${d.discountMode === 'percent' ? 'selected' : ''}>${esc(s.discPercent)}</option>
            <option value="flat" ${d.discountMode === 'flat' ? 'selected' : ''}>${esc(s.discFlat)}</option>
          </select>
        </div>
        <div class="field">
          <label>${esc(s.lblTaxRate)}</label>
          <input id="in-tax-rate" type="number" step="0.25" min="0" value="${d.taxRate}" />
        </div>
        <div class="field">
          <label>${esc(s.lblShipping)}</label>
          <input id="in-shipping" type="number" step="1" min="0" value="${d.shippingFee}" />
        </div>
        <div class="field">
          <label>${esc(s.lblPaid)}</label>
          <input id="in-paid" type="number" step="1" min="0" value="${d.amountPaid}" />
        </div>
      </div>
      <div class="field" style="margin-top:8px">
        <label>${esc(s.lblNotes)}</label>
        <textarea id="in-notes">${esc(d.notes)}</textarea>
      </div>
    </section>

    <section class="card">
      <div class="totals-box">
        <div class="totals-line"><span>${esc(s.lblSubtotal)}</span><span id="live-subtotal">${esc(formatMoney(totals.subtotal, cur))}</span></div>
        <div class="totals-line"><span>${esc(s.lblTaxAmount)} (${d.taxRate}%)</span><span id="live-tax">${esc(formatMoney(totals.taxAmount, cur))}</span></div>
        <div class="totals-line grand"><span>${esc(s.lblGrandTotal)}</span><span id="live-total">${esc(formatMoney(totals.grandTotal, cur))}</span></div>
        <div class="totals-line due"><span>${esc(s.lblBalanceDue)}</span><span id="live-due">${esc(formatMoney(totals.balanceDue, cur))}</span></div>
      </div>
      <div class="btn-row" style="margin-top:10px">
        <button id="btn-save-ledger" class="btn btn-outline" style="flex:1" type="button">${esc(s.btnSaveLedger)}</button>
        <button id="btn-go-preview" class="btn btn-primary" style="flex:1" type="button">${esc(s.btnGoPreview)}</button>
      </div>
      <div class="btn-row" style="margin-top:8px">
        ${d.kind === 'estimate' ? `<button id="btn-convert-invoice" class="btn btn-emerald" style="flex:1" type="button">${esc(s.btnConvertInvoice)}</button>` : ''}
        ${d.kind !== 'receipt' ? `<button id="btn-convert-receipt" class="btn btn-navy" style="flex:1" type="button">${esc(s.btnConvertReceipt)}</button>` : ''}
      </div>
    </section>
  `;
}

function renderPreviewTab(): string {
  const s = t();
  const d = state.currentDoc;
  const rem = Math.max(0, FREE_EXPORT_LIMIT - state.freeExportsUsed);

  const themes: Array<{ id: TemplateThemeId; label: string }> = [
    { id: 'navy', label: s.themeNavy },
    { id: 'emerald', label: s.themeEmerald },
    { id: 'slate', label: s.themeSlate },
    { id: 'amber', label: s.themeAmber }
  ];

  const stamps: Array<{ id: StampId; label: string }> = [
    { id: 'none', label: s.stampNone },
    { id: 'paid', label: s.stampPaid },
    { id: 'approved', label: s.stampApproved },
    { id: 'overdue', label: s.stampOverdue }
  ];

  return `
    <section class="card">
      <div class="card-title"><span>${esc(s.sectionThemes)}</span></div>
      <div class="chip-row">
        ${themes
          .map(
            (th) =>
              `<button class="chip-btn ${d.theme === th.id ? 'active' : ''}" data-theme="${th.id}" type="button">${esc(th.label)}</button>`
          )
          .join('')}
      </div>
      <div class="card-title" style="margin-top:12px"><span>${esc(s.sectionStamps)}</span></div>
      <div class="chip-row">
        ${stamps
          .map(
            (st) =>
              `<button class="chip-btn ${d.stamp === st.id ? 'active' : ''}" data-stamp="${st.id}" type="button">${esc(st.label)}${st.id !== 'none' && !state.isPro ? ' 🔒' : ''}</button>`
          )
          .join('')}
      </div>
    </section>

    <section class="card">
      <div id="preview-pages-wrap" class="preview-frame">
        ${previewImages.map((src, i) => `<img class="preview-page-img" src="${src}" alt="Page ${i + 1}" />`).join('')}
      </div>
      <div class="btn-row" style="margin-top:12px">
        <button id="btn-export-pdf" class="btn btn-primary" style="flex:2" type="button">
          ${esc(state.isPro ? s.btnExportPdfPro : s.btnExportPdfFree)}
        </button>
        <button id="btn-export-jpg" class="btn btn-outline" style="flex:1" type="button">${esc(s.btnExportJpg)}</button>
      </div>
      ${!state.isPro ? `<p class="hint-text">${esc(s.freeQuotaHint.replace('{n}', String(rem)))}</p>` : ''}
    </section>

    <section class="card">
      <div class="card-title"><span>${esc(s.sectionSign)}</span></div>
      <div class="field" style="margin-bottom:8px">
        <label>${esc(s.lblSignerName)}</label>
        <input id="in-signer-name" type="text" value="${esc(d.signerName)}" />
      </div>
      <div class="sig-pad-wrap">
        <canvas id="sig-canvas" width="600" height="150"></canvas>
      </div>
      <div class="btn-row" style="margin-top:10px">
        <button id="btn-clear-sig" class="btn btn-outline btn-sm" type="button">${esc(s.btnClearSig)}</button>
        <button id="btn-demo-sig" class="btn btn-outline btn-sm" type="button">${esc(s.btnDemoSig)}</button>
        <button id="btn-apply-sig" class="btn btn-navy btn-sm" style="margin-left:auto" type="button">${esc(s.btnApplySig)}</button>
      </div>
    </section>
  `;
}

function renderLedgerTab(): string {
  const s = t();
  const baseCur = state.currentDoc.currency;
  let paidSum = 0;
  let dueSum = 0;
  for (const doc of state.savedDocs) {
    const tt = calculateDocTotals(doc);
    paidSum += tt.effectivePaid;
    dueSum += tt.balanceDue;
  }

  const listHtml =
    state.savedDocs.length === 0
      ? `<p class="hint-text">${esc(s.ledgerEmpty)}</p>`
      : state.savedDocs
          .map((doc) => {
            const tt = calculateDocTotals(doc);
            const pillCls = doc.status === 'paid' ? 'paid' : doc.status === 'quote' ? 'quote' : 'unpaid';
            return `
              <div class="ledger-card">
                <div class="ledger-top">
                  <div>
                    <strong>${esc(doc.docNumber)}</strong> · ${esc(doc.clientName || '-')}
                    <div class="hint-text">${esc(doc.issueDate)} · ${esc(doc.dueTerms)}</div>
                  </div>
                  <div style="text-align:right">
                    <span class="status-pill ${pillCls}">${esc(doc.status)}</span>
                    <div style="font-weight:800;margin-top:4px">${esc(formatMoney(tt.grandTotal, doc.currency))}</div>
                  </div>
                </div>
                <div class="btn-row">
                  <button class="btn btn-outline btn-sm btn-load-doc" data-doc-id="${esc(doc.id)}" type="button">${esc(s.btnLoadDoc)}</button>
                  ${doc.status !== 'paid' ? `<button class="btn btn-emerald btn-sm btn-mark-paid" data-doc-id="${esc(doc.id)}" type="button">${esc(s.btnMarkPaid)}</button>` : ''}
                  <button class="btn-danger-sm btn-del-doc" data-doc-id="${esc(doc.id)}" style="margin-left:auto" type="button">${esc(s.btnDeleteDoc)}</button>
                </div>
              </div>
            `;
          })
          .join('');

  return `
    <section class="card">
      <div class="card-title">
        <span>${esc(s.sectionLedgerSummary)}</span>
        <button id="btn-export-csv" class="btn btn-navy btn-sm" type="button">${esc(s.btnExportCsv)}${!state.isPro ? ' 🔒' : ''}</button>
      </div>
      <div class="stat-grid">
        <div class="stat-tile">
          <div class="lbl">${esc(s.lblPaidTotal)}</div>
          <div class="val">${esc(formatMoney(paidSum, baseCur))}</div>
        </div>
        <div class="stat-tile">
          <div class="lbl">${esc(s.lblOutstandingTotal)}</div>
          <div class="val">${esc(formatMoney(dueSum, baseCur))}</div>
        </div>
        <div class="stat-tile">
          <div class="lbl">${esc(s.lblDocCount)}</div>
          <div class="val">${state.savedDocs.length}</div>
        </div>
      </div>
    </section>

    <section class="card">
      ${listHtml}
    </section>
  `;
}

function renderCatalogTab(): string {
  const s = t();
  const b = state.business;
  const cur = state.currentDoc.currency;

  return `
    <section class="card">
      <div class="card-title"><span>${esc(s.sectionBusiness)}</span></div>
      <div class="grid-2 responsive">
        <div class="field">
          <label>${esc(s.lblBizName)}</label>
          <input id="in-biz-name" type="text" value="${esc(b.name)}" />
        </div>
        <div class="field">
          <label>${esc(s.lblBizContact)}</label>
          <input id="in-biz-contact" type="text" value="${esc(b.contact)}" />
        </div>
      </div>
      <div class="grid-2 responsive" style="margin-top:8px">
        <div class="field">
          <label>${esc(s.lblBizAddress)}</label>
          <input id="in-biz-address" type="text" value="${esc(b.address)}" />
        </div>
        <div class="field">
          <label>${esc(s.lblBizTaxId)}</label>
          <input id="in-biz-taxid" type="text" value="${esc(b.taxId)}" />
        </div>
      </div>
      <div class="field" style="margin-top:8px">
        <label>${esc(s.lblBizPayNote)}</label>
        <textarea id="in-biz-paynote">${esc(b.paymentNote)}</textarea>
      </div>
      <div class="btn-row" style="margin-top:10px">
        <label class="btn btn-outline btn-sm" style="cursor:pointer">
          ${esc(s.btnUploadLogo)}
          <input id="in-logo-file" type="file" accept="image/*" hidden />
        </label>
        ${b.logoDataUrl ? `<button id="btn-clear-logo" class="btn btn-outline btn-sm" type="button">${esc(s.btnClearLogo)}</button>` : ''}
        <button id="btn-save-biz" class="btn btn-primary btn-sm" style="margin-left:auto" type="button">${esc(s.btnSaveBiz)}</button>
      </div>
    </section>

    <section class="card">
      <div class="card-title">
        <span>${esc(s.sectionSavedClients)} (${state.clients.length})</span>
        <button id="btn-save-current-client" class="btn btn-outline btn-sm" type="button">${esc(s.btnAddClient)}</button>
      </div>
      ${state.clients
        .map(
          (cl) => `
        <div class="ledger-card">
          <div class="ledger-top">
            <div>
              <strong>${esc(cl.name)}</strong>
              <div class="hint-text">${esc(cl.contact)} · ${esc(cl.address)}</div>
            </div>
            <button class="btn-danger-sm btn-del-client" data-id="${esc(cl.id)}" type="button">✕</button>
          </div>
        </div>`
        )
        .join('')}
    </section>

    <section class="card">
      <div class="card-title">
        <span>${esc(s.sectionSavedItems)} (${state.catalogItems.length})</span>
        <button id="btn-add-catalog-item" class="btn btn-outline btn-sm" type="button">${esc(s.btnAddCatalogItem)}</button>
      </div>
      ${state.catalogItems
        .map(
          (ci) => `
        <div class="ledger-card">
          <div class="ledger-top">
            <div>
              <strong>${esc(ci.name)}</strong>
              <div class="hint-text">${esc(formatMoney(ci.unitPrice, cur))}</div>
            </div>
            <button class="btn-danger-sm btn-del-cat" data-id="${esc(ci.id)}" type="button">✕</button>
          </div>
        </div>`
        )
        .join('')}
    </section>
  `;
}

function renderPaywallModal(): string {
  if (!showPaywall) return '';
  const s = t();
  return `
    <div id="paywall-modal" class="modal-backdrop">
      <div class="sheet-panel">
        <h2>${esc(s.paywallTitle)}</h2>
        <p class="sub">${esc(s.paywallSub)}</p>
        <ul class="feat-list">
          <li>✓ ${esc(s.paywallFeat1)}</li>
          <li>✓ ${esc(s.paywallFeat2)}</li>
          <li>✓ ${esc(s.paywallFeat3)}</li>
          <li>✓ ${esc(s.paywallFeat4)}</li>
        </ul>
        <button id="btn-buy-pro" class="btn btn-primary" style="width:100%" type="button">
          ${esc(s.paywallBtnBuy.replace('{price}', proPriceDisplay))}
        </button>
        <div class="btn-row" style="margin-top:10px">
          <button id="btn-restore-pro" class="btn btn-outline" style="flex:1" type="button">${esc(s.paywallBtnRestore)}</button>
          <button id="btn-close-modal" class="btn btn-outline" style="flex:1" type="button">${esc(s.paywallClose)}</button>
        </div>
      </div>
    </div>
  `;
}

function renderPickerModal(): string {
  if (!pickerMode) return '';
  const s = t();
  const cur = state.currentDoc.currency;
  const rows =
    pickerMode === 'client'
      ? state.clients
          .map(
            (cl) => `
          <button class="btn btn-outline btn-choose-client" data-id="${esc(cl.id)}" style="width:100%;justify-content:flex-start;margin-bottom:8px" type="button">
            ${esc(cl.name)} — ${esc(cl.contact)}
          </button>`
          )
          .join('')
      : state.catalogItems
          .map(
            (ci) => `
          <button class="btn btn-outline btn-choose-cat" data-id="${esc(ci.id)}" style="width:100%;justify-content:space-between;margin-bottom:8px" type="button">
            <span>${esc(ci.name)}</span>
            <strong>${esc(formatMoney(ci.unitPrice, cur))}</strong>
          </button>`
          )
          .join('');

  return `
    <div id="picker-modal" class="modal-backdrop">
      <div class="sheet-panel">
        <h2>${esc(pickerMode === 'client' ? s.btnPickClient : s.btnAddFromCatalog)}</h2>
        <div style="max-height:52vh;overflow:auto;margin-top:10px">${rows}</div>
        <button id="btn-close-picker" class="btn btn-outline" style="width:100%;margin-top:10px" type="button">${esc(s.paywallClose)}</button>
      </div>
    </div>
  `;
}

function wireSignatureCanvas(): void {
  const canvas = document.querySelector('#sig-canvas') as HTMLCanvasElement | null;
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#0f172a';

  if (state.currentDoc.clientSigDataUrl) {
    const img = new Image();
    img.onload = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    };
    img.src = state.currentDoc.clientSigDataUrl;
  }

  let drawing = false;
  const pt = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) * canvas.width) / Math.max(1, r.width),
      y: ((e.clientY - r.top) * canvas.height) / Math.max(1, r.height)
    };
  };

  canvas.addEventListener('pointerdown', (e) => {
    drawing = true;
    const p = pt(e);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drawing) return;
    const p = pt(e);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  });
  const endDraw = () => {
    drawing = false;
  };
  canvas.addEventListener('pointerup', endDraw);
  canvas.addEventListener('pointercancel', endDraw);

  document.querySelector('#btn-clear-sig')?.addEventListener('click', () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    state.currentDoc.clientSigDataUrl = '';
    persist();
    void refreshPreviewImages();
  });

  document.querySelector('#btn-demo-sig')?.addEventListener('click', () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.beginPath();
    ctx.moveTo(48, 98);
    ctx.bezierCurveTo(95, 28, 128, 118, 185, 76);
    ctx.bezierCurveTo(232, 40, 260, 110, 326, 72);
    ctx.bezierCurveTo(378, 42, 428, 102, 512, 68);
    ctx.stroke();
    state.currentDoc.clientSigDataUrl = canvas.toDataURL('image/png');
    persist();
    void refreshPreviewImages();
  });

  document.querySelector('#btn-apply-sig')?.addEventListener('click', () => {
    state.currentDoc.clientSigDataUrl = canvas.toDataURL('image/png');
    persist();
    void refreshPreviewImages();
    showToast(t().toastSigApplied);
  });
}

function attachEvents(): void {
  document.querySelector('#btn-lang')?.addEventListener('click', cycleLang);
  document.querySelector('#btn-open-pro')?.addEventListener('click', () => {
    showPaywall = true;
    renderApp();
  });

  document.querySelectorAll<HTMLElement>('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.tab as TabId;
      if (tab) setTab(tab);
    });
  });

  // Builder inputs
  document.querySelectorAll<HTMLElement>('[data-kind]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const kind = btn.dataset.kind as DocKind;
      state.currentDoc.kind = kind;
      if (kind === 'receipt') {
        state.currentDoc.status = 'paid';
      } else if (kind === 'estimate') {
        state.currentDoc.status = 'quote';
      } else {
        state.currentDoc.status = 'unpaid';
      }
      const pfx = prefixForKind(kind);
      state.currentDoc.docNumber = state.currentDoc.docNumber.replace(/^(INV|EST|REC)/, pfx);
      persist();
      renderApp();
    });
  });

  document.querySelector('#btn-new-doc')?.addEventListener('click', () => {
    const seq = state.savedDocs.length + 2;
    state.currentDoc = {
      ...state.currentDoc,
      id: `doc_${Date.now()}`,
      docNumber: nextDocNumber(state.currentDoc.kind, seq),
      issueDate: new Date().toISOString().slice(0, 10),
      clientSigDataUrl: '',
      amountPaid: 0,
      status: state.currentDoc.kind === 'receipt' ? 'paid' : state.currentDoc.kind === 'estimate' ? 'quote' : 'unpaid',
      items: [{ id: `li_${Date.now()}`, description: 'Service / Consultation', qty: 1, unitPrice: 120, taxable: true }],
      updatedAt: new Date().toISOString()
    };
    persist();
    renderApp();
  });

  const bindText = (sel: string, apply: (v: string) => void) => {
    document.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(sel)?.addEventListener('input', (e) => {
      apply((e.target as HTMLInputElement).value);
      persist();
      updateLiveTotalsUi();
    });
  };

  bindText('#in-doc-no', (v) => {
    state.currentDoc.docNumber = v;
  });
  bindText('#in-issue-date', (v) => {
    state.currentDoc.issueDate = v;
  });
  bindText('#in-due-terms', (v) => {
    state.currentDoc.dueTerms = v;
  });
  document.querySelector('#in-currency')?.addEventListener('change', (e) => {
    state.currentDoc.currency = (e.target as HTMLSelectElement).value as CurrencyCode;
    persist();
    renderApp();
  });
  document.querySelector('#in-paper')?.addEventListener('change', (e) => {
    state.currentDoc.paperFormat = (e.target as HTMLSelectElement).value as PaperFormatId;
    persist();
  });
  bindText('#in-client-name', (v) => {
    state.currentDoc.clientName = v;
  });
  bindText('#in-client-contact', (v) => {
    state.currentDoc.clientContact = v;
  });
  bindText('#in-client-address', (v) => {
    state.currentDoc.clientAddress = v;
  });
  bindText('#in-discount-val', (v) => {
    state.currentDoc.discountValue = Math.max(0, Number(v) || 0);
  });
  document.querySelector('#in-discount-mode')?.addEventListener('change', (e) => {
    state.currentDoc.discountMode = (e.target as HTMLSelectElement).value as 'percent' | 'flat';
    persist();
    renderApp();
  });
  bindText('#in-tax-rate', (v) => {
    state.currentDoc.taxRate = Math.max(0, Math.min(100, Number(v) || 0));
  });
  bindText('#in-shipping', (v) => {
    state.currentDoc.shippingFee = Math.max(0, Number(v) || 0);
  });
  bindText('#in-paid', (v) => {
    state.currentDoc.amountPaid = Math.max(0, Number(v) || 0);
  });
  bindText('#in-notes', (v) => {
    state.currentDoc.notes = v;
  });

  document.querySelectorAll<HTMLInputElement>('.in-item-desc').forEach((el) => {
    el.addEventListener('input', () => {
      const i = Number(el.dataset.idx);
      if (state.currentDoc.items[i]) {
        state.currentDoc.items[i].description = el.value;
        persist();
      }
    });
  });
  document.querySelectorAll<HTMLInputElement>('.in-item-qty').forEach((el) => {
    el.addEventListener('input', () => {
      const i = Number(el.dataset.idx);
      if (state.currentDoc.items[i]) {
        state.currentDoc.items[i].qty = Math.max(0, Number(el.value) || 0);
        persist();
        updateLiveTotalsUi();
      }
    });
  });
  document.querySelectorAll<HTMLInputElement>('.in-item-rate').forEach((el) => {
    el.addEventListener('input', () => {
      const i = Number(el.dataset.idx);
      if (state.currentDoc.items[i]) {
        state.currentDoc.items[i].unitPrice = Math.max(0, Number(el.value) || 0);
        persist();
        updateLiveTotalsUi();
      }
    });
  });
  document.querySelectorAll<HTMLInputElement>('.in-item-taxable').forEach((el) => {
    el.addEventListener('change', () => {
      const i = Number(el.dataset.idx);
      if (state.currentDoc.items[i]) {
        state.currentDoc.items[i].taxable = el.checked;
        persist();
        updateLiveTotalsUi();
      }
    });
  });
  document.querySelectorAll<HTMLElement>('.btn-del-item').forEach((el) => {
    el.addEventListener('click', () => {
      const i = Number(el.dataset.idx);
      if (state.currentDoc.items.length > 1) {
        state.currentDoc.items.splice(i, 1);
        persist();
        renderApp();
      }
    });
  });
  document.querySelector('#btn-add-item')?.addEventListener('click', () => {
    state.currentDoc.items.push({
      id: `li_${Date.now()}`,
      description: 'Additional Line Item',
      qty: 1,
      unitPrice: 50,
      taxable: true
    });
    persist();
    renderApp();
  });

  document.querySelector('#btn-pick-client')?.addEventListener('click', () => {
    pickerMode = 'client';
    renderApp();
  });
  document.querySelector('#btn-pick-catalog')?.addEventListener('click', () => {
    pickerMode = 'catalog';
    renderApp();
  });

  document.querySelector('#btn-save-ledger')?.addEventListener('click', () => {
    if (upsertDocInLedger(state.currentDoc, true)) {
      persist();
      showToast(t().toastSavedLedger);
    }
  });
  document.querySelector('#btn-go-preview')?.addEventListener('click', () => setTab('preview'));
  document.querySelector('#btn-convert-invoice')?.addEventListener('click', () => {
    state.currentDoc = convertDocKind(state.currentDoc, 'invoice', state.savedDocs.length + 2);
    persist();
    renderApp();
    showToast(t().toastConverted.replace('{docNo}', state.currentDoc.docNumber));
  });
  document.querySelector('#btn-convert-receipt')?.addEventListener('click', () => {
    state.currentDoc = convertDocKind(state.currentDoc, 'receipt', state.savedDocs.length + 2);
    persist();
    renderApp();
    showToast(t().toastConverted.replace('{docNo}', state.currentDoc.docNumber));
  });

  // Preview & Sign tab
  document.querySelectorAll<HTMLElement>('[data-theme]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const th = btn.dataset.theme as TemplateThemeId;
      state.currentDoc.theme = th;
      persist();
      renderApp();
    });
  });
  document.querySelectorAll<HTMLElement>('[data-stamp]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const st = btn.dataset.stamp as StampId;
      state.currentDoc.stamp = st;
      persist();
      renderApp();
    });
  });
  bindText('#in-signer-name', (v) => {
    state.currentDoc.signerName = v;
  });
  document.querySelector('#btn-export-pdf')?.addEventListener('click', () => {
    void handleExportPdf();
  });
  document.querySelector('#btn-export-jpg')?.addEventListener('click', () => {
    void handleExportImage();
  });
  wireSignatureCanvas();

  // Ledger tab
  document.querySelector('#btn-export-csv')?.addEventListener('click', () => {
    void handleExportCsv();
  });
  document.querySelectorAll<HTMLElement>('.btn-load-doc').forEach((btn) => {
    btn.addEventListener('click', () => {
      const found = state.savedDocs.find((d) => d.id === btn.dataset.docId);
      if (found) {
        state.currentDoc = JSON.parse(JSON.stringify(found)) as BillDocument;
        setTab('builder');
      }
    });
  });
  document.querySelectorAll<HTMLElement>('.btn-mark-paid').forEach((btn) => {
    btn.addEventListener('click', () => {
      const found = state.savedDocs.find((d) => d.id === btn.dataset.docId);
      if (found) {
        const tot = calculateDocTotals(found);
        found.status = 'paid';
        found.kind = 'receipt';
        found.stamp = 'paid';
        found.amountPaid = tot.grandTotal;
        persist();
        renderApp();
      }
    });
  });
  document.querySelectorAll<HTMLElement>('.btn-del-doc').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.savedDocs = state.savedDocs.filter((d) => d.id !== btn.dataset.docId);
      persist();
      renderApp();
    });
  });

  // Business & Catalog tab
  document.querySelector('#btn-save-biz')?.addEventListener('click', () => {
    state.business.name = (document.querySelector('#in-biz-name') as HTMLInputElement)?.value || '';
    state.business.contact = (document.querySelector('#in-biz-contact') as HTMLInputElement)?.value || '';
    state.business.address = (document.querySelector('#in-biz-address') as HTMLInputElement)?.value || '';
    state.business.taxId = (document.querySelector('#in-biz-taxid') as HTMLInputElement)?.value || '';
    state.business.paymentNote = (document.querySelector('#in-biz-paynote') as HTMLTextAreaElement)?.value || '';
    persist();
    showToast(t().toastBizSaved);
  });
  document.querySelector('#in-logo-file')?.addEventListener('change', (e) => {
    if (!state.isPro) {
      showPaywall = true;
      renderApp();
      return;
    }
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        state.business.logoDataUrl = reader.result;
        persist();
        renderApp();
      }
    };
    reader.readAsDataURL(file);
  });
  document.querySelector('#btn-clear-logo')?.addEventListener('click', () => {
    state.business.logoDataUrl = '';
    persist();
    renderApp();
  });
  document.querySelector('#btn-save-current-client')?.addEventListener('click', () => {
    if (!state.isPro && state.clients.length >= FREE_CLIENT_LIMIT) {
      showPaywall = true;
      renderApp();
      return;
    }
    const name = state.currentDoc.clientName.trim();
    if (!name) return;
    state.clients.unshift({
      id: `cl_${Date.now()}`,
      name,
      contact: state.currentDoc.clientContact,
      address: state.currentDoc.clientAddress
    });
    persist();
    renderApp();
  });
  document.querySelectorAll<HTMLElement>('.btn-del-client').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.clients = state.clients.filter((c) => c.id !== btn.dataset.id);
      persist();
      renderApp();
    });
  });
  document.querySelector('#btn-add-catalog-item')?.addEventListener('click', () => {
    if (!state.isPro && state.catalogItems.length >= FREE_CATALOG_LIMIT) {
      showPaywall = true;
      renderApp();
      return;
    }
    const first = state.currentDoc.items[0];
    state.catalogItems.unshift({
      id: `cat_${Date.now()}`,
      name: first?.description || 'Service Package',
      unitPrice: first?.unitPrice || 100,
      taxable: first?.taxable ?? true
    });
    persist();
    renderApp();
  });
  document.querySelectorAll<HTMLElement>('.btn-del-cat').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.catalogItems = state.catalogItems.filter((c) => c.id !== btn.dataset.id);
      persist();
      renderApp();
    });
  });

  // Modals
  document.querySelector('#btn-close-modal')?.addEventListener('click', () => {
    showPaywall = false;
    renderApp();
  });
  document.querySelector('#btn-buy-pro')?.addEventListener('click', async () => {
    const res = await buyPro();
    if (res.status === 'purchased') {
      state.isPro = true;
      showPaywall = false;
      persist();
      renderApp();
      showToast(t().toastProUnlocked);
    } else if (res.error) {
      showToast(res.error);
    }
  });
  document.querySelector('#btn-restore-pro')?.addEventListener('click', async () => {
    const res = await restorePro();
    if (res.restored) {
      state.isPro = true;
      showPaywall = false;
      persist();
      renderApp();
      showToast(t().toastProUnlocked);
    } else {
      showToast(res.error || t().toastNoRestore);
    }
  });

  document.querySelector('#btn-close-picker')?.addEventListener('click', () => {
    pickerMode = null;
    renderApp();
  });
  document.querySelectorAll<HTMLElement>('.btn-choose-client').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cl = state.clients.find((c) => c.id === btn.dataset.id);
      if (cl) {
        state.currentDoc.clientName = cl.name;
        state.currentDoc.clientContact = cl.contact;
        state.currentDoc.clientAddress = cl.address;
      }
      pickerMode = null;
      persist();
      renderApp();
    });
  });
  document.querySelectorAll<HTMLElement>('.btn-choose-cat').forEach((btn) => {
    btn.addEventListener('click', () => {
      const ci = state.catalogItems.find((c) => c.id === btn.dataset.id);
      if (ci) {
        state.currentDoc.items.push({
          id: `li_${Date.now()}`,
          description: ci.name,
          qty: 1,
          unitPrice: ci.unitPrice,
          taxable: ci.taxable
        });
      }
      pickerMode = null;
      persist();
      renderApp();
    });
  });
}

function renderApp(): void {
  const root = document.querySelector('#app');
  if (!root) return;
  const s = t();

  let bodyHtml = '';
  if (state.activeTab === 'builder') bodyHtml = renderBuilderTab();
  else if (state.activeTab === 'preview') bodyHtml = renderPreviewTab();
  else if (state.activeTab === 'ledger') bodyHtml = renderLedgerTab();
  else bodyHtml = renderCatalogTab();

  root.innerHTML = `
    <div class="app-shell">
      ${renderTopBar()}
      <main class="main-content">
        ${bodyHtml}
      </main>
      <nav class="tab-bar">
        <button id="tab-builder" class="tab-btn ${state.activeTab === 'builder' ? 'active' : ''}" data-tab="builder" type="button">
          <span class="tab-icon">📝</span><span>${esc(s.tabBuilder)}</span>
        </button>
        <button id="tab-preview" class="tab-btn ${state.activeTab === 'preview' ? 'active' : ''}" data-tab="preview" type="button">
          <span class="tab-icon">📄</span><span>${esc(s.tabPreview)}</span>
        </button>
        <button id="tab-ledger" class="tab-btn ${state.activeTab === 'ledger' ? 'active' : ''}" data-tab="ledger" type="button">
          <span class="tab-icon">📊</span><span>${esc(s.tabLedger)}</span>
        </button>
        <button id="tab-catalog" class="tab-btn ${state.activeTab === 'catalog' ? 'active' : ''}" data-tab="catalog" type="button">
          <span class="tab-icon">🏢</span><span>${esc(s.tabCatalog)}</span>
        </button>
      </nav>
      ${renderPaywallModal()}
      ${renderPickerModal()}
      <div id="toast-box" class="toast" ${toastMsg ? '' : 'hidden'}>${esc(toastMsg)}</div>
    </div>
  `;

  attachEvents();
  if (state.activeTab === 'preview') {
    void refreshPreviewImages();
  }
}

async function boot(): Promise<void> {
  state = await loadState();

  if (import.meta.env.VITE_QA_BUILD === '1' && typeof window !== 'undefined') {
    const q = new URLSearchParams(window.location.search);
    const ql = q.get('lang');
    if (ql === 'en' || ql === 'zh-Hans' || ql === 'zh-Hant') state.lang = ql;
    if (q.get('pro') === '1') state.isPro = true;
    const shot = q.get('shot');
    if (shot === 'builder') state.activeTab = 'builder';
    else if (shot === 'preview' || shot === 'sign') {
      state.activeTab = 'preview';
      state.currentDoc.stamp = 'paid';
      state.currentDoc.theme = 'emerald';
    } else if (shot === 'ledger') state.activeTab = 'ledger';
    else if (shot === 'pro') {
      state.isPro = false;
      state.activeTab = 'preview';
      showPaywall = true;
    }
  }

  if (isNativeIos()) {
    void StatusBar.setStyle({ style: Style.Light }).catch(() => {});
    const entitled = await checkProEntitlement();
    if (entitled) state.isPro = true;
    listenEntitlementUpdates((isPro) => {
      state.isPro = isPro;
      persist();
      renderApp();
    });
    void CapApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive) {
        void checkProEntitlement().then((ok) => {
          if (ok && !state.isPro) {
            state.isPro = true;
            persist();
            renderApp();
          }
        });
      }
    }).catch(() => {});
  }

  const prod = await fetchProProduct();
  if (prod.displayPrice) proPriceDisplay = prod.displayPrice;

  renderApp();
}

void boot();
