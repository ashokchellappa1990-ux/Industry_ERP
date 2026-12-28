import type { DatabaseClient } from '../../../../core/database/connection/database-client.interface';
import { queryExecutor } from '../../../../core/database/query-executor/query-executor';
import type { OrganizationStatus } from '../../../organization/models/organization.model';
import type { PurchaseInvoiceItemSummary, PurchaseInvoiceStatus, PurchaseInvoiceSummary } from '../../models/purchase-invoice.model';
import { PurchaseInvoiceQueries } from '../../queries/purchase-invoice.queries';
import type { GrnForPosting, GrnItemForPosting } from '../../types/purchase-invoice.types';
import type {
  AccessibleOrganization,
  ActivePurchaseInvoiceForSupplierInvoiceNo,
  PurchaseInvoiceDetailForCancel,
  PurchaseInvoiceInsertRow,
  PurchaseInvoiceItemInsertRow,
  PurchaseInvoiceRepository,
} from '../interfaces/purchase-invoice.repository';

function toNumber(value: string): number {
  return Number(value);
}

interface PurchaseInvoiceSummaryRow {
  id: string;
  organization_id: string;
  branch_id: string;
  grn_id: string;
  supplier_id: string;
  supplier_name: string;
  purchase_invoice_no: string;
  invoice_date: Date;
  supplier_invoice_no: string | null;
  supplier_invoice_date: Date | null;
  subtotal_amount: string;
  tax_amount: string;
  cgst_amount: string;
  sgst_amount: string;
  igst_amount: string;
  supplier_gstin: string;
  recipient_gstin: string;
  is_intra_state: boolean;
  other_charges: string;
  round_off: string;
  grand_total: string;
  payment_due_date: Date | null;
  invoice_status: PurchaseInvoiceStatus;
  posted_by_name: string | null;
  created_at: Date;
  cancelled_by_name: string | null;
  cancelled_at: Date | null;
  cancellation_remarks: string | null;
  journal_entry_id: string | null;
  reversal_journal_entry_id: string | null;
}

interface PurchaseInvoiceItemRow {
  id: string;
  item_id: string;
  item_code: string;
  item_name: string;
  quantity: string;
  uom_id: string | null;
  uom_code: string | null;
  purchase_rate: string;
  line_amount: string;
  tax_percent: string;
  cgst_percent: string;
  cgst_amount: string;
  sgst_percent: string;
  sgst_amount: string;
  igst_percent: string;
  igst_amount: string;
  line_tax_amount: string;
  line_total: string;
}

function mapItemRow(row: PurchaseInvoiceItemRow): PurchaseInvoiceItemSummary {
  return {
    id: row.id,
    itemId: row.item_id,
    itemCode: row.item_code,
    itemName: row.item_name,
    quantity: toNumber(row.quantity),
    uomCode: row.uom_code,
    purchaseRate: toNumber(row.purchase_rate),
    lineAmount: toNumber(row.line_amount),
    taxPercent: toNumber(row.tax_percent),
    cgstPercent: toNumber(row.cgst_percent),
    cgstAmount: toNumber(row.cgst_amount),
    sgstPercent: toNumber(row.sgst_percent),
    sgstAmount: toNumber(row.sgst_amount),
    igstPercent: toNumber(row.igst_percent),
    igstAmount: toNumber(row.igst_amount),
    lineTaxAmount: toNumber(row.line_tax_amount),
    lineTotal: toNumber(row.line_total),
  };
}

function mapSummaryRow(row: PurchaseInvoiceSummaryRow, items: PurchaseInvoiceItemSummary[]): PurchaseInvoiceSummary {
  return {
    id: row.id,
    organizationId: row.organization_id,
    branchId: row.branch_id,
    grnId: row.grn_id,
    supplierId: row.supplier_id,
    supplierName: row.supplier_name,
    purchaseInvoiceNo: row.purchase_invoice_no,
    invoiceDate: row.invoice_date,
    supplierInvoiceNo: row.supplier_invoice_no,
    supplierInvoiceDate: row.supplier_invoice_date,
    subtotalAmount: toNumber(row.subtotal_amount),
    taxAmount: toNumber(row.tax_amount),
    cgstAmount: toNumber(row.cgst_amount),
    sgstAmount: toNumber(row.sgst_amount),
    igstAmount: toNumber(row.igst_amount),
    supplierGstin: row.supplier_gstin,
    recipientGstin: row.recipient_gstin,
    isIntraState: row.is_intra_state,
    otherCharges: toNumber(row.other_charges),
    roundOff: toNumber(row.round_off),
    grandTotal: toNumber(row.grand_total),
    paymentDueDate: row.payment_due_date,
    invoiceStatus: row.invoice_status,
    postedByName: row.posted_by_name,
    createdAt: row.created_at,
    cancelledByName: row.cancelled_by_name,
    cancelledAt: row.cancelled_at,
    cancellationRemarks: row.cancellation_remarks,
    items,
    journalEntryId: row.journal_entry_id,
    reversalJournalEntryId: row.reversal_journal_entry_id,
    // The repository never reads journal_entry_lines itself (AGENTS.md rule 5) - the service
    // layer resolves these via accountingService before returning to the controller.
    journalLines: [],
    reversalJournalLines: null,
  };
}

export class PostgresPurchaseInvoiceRepository implements PurchaseInvoiceRepository {
  constructor(private readonly db: DatabaseClient = queryExecutor) {}

  async findAccessibleOrganizationForUser(organizationId: string, userId: string): Promise<AccessibleOrganization | null> {
    const result = await this.db.query<{
      id: string;
      organization_code: string;
      organization_name: string;
      organization_status: OrganizationStatus;
      tenant_id: string;
    }>(PurchaseInvoiceQueries.findAccessibleOrganizationForUser, [organizationId, userId]);
    const row = result.rows[0];
    if (!row) return null;
    return {
      id: row.id,
      organizationCode: row.organization_code,
      organizationName: row.organization_name,
      organizationStatus: row.organization_status,
      tenantId: row.tenant_id,
    };
  }

  async findGrnForPosting(grnId: string, organizationId: string): Promise<GrnForPosting | null> {
    const result = await this.db.query<{
      id: string;
      organization_id: string;
      branch_id: string;
      supplier_id: string;
      supplier_name: string;
      grn_status: string;
      supplier_invoice_no: string | null;
      supplier_invoice_date: Date | null;
      payment_due_date: Date | null;
      subtotal_amount: string;
      tax_amount: string;
      freight_amount: string;
      other_charges: string;
      round_off: string;
      grand_total: string;
      supplier_gstin: string | null;
      branch_gstin: string | null;
      organization_gstin: string | null;
    }>(PurchaseInvoiceQueries.findGrnForPosting, [grnId, organizationId]);
    const row = result.rows[0];
    if (!row) return null;
    return {
      id: row.id,
      organizationId: row.organization_id,
      branchId: row.branch_id,
      supplierId: row.supplier_id,
      supplierName: row.supplier_name,
      grnStatus: row.grn_status,
      supplierInvoiceNo: row.supplier_invoice_no,
      supplierInvoiceDate: row.supplier_invoice_date,
      paymentDueDate: row.payment_due_date,
      subtotalAmount: toNumber(row.subtotal_amount),
      taxAmount: toNumber(row.tax_amount),
      freightAmount: toNumber(row.freight_amount),
      otherCharges: toNumber(row.other_charges),
      roundOff: toNumber(row.round_off),
      grandTotal: toNumber(row.grand_total),
      supplierGstin: row.supplier_gstin,
      branchGstin: row.branch_gstin,
      organizationGstin: row.organization_gstin,
    };
  }

  async findGrnItemsForPosting(grnId: string): Promise<GrnItemForPosting[]> {
    const result = await this.db.query<{
      id: string;
      item_id: string;
      item_code: string;
      item_name: string;
      quantity: string;
      uom_id: string | null;
      uom_code: string | null;
      purchase_rate: string;
      tax_percent: string;
      line_amount: string;
      line_tax_amount: string;
      line_total: string;
      line_order: number;
    }>(PurchaseInvoiceQueries.findGrnItemsForPosting, [grnId]);

    return result.rows.map((row) => ({
      id: row.id,
      itemId: row.item_id,
      itemCode: row.item_code,
      itemName: row.item_name,
      quantity: toNumber(row.quantity),
      uomId: row.uom_id,
      uomCode: row.uom_code,
      purchaseRate: toNumber(row.purchase_rate),
      taxPercent: toNumber(row.tax_percent),
      lineAmount: toNumber(row.line_amount),
      lineTaxAmount: toNumber(row.line_tax_amount),
      lineTotal: toNumber(row.line_total),
      lineOrder: row.line_order,
    }));
  }

  async findActiveBySupplierInvoiceNo(organizationId: string, supplierId: string, supplierInvoiceNo: string): Promise<ActivePurchaseInvoiceForSupplierInvoiceNo | null> {
    const result = await this.db.query<{ id: string; purchase_invoice_no: string }>(PurchaseInvoiceQueries.findActiveBySupplierInvoiceNo, [
      organizationId,
      supplierId,
      supplierInvoiceNo,
    ]);
    const row = result.rows[0];
    return row ? { id: row.id, purchaseInvoiceNo: row.purchase_invoice_no } : null;
  }

  private async findItemsByPurchaseInvoiceId(purchaseInvoiceId: string): Promise<PurchaseInvoiceItemSummary[]> {
    const result = await this.db.query<PurchaseInvoiceItemRow>(PurchaseInvoiceQueries.findItemsByPurchaseInvoiceId, [purchaseInvoiceId]);
    return result.rows.map(mapItemRow);
  }

  async findByGrnId(grnId: string, organizationId: string): Promise<PurchaseInvoiceSummary | null> {
    const result = await this.db.query<PurchaseInvoiceSummaryRow>(PurchaseInvoiceQueries.findByGrnId, [grnId, organizationId]);
    const row = result.rows[0];
    if (!row) return null;
    const items = await this.findItemsByPurchaseInvoiceId(row.id);
    return mapSummaryRow(row, items);
  }

  async findByIdForUser(purchaseInvoiceId: string, userId: string): Promise<PurchaseInvoiceDetailForCancel | null> {
    const result = await this.db.query<PurchaseInvoiceSummaryRow>(PurchaseInvoiceQueries.findByIdForUser, [purchaseInvoiceId, userId]);
    const row = result.rows[0];
    if (!row) return null;
    if (!row.journal_entry_id) {
      throw new Error(`Purchase invoice ${purchaseInvoiceId} has no journal entry recorded`);
    }
    const items = await this.findItemsByPurchaseInvoiceId(row.id);
    return { ...mapSummaryRow(row, items), journalEntryId: row.journal_entry_id };
  }

  async insert(input: PurchaseInvoiceInsertRow, userId: string): Promise<string> {
    const result = await this.db.query<{ id: string }>(PurchaseInvoiceQueries.insert, [
      input.organizationId,
      input.branchId,
      input.grnId,
      input.supplierId,
      input.purchaseInvoiceNo,
      input.supplierInvoiceNo,
      input.supplierInvoiceDate,
      input.subtotalAmount,
      input.taxAmount,
      input.cgstAmount,
      input.sgstAmount,
      input.igstAmount,
      input.supplierGstin,
      input.recipientGstin,
      input.isIntraState,
      input.otherCharges,
      input.roundOff,
      input.grandTotal,
      input.paymentDueDate,
      userId,
    ]);
    const id = result.rows[0]?.id;
    if (!id) {
      throw new Error('Purchase invoice could not be created');
    }
    return id;
  }

  async insertItem(input: PurchaseInvoiceItemInsertRow): Promise<void> {
    await this.db.query(PurchaseInvoiceQueries.insertItem, [
      input.purchaseInvoiceId,
      input.grnItemId,
      input.itemId,
      input.quantity,
      input.uomId,
      input.purchaseRate,
      input.lineAmount,
      input.taxPercent,
      input.cgstPercent,
      input.cgstAmount,
      input.sgstPercent,
      input.sgstAmount,
      input.igstPercent,
      input.igstAmount,
      input.lineTaxAmount,
      input.lineTotal,
      input.lineOrder,
    ]);
  }

  async setJournalEntryId(purchaseInvoiceId: string, journalEntryId: string, userId: string): Promise<void> {
    await this.db.query(PurchaseInvoiceQueries.setJournalEntryId, [purchaseInvoiceId, journalEntryId, userId]);
  }

  async updateStatusCancelled(purchaseInvoiceId: string, reversalJournalEntryId: string, userId: string, remarks: string | null): Promise<void> {
    await this.db.query(PurchaseInvoiceQueries.updateStatusCancelled, [purchaseInvoiceId, reversalJournalEntryId, userId, remarks]);
  }

  async insertAuditLog(purchaseInvoiceId: string, action: string, performedBy: string, remarks: string | null): Promise<void> {
    await this.db.query(PurchaseInvoiceQueries.insertAuditLog, [purchaseInvoiceId, action, performedBy, remarks]);
  }
}

export const purchaseInvoiceRepository: PurchaseInvoiceRepository = new PostgresPurchaseInvoiceRepository();
