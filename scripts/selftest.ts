import assert from 'node:assert/strict';
import {
  calculateDocTotals,
  calculateItemsPageSlices,
  convertDocKind,
  exportLedgerToCsv,
  roundMoney
} from '../src/logic/calcEngine.ts';
import { encodeImagesToPdfBytes } from '../src/logic/pdfEncoder.ts';
import { STRINGS } from '../src/i18n.ts';
import type { BillDocument } from '../src/types.ts';

function sampleDoc(): BillDocument {
  return {
    id: 'test_1',
    kind: 'invoice',
    docNumber: 'INV-2026-101',
    issueDate: '2026-12-26',
    dueTerms: 'Net 14',
    currency: 'USD',
    paperFormat: 'a4',
    theme: 'navy',
    stamp: 'none',
    clientName: 'Acme "Prime", LLC',
    clientContact: 'ap@acme.example',
    clientAddress: '100 Main St',
    items: [
      { id: '1', description: 'Pipe Repair', qty: 2, unitPrice: 100, taxable: true }, // 200 taxable
      { id: '2', description: 'Inspection Fee', qty: 1, unitPrice: 100, taxable: false } // 100 exempt
    ],
    discountMode: 'percent',
    discountValue: 10, // 30 off 300 -> 200 taxable * 0.9 = 180 taxableSubtotal
    taxRate: 10, // 10% of 180 = 18 tax
    shippingFee: 12,
    amountPaid: 50,
    notes: 'Thank you',
    merchantSigDataUrl: '',
    clientSigDataUrl: '',
    signerName: 'Alex Lee',
    status: 'unpaid',
    updatedAt: '2026-12-26T00:00:00.000Z'
  };
}

// Test 1: Financial math with proportional discount + taxable items + shipping + deposit
{
  const doc = sampleDoc();
  const tot = calculateDocTotals(doc);
  assert.equal(tot.subtotal, 300);
  assert.equal(tot.discountAmount, 30);
  assert.equal(tot.taxableSubtotal, 180);
  assert.equal(tot.taxAmount, 18);
  assert.equal(tot.shippingAmount, 12);
  assert.equal(tot.grandTotal, 300); // 300 - 30 + 18 + 12
  assert.equal(tot.effectivePaid, 50);
  assert.equal(tot.balanceDue, 250);

  // Flat discount exceeding subtotal clamps cleanly, JPY rounds to 0 decimals
  const jp: BillDocument = {
    ...doc,
    currency: 'JPY',
    discountMode: 'flat',
    discountValue: 9999,
    shippingFee: 0,
    amountPaid: 0
  };
  const jpTot = calculateDocTotals(jp);
  assert.equal(jpTot.discountAmount, 300);
  assert.equal(jpTot.taxAmount, 0);
  assert.equal(roundMoney(123.6, 'JPY'), 124);
  console.log('[PASS] 1 Financial math, proportional taxable discount, clamping & JPY rounding');
}

// Test 2: Estimate -> Invoice -> Receipt conversion
{
  const est: BillDocument = { ...sampleDoc(), kind: 'estimate', status: 'quote', docNumber: 'EST-2026-001', amountPaid: 0 };
  const inv = convertDocKind(est, 'invoice', 7);
  assert.equal(inv.kind, 'invoice');
  assert.equal(inv.status, 'unpaid');
  assert.ok(inv.docNumber.startsWith('INV-') && inv.docNumber.endsWith('-007'));

  const rec = convertDocKind(inv, 'receipt', 8);
  assert.equal(rec.kind, 'receipt');
  assert.equal(rec.status, 'paid');
  assert.equal(rec.stamp, 'paid');
  const recTot = calculateDocTotals(rec);
  assert.equal(recTot.balanceDue, 0);
  assert.equal(recTot.effectivePaid, recTot.grandTotal);
  console.log('[PASS] 2 Estimate -> Invoice -> Paid Receipt workflow');
}

// Test 3: Multi-page pagination & PDF structural integrity (%PDF-1.4 .. %%EOF)
{
  const single = calculateItemsPageSlices(6, 10, 17);
  assert.equal(single.length, 1);
  const multi = calculateItemsPageSlices(30, 10, 17);
  assert.deepEqual(multi, [
    { start: 0, end: 10 },
    { start: 10, end: 27 },
    { start: 27, end: 30 }
  ]);

  // Tiny 1x1 valid baseline JPEG data URL
  const fakeJpg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';
  const pdf = encodeImagesToPdfBytes(
    [
      { jpegDataUrl: fakeJpg, widthPx: 1240, heightPx: 1754 },
      { jpegDataUrl: fakeJpg, widthPx: 1240, heightPx: 1754 }
    ],
    'letter',
    true
  );
  const head = Buffer.from(pdf.slice(0, 8)).toString('latin1');
  const tail = Buffer.from(pdf.slice(pdf.length - 12)).toString('latin1');
  const body = Buffer.from(pdf).toString('latin1');
  assert.ok(head.startsWith('%PDF-1.4'));
  assert.ok(tail.includes('%%EOF'));
  assert.ok(body.includes('/Count 2') && body.includes('[0 0 612.00 792.00]'));
  console.log('[PASS] 3 Multi-page item slicing & valid multi-page Letter/A4 PDF bytes');
}

// Test 4: UTF-8 BOM + RFC-4180 CSV escaping
{
  const csv = exportLedgerToCsv([sampleDoc()]);
  assert.ok(csv.startsWith('\uFEFFDocNumber,Type,Status,'));
  assert.ok(csv.includes('"Acme ""Prime"", LLC"'));
  console.log('[PASS] 4 Excel CSV ledger export (BOM + RFC-4180 escaping)');
}

// Test 5: Trilingual key parity
{
  const enKeys = Object.keys(STRINGS.en).sort();
  for (const lang of ['zh-Hans', 'zh-Hant'] as const) {
    const keys = Object.keys(STRINGS[lang]).sort();
    assert.deepEqual(keys, enKeys, `Key mismatch for ${lang}`);
  }
  console.log(`[PASS] 5 Trilingual dictionary parity verified (${enKeys.length} keys x 3 languages)`);
}
