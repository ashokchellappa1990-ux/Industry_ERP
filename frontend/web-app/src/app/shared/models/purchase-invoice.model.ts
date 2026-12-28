export type PurchaseInvoiceStatus = 'POSTED' | 'CANCELLED';

export interface PurchaseInvoiceItemSummary {
  id: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  quantity: number;
  uomCode: string | null;
  purchaseRate: number;
  lineAmount: number;
  taxPercent: number;
  cgstPercent: number;
  cgstAmount: number;
  sgstPercent: number;
  sgstAmount: number;
  igstPercent: number;
  igstAmount: number;
  lineTaxAmount: number;
  lineTotal: number;
}

export interface PurchaseInvoiceJournalLine {
  accountCode: string;
  accountNumber: string;
  accountName: string;
  debitAmount: number;
  creditAmount: number;
}

export interface PurchaseInvoiceSummary {
  id: string;
  organizationId: string;
  branchId: string;
  grnId: string;
  supplierId: string;
  supplierName: string;
  purchaseInvoiceNo: string;
  invoiceDate: string;
  supplierInvoiceNo: string | null;
  supplierInvoiceDate: string | null;
  subtotalAmount: number;
  taxAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  supplierGstin: string;
  recipientGstin: string;
  isIntraState: boolean;
  otherCharges: number;
  roundOff: number;
  grandTotal: number;
  paymentDueDate: string | null;
  invoiceStatus: PurchaseInvoiceStatus;
  postedByName: string | null;
  createdAt: string;
  cancelledByName: string | null;
  cancelledAt: string | null;
  cancellationRemarks: string | null;
  items: PurchaseInvoiceItemSummary[];
  journalLines: PurchaseInvoiceJournalLine[];
  reversalJournalLines: PurchaseInvoiceJournalLine[] | null;
}

export interface PurchaseInvoicePreviewItem {
  itemId: string;
  itemCode: string;
  itemName: string;
  quantity: number;
  uomCode: string | null;
  purchaseRate: number;
  lineAmount: number;
  taxPercent: number;
  cgstPercent: number;
  cgstAmount: number;
  sgstPercent: number;
  sgstAmount: number;
  igstPercent: number;
  igstAmount: number;
  lineTaxAmount: number;
  lineTotal: number;
}

export interface PurchaseInvoiceJournalLinePreview {
  accountCode: string;
  accountName: string;
  debitAmount: number;
  creditAmount: number;
}

/** A dry-run of what posting this GRN's purchase invoice would produce - returned by the server so
 * the confirmation modal can show the user exactly what will be posted before they confirm
 * (AGENTS.md rule 1 - the frontend never computes this itself). */
export interface PurchaseInvoicePreview {
  grnId: string;
  supplierId: string;
  supplierName: string;
  supplierInvoiceNo: string | null;
  supplierInvoiceDate: string | null;
  paymentDueDate: string | null;
  isIntraState: boolean;
  supplierGstin: string;
  recipientGstin: string;
  subtotalAmount: number;
  freightAmount: number;
  otherCharges: number;
  roundOff: number;
  taxAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  grandTotal: number;
  items: PurchaseInvoicePreviewItem[];
  journalLines: PurchaseInvoiceJournalLinePreview[];
}
