import type { OrganizationStatus } from '../../../organization/models/organization.model';
import type { PurchaseInvoiceSummary } from '../../models/purchase-invoice.model';
import type { GrnForPosting, GrnItemForPosting } from '../../types/purchase-invoice.types';

export interface AccessibleOrganization {
  id: string;
  organizationCode: string;
  organizationName: string;
  organizationStatus: OrganizationStatus;
  tenantId: string;
}

export interface PurchaseInvoiceDetailForCancel extends PurchaseInvoiceSummary {
  journalEntryId: string;
}

export interface PurchaseInvoiceInsertRow {
  organizationId: string;
  branchId: string;
  grnId: string;
  supplierId: string;
  purchaseInvoiceNo: string;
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
}

export interface PurchaseInvoiceItemInsertRow {
  purchaseInvoiceId: string;
  grnItemId: string;
  itemId: string;
  quantity: number;
  uomId: string | null;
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
  lineOrder: number;
}

export interface ActivePurchaseInvoiceForSupplierInvoiceNo {
  id: string;
  purchaseInvoiceNo: string;
}

export interface PurchaseInvoiceRepository {
  findAccessibleOrganizationForUser(organizationId: string, userId: string): Promise<AccessibleOrganization | null>;
  findGrnForPosting(grnId: string, organizationId: string): Promise<GrnForPosting | null>;
  findGrnItemsForPosting(grnId: string): Promise<GrnItemForPosting[]>;
  findByGrnId(grnId: string, organizationId: string): Promise<PurchaseInvoiceSummary | null>;
  findByIdForUser(purchaseInvoiceId: string, userId: string): Promise<PurchaseInvoiceDetailForCancel | null>;
  findActiveBySupplierInvoiceNo(organizationId: string, supplierId: string, supplierInvoiceNo: string): Promise<ActivePurchaseInvoiceForSupplierInvoiceNo | null>;

  insert(input: PurchaseInvoiceInsertRow, userId: string): Promise<string>;
  insertItem(input: PurchaseInvoiceItemInsertRow): Promise<void>;
  setJournalEntryId(purchaseInvoiceId: string, journalEntryId: string, userId: string): Promise<void>;
  updateStatusCancelled(purchaseInvoiceId: string, reversalJournalEntryId: string, userId: string, remarks: string | null): Promise<void>;
  insertAuditLog(purchaseInvoiceId: string, action: string, performedBy: string, remarks: string | null): Promise<void>;
}
