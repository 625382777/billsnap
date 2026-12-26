export type AppLang = 'en' | 'zh-Hans' | 'zh-Hant';
export type DocKind = 'invoice' | 'estimate' | 'receipt';
export type TemplateThemeId = 'navy' | 'emerald' | 'slate' | 'amber';
export type StampId = 'none' | 'paid' | 'approved' | 'overdue';
export type CurrencyCode = 'USD' | 'EUR' | 'GBP' | 'CAD' | 'AUD' | 'JPY' | 'CNY' | 'HKD' | 'TWD';
export type PaperFormatId = 'a4' | 'letter';
export type TabId = 'builder' | 'preview' | 'ledger' | 'catalog';
export type DocStatus = 'unpaid' | 'paid' | 'quote';
export type DiscountMode = 'percent' | 'flat';

export interface LineItem {
  id: string;
  description: string;
  qty: number;
  unitPrice: number;
  taxable: boolean;
}

export interface BusinessProfile {
  name: string;
  contact: string;
  address: string;
  taxId: string;
  logoDataUrl: string;
  paymentNote: string;
}

export interface ClientRecord {
  id: string;
  name: string;
  contact: string;
  address: string;
}

export interface CatalogItem {
  id: string;
  name: string;
  unitPrice: number;
  taxable: boolean;
}

export interface BillDocument {
  id: string;
  kind: DocKind;
  docNumber: string;
  issueDate: string;
  dueTerms: string;
  currency: CurrencyCode;
  paperFormat: PaperFormatId;
  theme: TemplateThemeId;
  stamp: StampId;
  clientName: string;
  clientContact: string;
  clientAddress: string;
  items: LineItem[];
  discountMode: DiscountMode;
  discountValue: number;
  taxRate: number;
  shippingFee: number;
  amountPaid: number;
  notes: string;
  merchantSigDataUrl: string;
  clientSigDataUrl: string;
  signerName: string;
  status: DocStatus;
  updatedAt: string;
}

export interface AppState {
  lang: AppLang;
  isPro: boolean;
  freeExportsUsed: number;
  activeTab: TabId;
  business: BusinessProfile;
  currentDoc: BillDocument;
  savedDocs: BillDocument[];
  clients: ClientRecord[];
  catalogItems: CatalogItem[];
}

export interface DocTotals {
  subtotal: number;
  discountAmount: number;
  taxableSubtotal: number;
  taxAmount: number;
  shippingAmount: number;
  grandTotal: number;
  effectivePaid: number;
  balanceDue: number;
}
