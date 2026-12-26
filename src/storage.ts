import { Preferences } from '@capacitor/preferences';
import type { AppState, BillDocument, BusinessProfile } from './types.ts';

const STORAGE_KEY = 'billsnap_state_v1';
export const FREE_EXPORT_LIMIT = 3;
export const FREE_LEDGER_LIMIT = 3;
export const FREE_CLIENT_LIMIT = 2;
export const FREE_CATALOG_LIMIT = 3;

export const DEFAULT_BUSINESS: BusinessProfile = {
  name: 'Apex Home Services',
  contact: 'billing@apexhome-local.example · (555) 204-8812',
  address: '412 Cedarbrook Ave, Suite B, Austin, TX 78704',
  taxId: 'EIN 84-2091142',
  logoDataUrl: '',
  paymentNote: 'Make checks payable to Apex Home Services or pay via bank transfer upon completion.'
};

export function createSampleInvoice(): BillDocument {
  return {
    id: 'doc_sample_inv_1',
    kind: 'invoice',
    docNumber: 'INV-2026-001',
    issueDate: '2026-12-26',
    dueTerms: 'Net 14 Days',
    currency: 'USD',
    paperFormat: 'a4',
    theme: 'navy',
    stamp: 'none',
    clientName: 'Oakridge Property Mgmt',
    clientContact: 'ap@oakridge-mgmt.example · (555) 391-4409',
    clientAddress: '880 Oakridge Blvd, Austin, TX 78702',
    items: [
      { id: 'li_1', description: 'Copper Pipe Valve Replacement & Leak Test', qty: 1, unitPrice: 240, taxable: true },
      { id: 'li_2', description: 'Heavy-Duty Brass Shutoff Assembly (Parts)', qty: 2, unitPrice: 45, taxable: true },
      { id: 'li_3', description: 'On-Site Inspection & Pressure Certification', qty: 1, unitPrice: 85, taxable: false }
    ],
    discountMode: 'percent',
    discountValue: 5,
    taxRate: 8.25,
    shippingFee: 0,
    amountPaid: 100,
    notes: 'Thank you for your business. Warranty covers parts and labor for 12 months.',
    merchantSigDataUrl: '',
    clientSigDataUrl: '',
    signerName: 'Sarah Jenkins',
    status: 'unpaid',
    updatedAt: '2026-12-26T09:00:00.000Z'
  };
}

export function createInitialState(): AppState {
  const sample = createSampleInvoice();
  const samplePaidReceipt: BillDocument = {
    id: 'doc_sample_rec_1',
    kind: 'receipt',
    docNumber: 'REC-2026-098',
    issueDate: '2026-12-20',
    dueTerms: 'Paid in Full',
    currency: 'USD',
    paperFormat: 'a4',
    theme: 'navy',
    stamp: 'paid',
    clientName: 'Northside Bakery LLC',
    clientContact: 'owner@northside-bakery.example',
    clientAddress: '115 Market St, Austin, TX 78701',
    items: [
      { id: 'li_r1', description: 'Commercial Kitchen Exhaust Seal & Tune', qty: 1, unitPrice: 320, taxable: true }
    ],
    discountMode: 'flat',
    discountValue: 0,
    taxRate: 8.25,
    shippingFee: 0,
    amountPaid: 346.4,
    notes: 'Paid on site via card terminal.',
    merchantSigDataUrl: '',
    clientSigDataUrl: '',
    signerName: 'Marcus Chen',
    status: 'paid',
    updatedAt: '2026-12-20T16:30:00.000Z'
  };

  return {
    lang: 'en',
    isPro: false,
    freeExportsUsed: 0,
    activeTab: 'builder',
    business: { ...DEFAULT_BUSINESS },
    currentDoc: sample,
    savedDocs: [sample, samplePaidReceipt],
    clients: [
      {
        id: 'cl_1',
        name: 'Oakridge Property Mgmt',
        contact: 'ap@oakridge-mgmt.example · (555) 391-4409',
        address: '880 Oakridge Blvd, Austin, TX 78702'
      },
      {
        id: 'cl_2',
        name: 'Northside Bakery LLC',
        contact: 'owner@northside-bakery.example',
        address: '115 Market St, Austin, TX 78701'
      }
    ],
    catalogItems: [
      { id: 'cat_1', name: 'Standard Labor (Per Hour)', unitPrice: 95, taxable: true },
      { id: 'cat_2', name: 'Diagnostic Inspection Fee', unitPrice: 75, taxable: false },
      { id: 'cat_3', name: 'Monthly Retainer Support', unitPrice: 450, taxable: true }
    ]
  };
}

export async function loadState(): Promise<AppState> {
  try {
    const { value } = await Preferences.get({ key: STORAGE_KEY });
    if (!value) return createInitialState();
    const parsed = JSON.parse(value) as Partial<AppState>;
    const def = createInitialState();
    return {
      lang: parsed.lang === 'zh-Hans' || parsed.lang === 'zh-Hant' ? parsed.lang : 'en',
      isPro: Boolean(parsed.isPro),
      freeExportsUsed: Number.isFinite(parsed.freeExportsUsed) ? Number(parsed.freeExportsUsed) : 0,
      activeTab:
        parsed.activeTab === 'preview' || parsed.activeTab === 'ledger' || parsed.activeTab === 'catalog'
          ? parsed.activeTab
          : 'builder',
      business: { ...def.business, ...(parsed.business || {}) },
      currentDoc: parsed.currentDoc ? { ...def.currentDoc, ...parsed.currentDoc } : def.currentDoc,
      savedDocs: Array.isArray(parsed.savedDocs) ? parsed.savedDocs : def.savedDocs,
      clients: Array.isArray(parsed.clients) ? parsed.clients : def.clients,
      catalogItems: Array.isArray(parsed.catalogItems) ? parsed.catalogItems : def.catalogItems
    };
  } catch {
    return createInitialState();
  }
}

export async function saveState(state: AppState): Promise<void> {
  try {
    await Preferences.set({ key: STORAGE_KEY, value: JSON.stringify(state) });
  } catch {
    // Ignore transient storage errors
  }
}
