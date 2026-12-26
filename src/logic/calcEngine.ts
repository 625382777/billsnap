import type {
  BillDocument,
  CurrencyCode,
  DocKind,
  DocTotals,
  PaperFormatId,
  TemplateThemeId
} from '../types.ts';

export interface CurrencyMeta {
  code: CurrencyCode;
  symbol: string;
  decimals: number;
}

export const CURRENCIES: Record<CurrencyCode, CurrencyMeta> = {
  USD: { code: 'USD', symbol: '$', decimals: 2 },
  EUR: { code: 'EUR', symbol: '€', decimals: 2 },
  GBP: { code: 'GBP', symbol: '£', decimals: 2 },
  CAD: { code: 'CAD', symbol: 'CA$', decimals: 2 },
  AUD: { code: 'AUD', symbol: 'A$', decimals: 2 },
  JPY: { code: 'JPY', symbol: '¥', decimals: 0 },
  CNY: { code: 'CNY', symbol: '¥', decimals: 2 },
  HKD: { code: 'HKD', symbol: 'HK$', decimals: 2 },
  TWD: { code: 'TWD', symbol: 'NT$', decimals: 0 }
};

export interface PaperSpec {
  id: PaperFormatId;
  label: string;
  pdfWpt: number;
  pdfHpt: number;
}

export const PAPER_SPECS: Record<PaperFormatId, PaperSpec> = {
  a4: { id: 'a4', label: 'A4 (210 × 297 mm)', pdfWpt: 595.28, pdfHpt: 841.89 },
  letter: { id: 'letter', label: 'US Letter (8.5 × 11 in)', pdfWpt: 612, pdfHpt: 792 }
};

export function resolvePaperSpec(id: PaperFormatId): PaperSpec {
  return PAPER_SPECS[id] || PAPER_SPECS.a4;
}

export interface ThemePalette {
  id: TemplateThemeId;
  primary: string;
  accent: string;
  softBg: string;
  border: string;
  proOnly: boolean;
}

export const TEMPLATE_THEMES: Record<TemplateThemeId, ThemePalette> = {
  navy: {
    id: 'navy',
    primary: '#0f172a',
    accent: '#1d4ed8',
    softBg: '#eff6ff',
    border: '#bfdbfe',
    proOnly: false
  },
  emerald: {
    id: 'emerald',
    primary: '#064e3b',
    accent: '#059669',
    softBg: '#ecfdf5',
    border: '#a7f3d0',
    proOnly: true
  },
  slate: {
    id: 'slate',
    primary: '#1e293b',
    accent: '#475569',
    softBg: '#f1f5f9',
    border: '#cbd5e1',
    proOnly: true
  },
  amber: {
    id: 'amber',
    primary: '#451a03',
    accent: '#b45309',
    softBg: '#fffbeb',
    border: '#fde68a',
    proOnly: true
  }
};

export function roundMoney(val: number, currency: CurrencyCode = 'USD'): number {
  const decimals = (CURRENCIES[currency] || CURRENCIES.USD).decimals;
  const factor = Math.pow(10, decimals);
  const safe = Number.isFinite(val) ? val : 0;
  return Math.round((safe + Number.EPSILON * (safe >= 0 ? 1 : -1)) * factor) / factor;
}

export function formatMoney(val: number, currency: CurrencyCode = 'USD'): string {
  const meta = CURRENCIES[currency] || CURRENCIES.USD;
  const rounded = roundMoney(val, currency);
  return `${meta.symbol}${rounded.toLocaleString('en-US', {
    minimumFractionDigits: meta.decimals,
    maximumFractionDigits: meta.decimals
  })}`;
}

export function calculateDocTotals(doc: BillDocument): DocTotals {
  const cur = doc.currency || 'USD';
  let subtotalRaw = 0;
  let taxableGrossRaw = 0;

  for (const item of doc.items) {
    const qty = Math.max(0, Number.isFinite(item.qty) ? item.qty : 0);
    const rate = Math.max(0, Number.isFinite(item.unitPrice) ? item.unitPrice : 0);
    const lineTotal = roundMoney(qty * rate, cur);
    subtotalRaw += lineTotal;
    if (item.taxable) {
      taxableGrossRaw += lineTotal;
    }
  }

  const subtotal = roundMoney(subtotalRaw, cur);
  const taxableGross = roundMoney(taxableGrossRaw, cur);

  let discountAmount = 0;
  const rawDisc = Math.max(0, Number.isFinite(doc.discountValue) ? doc.discountValue : 0);
  if (doc.discountMode === 'percent') {
    const pct = Math.min(100, rawDisc);
    discountAmount = roundMoney((subtotal * pct) / 100, cur);
  } else {
    discountAmount = roundMoney(Math.min(subtotal, rawDisc), cur);
  }

  // Apply discount proportionally across taxable items so mixed taxable/exempt lines remain fair
  const taxableRatio = subtotal > 0 ? taxableGross / subtotal : 0;
  const taxableSubtotal = roundMoney(Math.max(0, taxableGross - discountAmount * taxableRatio), cur);

  const safeTaxRate = Math.max(0, Math.min(100, Number.isFinite(doc.taxRate) ? doc.taxRate : 0));
  const taxAmount = roundMoney((taxableSubtotal * safeTaxRate) / 100, cur);

  const shippingAmount = roundMoney(Math.max(0, Number.isFinite(doc.shippingFee) ? doc.shippingFee : 0), cur);
  const grandTotal = roundMoney(Math.max(0, subtotal - discountAmount + taxAmount + shippingAmount), cur);

  const explicitPaid = roundMoney(Math.max(0, Number.isFinite(doc.amountPaid) ? doc.amountPaid : 0), cur);
  const effectivePaid =
    doc.kind === 'receipt' || doc.status === 'paid'
      ? grandTotal
      : Math.min(grandTotal, explicitPaid);

  const balanceDue = roundMoney(Math.max(0, grandTotal - effectivePaid), cur);

  return {
    subtotal,
    discountAmount,
    taxableSubtotal,
    taxAmount,
    shippingAmount,
    grandTotal,
    effectivePaid,
    balanceDue
  };
}

export function prefixForKind(kind: DocKind): string {
  if (kind === 'estimate') return 'EST';
  if (kind === 'receipt') return 'REC';
  return 'INV';
}

export function nextDocNumber(kind: DocKind, seqNum: number): string {
  const yr = new Date().getFullYear() || 2026;
  const padded = String(Math.max(1, Math.round(seqNum))).padStart(3, '0');
  return `${prefixForKind(kind)}-${yr}-${padded}`;
}

export function convertDocKind(doc: BillDocument, targetKind: DocKind, seqNum: number): BillDocument {
  const totals = calculateDocTotals(doc);
  const nextNum = nextDocNumber(targetKind, seqNum);
  const isPaid = targetKind === 'receipt';
  return {
    ...doc,
    id: `doc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    kind: targetKind,
    docNumber: nextNum,
    status: isPaid ? 'paid' : targetKind === 'estimate' ? 'quote' : 'unpaid',
    stamp: isPaid ? 'paid' : doc.stamp === 'paid' ? 'none' : doc.stamp,
    amountPaid: isPaid ? totals.grandTotal : 0,
    updatedAt: new Date().toISOString()
  };
}

function csvEscape(v: string | number): string {
  const s = String(v ?? '');
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function exportLedgerToCsv(docs: BillDocument[]): string {
  const rows: string[] = [
    [
      'DocNumber',
      'Type',
      'Status',
      'IssueDate',
      'DueTerms',
      'Client',
      'Currency',
      'Subtotal',
      'Discount',
      'TaxRatePct',
      'TaxAmount',
      'Shipping',
      'GrandTotal',
      'AmountPaid',
      'BalanceDue',
      'Signer'
    ].join(',')
  ];

  for (const d of docs) {
    const t = calculateDocTotals(d);
    rows.push(
      [
        d.docNumber,
        d.kind.toUpperCase(),
        d.status.toUpperCase(),
        d.issueDate,
        d.dueTerms,
        d.clientName,
        d.currency,
        t.subtotal.toFixed(CURRENCIES[d.currency]?.decimals ?? 2),
        t.discountAmount.toFixed(CURRENCIES[d.currency]?.decimals ?? 2),
        d.taxRate.toFixed(2),
        t.taxAmount.toFixed(CURRENCIES[d.currency]?.decimals ?? 2),
        t.shippingAmount.toFixed(CURRENCIES[d.currency]?.decimals ?? 2),
        t.grandTotal.toFixed(CURRENCIES[d.currency]?.decimals ?? 2),
        t.effectivePaid.toFixed(CURRENCIES[d.currency]?.decimals ?? 2),
        t.balanceDue.toFixed(CURRENCIES[d.currency]?.decimals ?? 2),
        d.signerName
      ]
        .map(csvEscape)
        .join(',')
    );
  }

  return '\uFEFF' + rows.join('\r\n') + '\r\n';
}

export function calculateItemsPageSlices(
  itemCount: number,
  firstPageMax = 11,
  continuationMax = 18
): Array<{ start: number; end: number }> {
  if (itemCount <= 0) return [{ start: 0, end: 0 }];
  if (itemCount <= firstPageMax) return [{ start: 0, end: itemCount }];
  const slices: Array<{ start: number; end: number }> = [{ start: 0, end: firstPageMax }];
  let cursor = firstPageMax;
  while (cursor < itemCount) {
    const end = Math.min(itemCount, cursor + continuationMax);
    slices.push({ start: cursor, end });
    cursor = end;
  }
  return slices;
}
