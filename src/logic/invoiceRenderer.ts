import type { AppLang, BillDocument, BusinessProfile, DocKind, StampId } from '../types.ts';
import {
  TEMPLATE_THEMES,
  calculateDocTotals,
  calculateItemsPageSlices,
  formatMoney,
  roundMoney
} from './calcEngine.ts';
import type { PdfImagePage } from './pdfEncoder.ts';

function docHeading(kind: DocKind, lang: AppLang): string {
  if (lang === 'zh-Hans') {
    if (kind === 'estimate') return '报价单 ESTIMATE';
    if (kind === 'receipt') return '已付收据 RECEIPT';
    return '电子账单 INVOICE';
  }
  if (lang === 'zh-Hant') {
    if (kind === 'estimate') return '報價單 ESTIMATE';
    if (kind === 'receipt') return '收據 RECEIPT';
    return '電子帳單 INVOICE';
  }
  if (kind === 'estimate') return 'ESTIMATE';
  if (kind === 'receipt') return 'PAID RECEIPT';
  return 'INVOICE';
}

function stampLabel(stamp: StampId, lang: AppLang): { text: string; color: string } | null {
  if (stamp === 'none') return null;
  if (stamp === 'paid') {
    return { text: lang === 'zh-Hans' ? '已付清 PAID' : lang === 'zh-Hant' ? '已付清 PAID' : 'PAID', color: '#059669' };
  }
  if (stamp === 'approved') {
    return { text: lang === 'zh-Hans' ? '已核准 APPROVED' : lang === 'zh-Hant' ? '已核准 APPROVED' : 'APPROVED', color: '#1d4ed8' };
  }
  return { text: lang === 'zh-Hans' ? '待付款 OVERDUE' : lang === 'zh-Hant' ? '逾期未付 OVERDUE' : 'OVERDUE', color: '#dc2626' };
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const clean = (text || '').trim();
  if (!clean) return [];
  const paragraphs = clean.split(/\r?\n/);
  const lines: string[] = [];
  for (const para of paragraphs) {
    const hasSpace = para.includes(' ');
    if (hasSpace) {
      let current = '';
      for (const word of para.split(/\s+/)) {
        const candidate = current ? `${current} ${word}` : word;
        if (ctx.measureText(candidate).width > maxW && current) {
          lines.push(current);
          current = word;
        } else {
          current = candidate;
        }
      }
      if (current) lines.push(current);
    } else {
      let current = '';
      for (const ch of para) {
        const candidate = current + ch;
        if (ctx.measureText(candidate).width > maxW && current) {
          lines.push(current);
          current = ch;
        } else {
          current = candidate;
        }
      }
      if (current) lines.push(current);
    }
  }
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function loadImg(src: string): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function labels(lang: AppLang) {
  if (lang === 'zh-Hans') {
    return {
      docNo: '单据编号',
      date: '开具日期',
      terms: '付款条款',
      from: '开具方 FROM',
      billTo: '客户抬头 BILL TO',
      item: '项目与服务明细',
      qty: '数量',
      rate: '单价',
      amount: '金额',
      subtotal: '项目小计',
      discount: '折扣减免',
      tax: '税费',
      shipping: '运费/材料费',
      total: '合计总额',
      paid: '已付金额',
      due: '应付结余',
      notes: '备注与收款说明',
      merchantSig: '开具方签章',
      clientSig: '客户确认签字',
      page: '第',
      of: '页 / 共'
    };
  }
  if (lang === 'zh-Hant') {
    return {
      docNo: '單據編號',
      date: '開立日期',
      terms: '付款條款',
      from: '開立商戶 FROM',
      billTo: '客戶抬頭 BILL TO',
      item: '項目與服務明細',
      qty: '數量',
      rate: '單價',
      amount: '金額',
      subtotal: '項目小計',
      discount: '折扣減免',
      tax: '稅額',
      shipping: '運費/材料費',
      total: '總計金額',
      paid: '已付金額',
      due: '應付餘額',
      notes: '備註與匯款說明',
      merchantSig: '商戶簽章',
      clientSig: '客戶確認簽名',
      page: '第',
      of: '頁 / 共'
    };
  }
  return {
    docNo: 'NO.',
    date: 'DATE',
    terms: 'TERMS',
    from: 'FROM',
    billTo: 'BILL TO',
    item: 'ITEM / DESCRIPTION',
    qty: 'QTY',
    rate: 'RATE',
    amount: 'AMOUNT',
    subtotal: 'Subtotal',
    discount: 'Discount',
    tax: 'Tax',
    shipping: 'Shipping',
    total: 'Total',
    paid: 'Amount Paid',
    due: 'Balance Due',
    notes: 'NOTES & PAYMENT INSTRUCTIONS',
    merchantSig: 'Authorized Signature',
    clientSig: 'Client Approval Signature',
    page: 'Page',
    of: 'of'
  };
}

export async function renderInvoicePages(
  doc: BillDocument,
  business: BusinessProfile,
  lang: AppLang,
  widthPx = 1240
): Promise<PdfImagePage[]> {
  const heightPx = doc.paperFormat === 'letter' ? Math.round((widthPx * 11) / 8.5) : Math.round((widthPx * 297) / 210);
  const scale = widthPx / 1240;
  const theme = TEMPLATE_THEMES[doc.theme] || TEMPLATE_THEMES.navy;
  const totals = calculateDocTotals(doc);
  const L = labels(lang);
  const cur = doc.currency || 'USD';

  const [logoImg, merchantSigImg, clientSigImg] = await Promise.all([
    loadImg(business.logoDataUrl),
    loadImg(doc.merchantSigDataUrl),
    loadImg(doc.clientSigDataUrl)
  ]);

  const slices = calculateItemsPageSlices(doc.items.length, 10, 17);
  const pageCount = slices.length;
  const pages: PdfImagePage[] = [];

  for (let pIdx = 0; pIdx < pageCount; pIdx++) {
    const canvas = document.createElement('canvas');
    canvas.width = widthPx;
    canvas.height = heightPx;
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;

    ctx.save();
    ctx.scale(scale, scale);
    const W = 1240;
    const H = Math.round(heightPx / scale);

    // Paper background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    // Top accent strip
    ctx.fillStyle = theme.primary;
    ctx.fillRect(0, 0, W, 22);
    ctx.fillStyle = theme.accent;
    ctx.fillRect(0, 22, W, 6);

    const mx = 74;
    let y = 70;

    // Header: Logo/Monogram + Business Name on Left, Heading + Metadata on Right
    if (logoImg) {
      const box = 78;
      drawRoundedRect(ctx, mx, y, box, box, 12);
      ctx.save();
      ctx.clip();
      ctx.drawImage(logoImg, mx, y, box, box);
      ctx.restore();
    } else {
      drawRoundedRect(ctx, mx, y, 78, 78, 16);
      ctx.fillStyle = theme.primary;
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 34px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const initial = (business.name || 'B').trim().slice(0, 2).toUpperCase();
      ctx.fillText(initial, mx + 39, y + 40);
    }

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#0f172a';
    ctx.font = '800 30px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(business.name || 'Your Business Name', mx + 98, y + 28, 520);

    ctx.fillStyle = '#475569';
    ctx.font = '500 18px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    if (business.contact) ctx.fillText(business.contact, mx + 98, y + 54, 520);
    if (business.address) ctx.fillText(business.address, mx + 98, y + 78, 520);
    if (business.taxId) ctx.fillText(business.taxId, mx + 98, y + 102, 520);

    // Right side document type & numbers
    ctx.textAlign = 'right';
    ctx.fillStyle = theme.accent;
    ctx.font = '800 40px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(docHeading(doc.kind, lang), W - mx, y + 32, 460);

    ctx.fillStyle = '#334155';
    ctx.font = '600 18px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(`${L.docNo}: ${doc.docNumber}`, W - mx, y + 66);
    ctx.fillStyle = '#64748b';
    ctx.font = '500 17px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(`${L.date}: ${doc.issueDate}`, W - mx, y + 92);
    ctx.fillText(`${L.terms}: ${doc.dueTerms}`, W - mx, y + 118);

    y += 146;

    // First page FROM / BILL TO card
    if (pIdx === 0) {
      drawRoundedRect(ctx, mx, y, W - mx * 2, 134, 14);
      ctx.fillStyle = theme.softBg;
      ctx.fill();
      ctx.strokeStyle = theme.border;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.fillStyle = theme.accent;
      ctx.font = '700 15px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText(L.billTo, mx + 26, y + 30);
      ctx.fillStyle = '#0f172a';
      ctx.font = '700 24px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText(doc.clientName || 'Client Name', mx + 26, y + 62, 540);
      ctx.fillStyle = '#475569';
      ctx.font = '500 17px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      if (doc.clientContact) ctx.fillText(doc.clientContact, mx + 26, y + 88, 540);
      if (doc.clientAddress) ctx.fillText(doc.clientAddress, mx + 26, y + 114, 540);

      // Summary Balance pill on right
      const pillW = 310;
      const pillX = W - mx - pillW - 22;
      drawRoundedRect(ctx, pillX, y + 20, pillW, 94, 12);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = theme.border;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.textAlign = 'right';
      ctx.fillStyle = '#64748b';
      ctx.font = '700 15px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText(doc.kind === 'estimate' ? L.total : L.due, pillX + pillW - 20, y + 50);
      ctx.fillStyle = theme.primary;
      ctx.font = '800 32px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText(
        formatMoney(doc.kind === 'estimate' ? totals.grandTotal : totals.balanceDue, cur),
        pillX + pillW - 20,
        y + 92,
        pillW - 36
      );

      y += 162;
    }

    // Table Header
    const tableW = W - mx * 2;
    drawRoundedRect(ctx, mx, y, tableW, 48, 8);
    ctx.fillStyle = theme.primary;
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 16px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(L.item, mx + 20, y + 30);
    ctx.textAlign = 'right';
    ctx.fillText(L.qty, mx + tableW - 340, y + 30);
    ctx.fillText(L.rate, mx + tableW - 180, y + 30);
    ctx.fillText(L.amount, mx + tableW - 20, y + 30);
    y += 54;

    const slice = slices[pIdx];
    const rowH = 54;
    for (let idx = slice.start; idx < slice.end; idx++) {
      const item = doc.items[idx];
      const lineTotal = roundMoney(Math.max(0, item.qty) * Math.max(0, item.unitPrice), cur);
      if ((idx - slice.start) % 2 === 1) {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(mx, y, tableW, rowH);
      }
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(mx, y + rowH);
      ctx.lineTo(mx + tableW, y + rowH);
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.fillStyle = '#0f172a';
      ctx.font = '600 19px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      const title = item.description || '-';
      ctx.fillText(item.taxable ? `${title} *` : title, mx + 20, y + 34, tableW - 440);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#334155';
      ctx.font = '500 18px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText(String(item.qty), mx + tableW - 340, y + 34);
      ctx.fillText(formatMoney(item.unitPrice, cur), mx + tableW - 180, y + 34);
      ctx.font = '700 19px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillStyle = '#0f172a';
      ctx.fillText(formatMoney(lineTotal, cur), mx + tableW - 20, y + 34);

      y += rowH;
    }

    // On last page: Totals, Notes, Signatures, and Stamp
    if (pIdx === pageCount - 1) {
      y += 26;
      const sumW = 430;
      const sumX = W - mx - sumW;
      let sy = y;

      const drawTotalRow = (lbl: string, val: string, bold = false, highlight = false) => {
        if (highlight) {
          drawRoundedRect(ctx, sumX, sy - 6, sumW, 48, 10);
          ctx.fillStyle = theme.primary;
          ctx.fill();
        }
        ctx.textAlign = 'left';
        ctx.fillStyle = highlight ? '#ffffff' : '#475569';
        ctx.font = `${bold ? '700' : '500'} ${highlight ? 20 : 18}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
        ctx.fillText(lbl, sumX + 16, sy + 24);
        ctx.textAlign = 'right';
        ctx.fillStyle = highlight ? '#ffffff' : '#0f172a';
        ctx.font = `${bold ? '800' : '600'} ${highlight ? 22 : 18}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
        ctx.fillText(val, sumX + sumW - 16, sy + 24);
        sy += highlight ? 54 : 34;
      };

      drawTotalRow(L.subtotal, formatMoney(totals.subtotal, cur));
      if (totals.discountAmount > 0) {
        drawTotalRow(L.discount, `-${formatMoney(totals.discountAmount, cur)}`);
      }
      if (doc.taxRate > 0 || totals.taxAmount > 0) {
        drawTotalRow(`${L.tax} (${doc.taxRate}%)`, formatMoney(totals.taxAmount, cur));
      }
      if (totals.shippingAmount > 0) {
        drawTotalRow(L.shipping, formatMoney(totals.shippingAmount, cur));
      }
      drawTotalRow(L.total, formatMoney(totals.grandTotal, cur), true);
      if (totals.effectivePaid > 0 && doc.kind !== 'estimate') {
        drawTotalRow(L.paid, `-${formatMoney(totals.effectivePaid, cur)}`);
      }
      drawTotalRow(L.due, formatMoney(totals.balanceDue, cur), true, true);

      // Left column Notes & Payment Note
      const notesX = mx;
      const notesW = sumX - mx - 40;
      let ny = y;
      ctx.textAlign = 'left';
      ctx.fillStyle = theme.accent;
      ctx.font = '700 15px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText(L.notes, notesX, ny + 18);
      ny += 30;
      ctx.fillStyle = '#334155';
      ctx.font = '500 16px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      const combinedNotes = [doc.notes, business.paymentNote].filter(Boolean).join('\n');
      for (const ln of wrapText(ctx, combinedNotes, notesW).slice(0, 7)) {
        ctx.fillText(ln, notesX, ny + 16);
        ny += 24;
      }

      // Signature row near bottom
      const sigY = Math.max(Math.max(sy, ny) + 34, H - 255);
      const sigW = (tableW - 44) / 2;
      const drawSigBox = (bx: number, title: string, img: HTMLImageElement | null, signer: string) => {
        drawRoundedRect(ctx, bx, sigY, sigW, 136, 12);
        ctx.fillStyle = '#f8fafc';
        ctx.fill();
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.textAlign = 'left';
        ctx.fillStyle = '#64748b';
        ctx.font = '700 14px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        ctx.fillText(title, bx + 18, sigY + 26);

        if (img) {
          ctx.drawImage(img, bx + 20, sigY + 32, sigW - 40, 68);
        }

        ctx.strokeStyle = '#94a3b8';
        ctx.beginPath();
        ctx.moveTo(bx + 18, sigY + 104);
        ctx.lineTo(bx + sigW - 18, sigY + 104);
        ctx.stroke();

        ctx.fillStyle = '#334155';
        ctx.font = '600 15px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        ctx.fillText(signer ? `${signer} · ${doc.issueDate}` : doc.issueDate, bx + 18, sigY + 124, sigW - 36);
      };

      drawSigBox(mx, L.merchantSig, merchantSigImg, business.name);
      drawSigBox(mx + sigW + 44, L.clientSig, clientSigImg, doc.signerName || doc.clientName);

      // Rubber Stamp overlay
      const st = stampLabel(doc.stamp, lang);
      if (st) {
        ctx.save();
        ctx.translate(W - mx - 245, sigY - 56);
        ctx.rotate(-0.14);
        ctx.strokeStyle = st.color;
        ctx.lineWidth = 6;
        drawRoundedRect(ctx, -110, -34, 220, 68, 12);
        ctx.fillStyle = 'rgba(255,255,255,0.88)';
        ctx.fill();
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = st.color;
        ctx.font = '900 26px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        ctx.fillText(st.text, 0, -4, 196);
        ctx.font = '700 13px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        ctx.fillText(doc.issueDate, 0, 20);
        ctx.restore();
      }
    }

    // Footer bar
    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 14px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${business.name || 'BillSnap'} · 100% Offline PDF`, mx, H - 36);
    ctx.textAlign = 'right';
    ctx.fillText(`${L.page} ${pIdx + 1} ${L.of} ${pageCount}`, W - mx, H - 36);

    ctx.restore();
    pages.push({
      jpegDataUrl: canvas.toDataURL('image/jpeg', 0.9),
      widthPx: canvas.width,
      heightPx: canvas.height
    });
  }

  return pages;
}
