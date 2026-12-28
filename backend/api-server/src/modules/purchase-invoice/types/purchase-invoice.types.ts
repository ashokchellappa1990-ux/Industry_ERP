export interface PostPurchaseInvoiceInput {
  organizationId: string;
  grnId: string;
}

export interface CancelPurchaseInvoiceInput {
  remarks?: string;
}

/** The GRN fields needed to post a purchase invoice - a cross-module READ via SQL join inside
 * this module's own query file (AGENTS.md rule 5 permits this; only cross-module writes are
 * forbidden). supplierGstin/branchGstin/organizationGstin are each the first IN-GST tax
 * registration found for that owner (null if none on file) - used to resolve CGST+SGST vs IGST. */
export interface GrnForPosting {
  id: string;
  organizationId: string;
  branchId: string;
  supplierId: string;
  supplierName: string;
  grnStatus: string;
  supplierInvoiceNo: string | null;
  supplierInvoiceDate: Date | null;
  paymentDueDate: Date | null;
  subtotalAmount: number;
  taxAmount: number;
  freightAmount: number;
  otherCharges: number;
  roundOff: number;
  grandTotal: number;
  supplierGstin: string | null;
  branchGstin: string | null;
  organizationGstin: string | null;
}

/** One GRN line item needed to post a purchase invoice - a cross-module READ, same justification
 * as GrnForPosting above. */
export interface GrnItemForPosting {
  id: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  quantity: number;
  uomId: string | null;
  uomCode: string | null;
  purchaseRate: number;
  taxPercent: number;
  lineAmount: number;
  lineTaxAmount: number;
  lineTotal: number;
  lineOrder: number;
}

/** The GST split applied uniformly to one invoice line, derived from the invoice-level
 * place-of-supply decision. */
export interface GstSplitLine {
  cgstPercent: number;
  cgstAmount: number;
  sgstPercent: number;
  sgstAmount: number;
  igstPercent: number;
  igstAmount: number;
}
