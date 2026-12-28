import type { AccountCode } from '../../accounting/models/accounting.model';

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

/** One posted (or reversed) journal entry line with the account's display name/number resolved,
 * so the frontend never has to hardcode the AccountCode -> label mapping (AGENTS.md rule 1). */
export interface PurchaseInvoiceJournalLine {
  accountCode: AccountCode;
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
  invoiceDate: Date;
  supplierInvoiceNo: string | null;
  supplierInvoiceDate: Date | null;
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
  paymentDueDate: Date | null;
  invoiceStatus: PurchaseInvoiceStatus;
  postedByName: string | null;
  createdAt: Date;
  cancelledByName: string | null;
  cancelledAt: Date | null;
  cancellationRemarks: string | null;
  items: PurchaseInvoiceItemSummary[];
  /** Raw ids the repository reads off the row - the service layer resolves these into
   * journalLines/reversalJournalLines below (never the repository itself - AGENTS.md rule 5,
   * accountingService is the only thing allowed to read journal_entry_lines). */
  journalEntryId: string | null;
  reversalJournalEntryId: string | null;
  /** Populated by the service layer from the journal entry this invoice actually posted, via
   * accountingService. */
  journalLines: PurchaseInvoiceJournalLine[];
  /** Only non-null once the invoice has been cancelled - the equal-and-opposite reversing entry. */
  reversalJournalLines: PurchaseInvoiceJournalLine[] | null;
}

/** A single preview line item - same shape as PurchaseInvoiceItemSummary but with no row id yet
 * (nothing has been inserted). */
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

/** One journal line as it would be posted, with the account's display name resolved so the
 * frontend never has to hardcode the AccountCode -> label mapping (AGENTS.md rule 1). */
export interface PurchaseInvoiceJournalLinePreview {
  accountCode: AccountCode;
  accountName: string;
  debitAmount: number;
  creditAmount: number;
}

/** A dry-run of what posting this GRN's purchase invoice would produce - same computation as
 * postPurchaseInvoice, but nothing is written and no purchase invoice number is consumed. Lets the
 * user review items/GST/payment/posting details before confirming. */
export interface PurchaseInvoicePreview {
  grnId: string;
  supplierId: string;
  supplierName: string;
  supplierInvoiceNo: string | null;
  supplierInvoiceDate: Date | null;
  paymentDueDate: Date | null;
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
