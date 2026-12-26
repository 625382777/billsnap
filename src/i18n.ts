import type { AppLang } from './types.ts';

export interface Strings {
  appName: string;
  subtitle: string;
  proBadge: string;
  proActive: string;
  langBtn: string;
  tabBuilder: string;
  tabPreview: string;
  tabLedger: string;
  tabCatalog: string;

  kindInvoice: string;
  kindEstimate: string;
  kindReceipt: string;

  sectionDocMeta: string;
  lblDocNo: string;
  lblIssueDate: string;
  lblDueTerms: string;
  lblCurrency: string;
  lblPaper: string;

  sectionClient: string;
  lblClientName: string;
  lblClientContact: string;
  lblClientAddress: string;
  btnPickClient: string;

  sectionItems: string;
  btnAddItem: string;
  btnAddFromCatalog: string;
  lblItemDesc: string;
  lblQty: string;
  lblRate: string;
  lblTaxable: string;

  sectionAdjustments: string;
  lblDiscount: string;
  discPercent: string;
  discFlat: string;
  lblTaxRate: string;
  lblShipping: string;
  lblPaid: string;
  lblNotes: string;

  lblSubtotal: string;
  lblTaxAmount: string;
  lblGrandTotal: string;
  lblBalanceDue: string;

  btnSaveLedger: string;
  btnGoPreview: string;
  btnConvertInvoice: string;
  btnConvertReceipt: string;
  btnNewDoc: string;

  sectionThemes: string;
  themeNavy: string;
  themeEmerald: string;
  themeSlate: string;
  themeAmber: string;

  sectionStamps: string;
  stampNone: string;
  stampPaid: string;
  stampApproved: string;
  stampOverdue: string;

  sectionSign: string;
  lblSignerName: string;
  btnClearSig: string;
  btnDemoSig: string;
  btnApplySig: string;

  btnExportPdfFree: string;
  btnExportPdfPro: string;
  btnExportJpg: string;
  freeQuotaHint: string;

  sectionLedgerSummary: string;
  lblPaidTotal: string;
  lblOutstandingTotal: string;
  lblDocCount: string;
  btnExportCsv: string;
  btnMarkPaid: string;
  btnLoadDoc: string;
  btnDeleteDoc: string;
  ledgerEmpty: string;

  sectionBusiness: string;
  lblBizName: string;
  lblBizContact: string;
  lblBizAddress: string;
  lblBizTaxId: string;
  lblBizPayNote: string;
  btnUploadLogo: string;
  btnClearLogo: string;
  btnSaveBiz: string;

  sectionSavedClients: string;
  btnAddClient: string;
  sectionSavedItems: string;
  btnAddCatalogItem: string;

  paywallTitle: string;
  paywallSub: string;
  paywallFeat1: string;
  paywallFeat2: string;
  paywallFeat3: string;
  paywallFeat4: string;
  paywallBtnBuy: string;
  paywallBtnRestore: string;
  paywallClose: string;

  toastSavedLedger: string;
  toastExportedPdf: string;
  toastExportedJpg: string;
  toastExportedCsv: string;
  toastSigApplied: string;
  toastConverted: string;
  toastBizSaved: string;
  toastProUnlocked: string;
  toastNoRestore: string;
}

export const STRINGS: Record<AppLang, Strings> = {
  en: {
    appName: 'BillSnap',
    subtitle: 'Offline Invoice, Estimate & Receipt PDF',
    proBadge: '✨ Pro',
    proActive: 'PRO ✓',
    langBtn: 'EN',
    tabBuilder: 'Builder',
    tabPreview: 'PDF & Sign',
    tabLedger: 'Ledger',
    tabCatalog: 'Business',

    kindInvoice: 'Invoice',
    kindEstimate: 'Estimate',
    kindReceipt: 'Receipt',

    sectionDocMeta: 'Document Details',
    lblDocNo: 'Document #',
    lblIssueDate: 'Issue Date',
    lblDueTerms: 'Terms',
    lblCurrency: 'Currency',
    lblPaper: 'Paper Size',

    sectionClient: 'Bill To (Client)',
    lblClientName: 'Client / Company Name',
    lblClientContact: 'Email / Phone',
    lblClientAddress: 'Address',
    btnPickClient: 'Quick Fill Client',

    sectionItems: 'Line Items',
    btnAddItem: '+ Add Line Item',
    btnAddFromCatalog: '+ From Catalog',
    lblItemDesc: 'Description',
    lblQty: 'Qty',
    lblRate: 'Rate',
    lblTaxable: 'Tax',

    sectionAdjustments: 'Discounts, Tax & Deposit',
    lblDiscount: 'Discount',
    discPercent: '%',
    discFlat: 'Flat',
    lblTaxRate: 'Tax %',
    lblShipping: 'Shipping / Fee',
    lblPaid: 'Deposit / Paid',
    lblNotes: 'Notes / Terms on PDF',

    lblSubtotal: 'Subtotal',
    lblTaxAmount: 'Tax',
    lblGrandTotal: 'Total',
    lblBalanceDue: 'Balance Due',

    btnSaveLedger: 'Save to Ledger',
    btnGoPreview: 'Preview PDF & Sign →',
    btnConvertInvoice: '→ Turn into Invoice',
    btnConvertReceipt: '→ Mark Paid Receipt',
    btnNewDoc: '+ New Blank',

    sectionThemes: 'Executive PDF Theme',
    themeNavy: 'Navy (Free)',
    themeEmerald: 'Emerald Pro',
    themeSlate: 'Slate Pro',
    themeAmber: 'Amber Pro',

    sectionStamps: 'Rubber Stamp',
    stampNone: 'None',
    stampPaid: 'PAID',
    stampApproved: 'APPROVED',
    stampOverdue: 'OVERDUE',

    sectionSign: 'Customer Sign-on-Glass',
    lblSignerName: 'Signer Printed Name',
    btnClearSig: 'Clear',
    btnDemoSig: 'Sample Sign',
    btnApplySig: 'Apply to PDF',

    btnExportPdfFree: 'Export Unwatermarked PDF',
    btnExportPdfPro: 'Export PDF (Unlimited Pro)',
    btnExportJpg: 'Save Image',
    freeQuotaHint: 'Free exports remaining: {n} / 3 (Unwatermarked)',

    sectionLedgerSummary: 'Offline Sales Ledger',
    lblPaidTotal: 'Collected',
    lblOutstandingTotal: 'Balance Due',
    lblDocCount: 'Documents',
    btnExportCsv: 'Export Excel .CSV',
    btnMarkPaid: 'Mark Paid',
    btnLoadDoc: 'Open',
    btnDeleteDoc: 'Delete',
    ledgerEmpty: 'No saved invoices yet. Tap Save to Ledger in Builder.',

    sectionBusiness: 'My Business Profile',
    lblBizName: 'Business / Contractor Name',
    lblBizContact: 'Phone / Email / Web',
    lblBizAddress: 'Street / City Address',
    lblBizTaxId: 'Tax / Reg ID (Optional)',
    lblBizPayNote: 'Default Payment Instructions',
    btnUploadLogo: 'Upload Logo (Pro)',
    btnClearLogo: 'Clear Logo',
    btnSaveBiz: 'Save Profile',

    sectionSavedClients: 'Saved Clients',
    btnAddClient: '+ Save Client',
    sectionSavedItems: 'Rate Catalog',
    btnAddCatalogItem: '+ Save Rate Item',

    paywallTitle: 'BillSnap Business Pro',
    paywallSub: 'One-time purchase · No monthly subscriptions, ever.',
    paywallFeat1: 'Unlimited unwatermarked multi-page PDF & JPG exports',
    paywallFeat2: 'Custom company logo, 4 executive color themes & rubber stamps',
    paywallFeat3: 'Export full year tax & sales ledger to Excel .CSV',
    paywallFeat4: 'Unlimited saved documents, client directory & service rates',
    paywallBtnBuy: 'Unlock Forever · {price}',
    paywallBtnRestore: 'Restore Purchase',
    paywallClose: 'Maybe Later',

    toastSavedLedger: 'Saved to local Offline Ledger',
    toastExportedPdf: 'Clean unwatermarked PDF ready',
    toastExportedJpg: 'Invoice image exported',
    toastExportedCsv: 'Excel .CSV ledger exported',
    toastSigApplied: 'Customer signature placed on PDF',
    toastConverted: 'Converted to {docNo}',
    toastBizSaved: 'Business profile saved offline',
    toastProUnlocked: 'BillSnap Business Pro unlocked forever!',
    toastNoRestore: 'No previous purchase found'
  },
  'zh-Hans': {
    appName: 'BillSnap',
    subtitle: '离线PDF账单、报价单与电子收据',
    proBadge: '✨ Pro',
    proActive: '专业版 ✓',
    langBtn: '简',
    tabBuilder: '开单',
    tabPreview: 'PDF与签字',
    tabLedger: '账本',
    tabCatalog: '商户库',

    kindInvoice: '账单 Invoice',
    kindEstimate: '报价单',
    kindReceipt: '已付收据',

    sectionDocMeta: '单据基本资料',
    lblDocNo: '单据编号',
    lblIssueDate: '开具日期',
    lblDueTerms: '付款条款',
    lblCurrency: '结算币种',
    lblPaper: '纸张规格',

    sectionClient: '客户信息',
    lblClientName: '客户 / 公司名称',
    lblClientContact: '电话 / 邮箱',
    lblClientAddress: '客户地址',
    btnPickClient: '填入常用客户',

    sectionItems: '服务与货品明细',
    btnAddItem: '+ 添加明细行',
    btnAddFromCatalog: '+ 从价目表选',
    lblItemDesc: '项目说明',
    lblQty: '数量',
    lblRate: '单价',
    lblTaxable: '计税',

    sectionAdjustments: '折扣、税率与定金',
    lblDiscount: '折扣减免',
    discPercent: '比例 %',
    discFlat: '固定额',
    lblTaxRate: '税率 %',
    lblShipping: '运费/材料费',
    lblPaid: '已付/定金',
    lblNotes: '单据备注说明',

    lblSubtotal: '小计',
    lblTaxAmount: '税额',
    lblGrandTotal: '总额',
    lblBalanceDue: '应付结余',

    btnSaveLedger: '存入离线账本',
    btnGoPreview: '预览PDF与签字 →',
    btnConvertInvoice: '→ 转为正式账单',
    btnConvertReceipt: '→ 转为已付收据',
    btnNewDoc: '+ 新建空白单',

    sectionThemes: '专业账单配色主题',
    themeNavy: '商务深蓝 (免费)',
    themeEmerald: '翡翠绿 (Pro)',
    themeSlate: '质感灰 (Pro)',
    themeAmber: '暖金 (Pro)',

    sectionStamps: '电子红章 / 状态章',
    stampNone: '无印章',
    stampPaid: '已付清 PAID',
    stampApproved: '已核准',
    stampOverdue: '待催款',

    sectionSign: '客户现场手写签字',
    lblSignerName: '签字人姓名',
    btnClearSig: '重写',
    btnDemoSig: '示例签名',
    btnApplySig: '嵌入PDF',

    btnExportPdfFree: '导出无水印高清 PDF',
    btnExportPdfPro: '导出高清 PDF (Pro不限次)',
    btnExportJpg: '保存图片',
    freeQuotaHint: '免费无水印导出剩余：{n} / 3 份',

    sectionLedgerSummary: '本机离线营收账本',
    lblPaidTotal: '已实收',
    lblOutstandingTotal: '待收尾款',
    lblDocCount: '单据数',
    btnExportCsv: '导出 Excel .CSV 报税表',
    btnMarkPaid: '标为已付',
    btnLoadDoc: '打开',
    btnDeleteDoc: '删除',
    ledgerEmpty: '暂无保存的账单。请在「开单」页点击存入离线账本。',

    sectionBusiness: '我的公司/商户资料',
    lblBizName: '商户/公司名称',
    lblBizContact: '电话/邮箱/网站',
    lblBizAddress: '办公/联系地址',
    lblBizTaxId: '税号 / 登记号 (选填)',
    lblBizPayNote: '默认收款方式说明',
    btnUploadLogo: '上传商户 Logo (Pro)',
    btnClearLogo: '清除 Logo',
    btnSaveBiz: '保存商户资料',

    sectionSavedClients: '常用客户档案',
    btnAddClient: '+ 新增客户',
    sectionSavedItems: '常用单价价目表',
    btnAddCatalogItem: '+ 新增价目',

    paywallTitle: 'BillSnap 商户专业版',
    paywallSub: '一次性永久买断 · 绝无按月自动扣费',
    paywallFeat1: '不限次数导出无水印多页高清 PDF 与图片',
    paywallFeat2: '自定义商户 Logo、4 套商务配色与已付电子印章',
    paywallFeat3: '一键导出全年营收与税费明细 Excel .CSV 表',
    paywallFeat4: '本机离线无限保存历史账单、客户与单价库',
    paywallBtnBuy: '永久解锁 · {price}',
    paywallBtnRestore: '恢复购买',
    paywallClose: '暂不解锁',

    toastSavedLedger: '已安全存入本机离线账本',
    toastExportedPdf: '无水印 PDF 已生成',
    toastExportedJpg: '账单高清图片已导出',
    toastExportedCsv: 'Excel .CSV 账本已导出',
    toastSigApplied: '手写签名已嵌入 PDF 单据',
    toastConverted: '已一键转换为 {docNo}',
    toastBizSaved: '商户资料已离线保存',
    toastProUnlocked: '已永久解锁 BillSnap 商户专业版！',
    toastNoRestore: '未检测到历史购买记录'
  },
  'zh-Hant': {
    appName: 'BillSnap',
    subtitle: '離線PDF帳單、報價單與電子收據',
    proBadge: '✨ Pro',
    proActive: '專業版 ✓',
    langBtn: '繁',
    tabBuilder: '開單',
    tabPreview: 'PDF與簽名',
    tabLedger: '帳本',
    tabCatalog: '商戶庫',

    kindInvoice: '帳單 Invoice',
    kindEstimate: '報價單',
    kindReceipt: '已付收據',

    sectionDocMeta: '單據基本資料',
    lblDocNo: '單據編號',
    lblIssueDate: '開立日期',
    lblDueTerms: '付款條款',
    lblCurrency: '結算幣別',
    lblPaper: '紙張規格',

    sectionClient: '客戶抬頭資訊',
    lblClientName: '客戶 / 公司名稱',
    lblClientContact: '電話 / 電郵',
    lblClientAddress: '客戶地址',
    btnPickClient: '帶入常用客戶',

    sectionItems: '服務與貨品明細',
    btnAddItem: '+ 新增明細列',
    btnAddFromCatalog: '+ 從價目表選',
    lblItemDesc: '項目說明',
    lblQty: '數量',
    lblRate: '單價',
    lblTaxable: '計稅',

    sectionAdjustments: '折扣、稅率與訂金',
    lblDiscount: '折扣減免',
    discPercent: '比例 %',
    discFlat: '固定額',
    lblTaxRate: '稅率 %',
    lblShipping: '運費/材料費',
    lblPaid: '已付/訂金',
    lblNotes: '單據備註說明',

    lblSubtotal: '小計',
    lblTaxAmount: '稅額',
    lblGrandTotal: '總金額',
    lblBalanceDue: '應付餘額',

    btnSaveLedger: '存入離線帳本',
    btnGoPreview: '預覽PDF與簽名 →',
    btnConvertInvoice: '→ 轉為正式帳單',
    btnConvertReceipt: '→ 轉為已付收據',
    btnNewDoc: '+ 新建空白單',

    sectionThemes: '商務帳單配色主題',
    themeNavy: '商務深藍 (免費)',
    themeEmerald: '翡翠綠 (Pro)',
    themeSlate: '質感灰 (Pro)',
    themeAmber: '暖金 (Pro)',

    sectionStamps: '電子印章 / 狀態章',
    stampNone: '無印章',
    stampPaid: '已付清 PAID',
    stampApproved: '已核准',
    stampOverdue: '逾期待付',

    sectionSign: '客戶現場手寫簽名',
    lblSignerName: '簽署人姓名',
    btnClearSig: '重寫',
    btnDemoSig: '範例簽名',
    btnApplySig: '套用至PDF',

    btnExportPdfFree: '匯出無浮水印高畫質 PDF',
    btnExportPdfPro: '匯出高畫質 PDF (Pro無限)',
    btnExportJpg: '儲存圖片',
    freeQuotaHint: '免費無浮水印匯出剩餘：{n} / 3 份',

    sectionLedgerSummary: '本機離線營收帳本',
    lblPaidTotal: '已實收',
    lblOutstandingTotal: '待收尾款',
    lblDocCount: '單據數',
    btnExportCsv: '匯出 Excel .CSV 報稅表',
    btnMarkPaid: '標為已付',
    btnLoadDoc: '開啟',
    btnDeleteDoc: '刪除',
    ledgerEmpty: '尚無儲存的帳單。請在「開單」頁點擊存入離線帳本。',

    sectionBusiness: '我的公司/商戶資料',
    lblBizName: '商戶/公司名稱',
    lblBizContact: '電話/電郵/網站',
    lblBizAddress: '聯絡地址',
    lblBizTaxId: '統一編號 / 稅號 (選填)',
    lblBizPayNote: '預設匯款/收款說明',
    btnUploadLogo: '上傳商戶 Logo (Pro)',
    btnClearLogo: '清除 Logo',
    btnSaveBiz: '儲存商戶資料',

    sectionSavedClients: '常用客戶名錄',
    btnAddClient: '+ 新增客戶',
    sectionSavedItems: '常用單價價目表',
    btnAddCatalogItem: '+ 新增價目',

    paywallTitle: 'BillSnap 商戶專業版',
    paywallSub: '一次性永久買斷 · 絕無按月訂閱扣款',
    paywallFeat1: '無限次匯出無浮水印多頁高畫質 PDF 與圖片',
    paywallFeat2: '自訂商戶 Logo、4 套商務主題與電子狀態印章',
    paywallFeat3: '一鍵匯出全年度營收與稅額 Excel .CSV 報表',
    paywallFeat4: '本機離線無限儲存歷史帳單、客戶與價目庫',
    paywallBtnBuy: '永久解鎖 · {price}',
    paywallBtnRestore: '回復購買',
    paywallClose: '稍後再說',

    toastSavedLedger: '已儲存至本機離線帳本',
    toastExportedPdf: '無浮水印 PDF 已產生',
    toastExportedJpg: '帳單高畫質圖片已匯出',
    toastExportedCsv: 'Excel .CSV 帳本已匯出',
    toastSigApplied: '客戶手寫簽名已嵌入 PDF',
    toastConverted: '已一鍵轉換為 {docNo}',
    toastBizSaved: '商戶資料已離線儲存',
    toastProUnlocked: '已永久解鎖 BillSnap 商戶專業版！',
    toastNoRestore: '未偵測到先前的購買紀錄'
  }
};
