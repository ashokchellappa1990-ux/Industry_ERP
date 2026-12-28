import type { DatabaseClient } from '../../../../core/database/connection/database-client.interface';
import { queryExecutor } from '../../../../core/database/query-executor/query-executor';
import type { OrganizationStatus } from '../../../organization/models/organization.model';
import {
  GRN_ELIGIBLE_GATE_ENTRY_SORTABLE_COLUMNS,
  GRN_LIST_SORTABLE_COLUMNS,
  type GrnEligibleGateEntry,
  type GrnEligibleGateEntrySortColumn,
  type GrnListItem,
  type GrnListQuery,
  type GrnListResult,
  type GrnSourceType,
  type GrnStatus,
  type GrnSummaryCounts,
} from '../../models/grn.model';
import { GrnQueries } from '../../queries/grn.queries';
import type { GrnAuditEntry, GrnEditDetail, GrnEditItem, GrnViewDetail } from '../../types/grn.types';
import type {
  AccessibleOrganization,
  GrnInsertRow,
  GrnItemLine,
  GrnRepository,
  GrnStatusCheck,
  GrnUpdateRow,
  ItemDetailForGrn,
  ScopeCheck,
  VehicleDetailForGrn,
} from '../interfaces/grn.repository';

function toNumberOrNull(value: string | null): number | null {
  return value === null ? null : Number(value);
}

function toNumber(value: string): number {
  return Number(value);
}

interface GrnListRow {
  id: string;
  organization_id: string;
  organization_name: string;
  organization_code: string;
  branch_id: string;
  branch_name: string;
  source_type: GrnSourceType;
  gate_entry_id: string | null;
  gate_entry_no: string | null;
  grn_no: string;
  grn_date: Date;
  supplier_id: string;
  supplier_name: string;
  warehouse_id: string | null;
  warehouse_name: string | null;
  grn_status: GrnStatus;
  payment_status: GrnListItem['paymentStatus'];
  purchase_invoice_status: GrnListItem['purchaseInvoiceStatus'];
  supplier_invoice_no: string | null;
  purchase_invoice_no: string | null;
  total_quantity: string;
  grand_total: string;
  created_at: Date;
}

function mapListRow(row: GrnListRow): GrnListItem {
  return {
    id: row.id,
    organizationId: row.organization_id,
    organizationName: row.organization_name,
    organizationCode: row.organization_code,
    branchId: row.branch_id,
    branchName: row.branch_name,
    sourceType: row.source_type,
    gateEntryId: row.gate_entry_id,
    gateEntryNo: row.gate_entry_no,
    grnNo: row.grn_no,
    grnDate: row.grn_date,
    supplierId: row.supplier_id,
    supplierName: row.supplier_name,
    warehouseId: row.warehouse_id,
    warehouseName: row.warehouse_name,
    grnStatus: row.grn_status,
    paymentStatus: row.payment_status,
    purchaseInvoiceStatus: row.purchase_invoice_status,
    supplierInvoiceNo: row.supplier_invoice_no,
    purchaseInvoiceNo: row.purchase_invoice_no,
    totalQuantity: toNumber(row.total_quantity),
    grandTotal: toNumber(row.grand_total),
    createdAt: row.created_at,
  };
}

interface GrnEligibleGateEntryRow {
  id: string;
  gate_entry_no: string;
  entry_date_time: Date;
  vehicle_id: string;
  vehicle_no: string;
  supplier_id: string | null;
  supplier_name: string | null;
  transport_company_id: string | null;
  transport_company_name: string | null;
  weight_slip_ref_number: string | null;
  net_weight_as_per_bill: string | null;
  item_id: string | null;
  item_name: string | null;
  item_gst_rate_percent: string | null;
  inventory_movement_storage_location_id: string | null;
  storage_location_name: string | null;
  item_warehouse_id: string | null;
  item_warehouse_name: string | null;
  tare_weight: string | null;
  gross_weight: string | null;
  net_weight: string | null;
}

function mapEligibleGateEntryRow(row: GrnEligibleGateEntryRow): GrnEligibleGateEntry {
  return {
    id: row.id,
    gateEntryNo: row.gate_entry_no,
    entryDateTime: row.entry_date_time,
    vehicleId: row.vehicle_id,
    vehicleNo: row.vehicle_no,
    supplierId: row.supplier_id,
    supplierName: row.supplier_name,
    transportCompanyId: row.transport_company_id,
    transportCompanyName: row.transport_company_name,
    weightSlipRefNumber: row.weight_slip_ref_number,
    tareWeight: toNumberOrNull(row.tare_weight),
    grossWeight: toNumberOrNull(row.gross_weight),
    netWeight: toNumberOrNull(row.net_weight),
    netWeightAsPerBill: toNumberOrNull(row.net_weight_as_per_bill),
    itemId: row.item_id,
    itemName: row.item_name,
    itemGstRatePercent: toNumberOrNull(row.item_gst_rate_percent),
    inventoryMovementStorageLocationId: row.inventory_movement_storage_location_id,
    storageLocationName: row.storage_location_name,
    warehouseId: row.item_warehouse_id,
    warehouseName: row.item_warehouse_name,
  };
}

interface GrnEditRow {
  id: string;
  organization_id: string;
  branch_id: string;
  source_type: GrnSourceType;
  gate_entry_id: string | null;
  grn_no: string;
  grn_date: Date;
  supplier_id: string;
  warehouse_id: string | null;
  supplier_invoice_no: string | null;
  supplier_invoice_date: Date | null;
  supplier_po_no: string | null;
  supplier_invoice_value: string | null;
  weight_slip_ref_number: string | null;
  tare_weight: string | null;
  gross_weight: string | null;
  net_weight: string | null;
  net_weight_as_per_bill: string | null;
  vehicle_id: string | null;
  transport_company_id: string | null;
  lr_docket_no: string | null;
  eway_bill_no: string | null;
  freight_amount: string;
  freight_paid_by: GrnEditDetail['freightPaidBy'];
  transit_pass_ref_no: string | null;
  transit_pass_qty: string | null;
  transit_pass_value: string | null;
  payment_status: GrnEditDetail['paymentStatus'];
  amount_paid: string;
  payment_mode: string | null;
  payment_reference: string | null;
  payment_date: Date | null;
  payment_terms: string | null;
  credit_days: number | null;
  payment_due_date: Date | null;
  subtotal_amount: string;
  tax_amount: string;
  other_charges: string;
  round_off: string;
  grand_total: string;
  notes: string | null;
  grn_status: GrnStatus;
}

function mapEditRow(row: GrnEditRow, items: GrnEditItem[]): GrnEditDetail {
  return {
    id: row.id,
    organizationId: row.organization_id,
    branchId: row.branch_id,
    sourceType: row.source_type,
    gateEntryId: row.gate_entry_id,
    grnNo: row.grn_no,
    grnDate: row.grn_date,
    supplierId: row.supplier_id,
    warehouseId: row.warehouse_id,
    supplierInvoiceNo: row.supplier_invoice_no,
    supplierInvoiceDate: row.supplier_invoice_date,
    supplierPoNo: row.supplier_po_no,
    supplierInvoiceValue: toNumberOrNull(row.supplier_invoice_value),
    weightSlipRefNumber: row.weight_slip_ref_number,
    tareWeight: toNumberOrNull(row.tare_weight),
    grossWeight: toNumberOrNull(row.gross_weight),
    netWeight: toNumberOrNull(row.net_weight),
    netWeightAsPerBill: toNumberOrNull(row.net_weight_as_per_bill),
    vehicleId: row.vehicle_id,
    transportCompanyId: row.transport_company_id,
    lrDocketNo: row.lr_docket_no,
    ewayBillNo: row.eway_bill_no,
    freightAmount: toNumber(row.freight_amount),
    freightPaidBy: row.freight_paid_by,
    transitPassRefNo: row.transit_pass_ref_no,
    transitPassQty: toNumberOrNull(row.transit_pass_qty),
    transitPassValue: toNumberOrNull(row.transit_pass_value),
    paymentStatus: row.payment_status,
    amountPaid: toNumber(row.amount_paid),
    paymentMode: row.payment_mode,
    paymentReference: row.payment_reference,
    paymentDate: row.payment_date,
    paymentTerms: row.payment_terms,
    creditDays: row.credit_days,
    paymentDueDate: row.payment_due_date,
    subtotalAmount: toNumber(row.subtotal_amount),
    taxAmount: toNumber(row.tax_amount),
    otherCharges: toNumber(row.other_charges),
    roundOff: toNumber(row.round_off),
    grandTotal: toNumber(row.grand_total),
    notes: row.notes,
    grnStatus: row.grn_status,
    items,
  };
}

interface GrnItemRow {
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
}

function mapItemRow(row: GrnItemRow): GrnEditItem {
  return {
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
  };
}

interface GrnViewRow extends GrnEditRow {
  organization_name: string;
  organization_code: string;
  branch_name: string;
  gate_entry_no: string | null;
  supplier_name: string;
  supplier_gstin: string | null;
  supplier_contact_person: string | null;
  supplier_contact_mobile: string | null;
  warehouse_name: string | null;
  vehicle_no: string | null;
  transport_company_name: string | null;
  created_at: Date;
  updated_at: Date;
}

export class PostgresGrnRepository implements GrnRepository {
  constructor(private readonly db: DatabaseClient = queryExecutor) {}

  async findAccessibleOrganizationForUser(organizationId: string, userId: string): Promise<AccessibleOrganization | null> {
    const result = await this.db.query<{
      id: string;
      organization_code: string;
      organization_name: string;
      organization_status: OrganizationStatus;
      tenant_id: string;
    }>(GrnQueries.findAccessibleOrganizationForUser, [organizationId, userId]);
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

  private async findScopeCheck(query: string, id: string): Promise<ScopeCheck | null> {
    const result = await this.db.query<Record<string, string>>(query, [id]);
    const row = result.rows[0];
    if (!row) return null;
    return { id: row['id'], organizationId: row['organization_id'], status: row['status'] };
  }

  findBranchScopeCheckById(branchId: string): Promise<ScopeCheck | null> {
    return this.findScopeCheck(GrnQueries.findBranchScopeCheckById, branchId);
  }

  findSupplierScopeCheckById(supplierId: string): Promise<ScopeCheck | null> {
    return this.findScopeCheck(GrnQueries.findSupplierScopeCheckById, supplierId);
  }

  findWarehouseScopeCheckById(warehouseId: string): Promise<ScopeCheck | null> {
    return this.findScopeCheck(GrnQueries.findWarehouseScopeCheckById, warehouseId);
  }

  async findVehicleDetailForGrn(vehicleId: string): Promise<VehicleDetailForGrn | null> {
    const result = await this.db.query<{ id: string; organization_id: string; status: string; owner_type: string; transport_company_id: string | null }>(
      GrnQueries.findVehicleDetailForGrn,
      [vehicleId],
    );
    const row = result.rows[0];
    if (!row) return null;
    return { id: row.id, organizationId: row.organization_id, status: row.status, ownerType: row.owner_type, transportCompanyId: row.transport_company_id };
  }

  findTransportCompanyScopeCheckById(transportCompanyId: string): Promise<ScopeCheck | null> {
    return this.findScopeCheck(GrnQueries.findTransportCompanyScopeCheckById, transportCompanyId);
  }

  async findItemDetailForGrn(itemId: string): Promise<ItemDetailForGrn | null> {
    const result = await this.db.query<{ id: string; organization_id: string; item_status: string; gst_rate_percent: string | null; base_uom_id: string }>(
      GrnQueries.findItemDetailForGrn,
      [itemId],
    );
    const row = result.rows[0];
    if (!row) return null;
    return {
      id: row.id,
      organizationId: row.organization_id,
      itemStatus: row.item_status,
      gstRatePercent: toNumberOrNull(row.gst_rate_percent),
      baseUomId: row.base_uom_id,
    };
  }

  async findStatusCheckById(grnId: string): Promise<GrnStatusCheck | null> {
    const result = await this.db.query<{ id: string; organization_id: string; grn_status: GrnStatus }>(GrnQueries.findStatusCheckById, [grnId]);
    const row = result.rows[0];
    if (!row) return null;
    return { id: row.id, organizationId: row.organization_id, grnStatus: row.grn_status };
  }

  async findEligibleGateEntryById(gateEntryId: string, userId: string): Promise<GrnEligibleGateEntry | null> {
    const result = await this.db.query<GrnEligibleGateEntryRow>(GrnQueries.findEligibleGateEntryById, [gateEntryId, userId]);
    return result.rows[0] ? mapEligibleGateEntryRow(result.rows[0]) : null;
  }

  async listEligibleGateEntries(
    userId: string,
    search: string | null,
    supplierName: string | null,
    sortColumn: GrnEligibleGateEntrySortColumn,
    sortDirection: 'asc' | 'desc',
    page: number,
    pageSize: number,
  ): Promise<{ items: GrnEligibleGateEntry[]; totalCount: number }> {
    const orderByColumn = GRN_ELIGIBLE_GATE_ENTRY_SORTABLE_COLUMNS[sortColumn];
    const direction = sortDirection === 'desc' ? 'DESC' : 'ASC';
    const offset = (page - 1) * pageSize;
    const searchTerm = search ? `%${search}%` : null;
    const supplierNameTerm = supplierName ? `%${supplierName}%` : null;
    const [listResult, countResult] = await Promise.all([
      this.db.query<GrnEligibleGateEntryRow>(GrnQueries.listEligibleGateEntries(orderByColumn, direction), [
        userId,
        searchTerm,
        supplierNameTerm,
        pageSize,
        offset,
      ]),
      this.db.query<{ total: number }>(GrnQueries.countEligibleGateEntries, [userId, searchTerm, supplierNameTerm]),
    ]);
    return {
      items: listResult.rows.map(mapEligibleGateEntryRow),
      totalCount: countResult.rows[0]?.total ?? 0,
    };
  }

  async list(userId: string, query: GrnListQuery): Promise<GrnListResult> {
    const { filters, sortColumn, sortDirection, page, pageSize } = query;
    const orderByColumn = GRN_LIST_SORTABLE_COLUMNS[sortColumn];
    const direction = sortDirection === 'desc' ? 'DESC' : 'ASC';
    const offset = (page - 1) * pageSize;

    const params = [
      userId,
      filters.organizationId ?? null,
      filters.branchId ?? null,
      filters.supplierId ?? null,
      filters.sourceType ?? null,
      filters.grnStatus ?? null,
      filters.paymentStatus ?? null,
      filters.search ? `%${filters.search}%` : null,
      filters.grnDateFrom ?? null,
      filters.grnDateTo ?? null,
      filters.supplierName ? `%${filters.supplierName}%` : null,
      filters.purchaseInvoiceStatus ?? null,
    ];

    const [listResult, countResult] = await Promise.all([
      this.db.query<GrnListRow>(GrnQueries.list(orderByColumn, direction), [...params, pageSize, offset]),
      this.db.query<{ total: number }>(GrnQueries.count, params),
    ]);

    return {
      items: listResult.rows.map(mapListRow),
      totalCount: countResult.rows[0]?.total ?? 0,
    };
  }

  async summaryCounts(userId: string): Promise<GrnSummaryCounts> {
    const result = await this.db.query<{ total: number; draft: number; posted: number; cancelled: number; unpaid: number }>(
      GrnQueries.summaryCounts,
      [userId],
    );
    const row = result.rows[0];
    return {
      total: row?.total ?? 0,
      draft: row?.draft ?? 0,
      posted: row?.posted ?? 0,
      cancelled: row?.cancelled ?? 0,
      unpaid: row?.unpaid ?? 0,
    };
  }

  async findListItemById(grnId: string, organizationId: string): Promise<GrnListItem | null> {
    const result = await this.db.query<GrnListRow>(GrnQueries.findListItemById, [grnId, organizationId]);
    return result.rows[0] ? mapListRow(result.rows[0]) : null;
  }

  async findEditDetailByIdForUser(grnId: string, userId: string): Promise<GrnEditDetail | null> {
    const result = await this.db.query<GrnEditRow>(GrnQueries.findEditDetailByIdForUser, [grnId, userId]);
    const row = result.rows[0];
    if (!row) return null;
    const items = await this.findItemsByGrnId(grnId);
    return mapEditRow(row, items);
  }

  async findItemsByGrnId(grnId: string): Promise<GrnEditItem[]> {
    const result = await this.db.query<GrnItemRow>(GrnQueries.findItemsByGrnId, [grnId]);
    return result.rows.map(mapItemRow);
  }

  async findViewDetailByIdForUser(grnId: string, userId: string): Promise<GrnViewDetail | null> {
    const result = await this.db.query<GrnViewRow>(GrnQueries.findViewDetailByIdForUser, [grnId, userId]);
    const row = result.rows[0];
    if (!row) return null;

    const [items, auditHistory] = await Promise.all([this.findItemsByGrnId(grnId), this.findAuditHistory(grnId)]);
    const supplierInvoiceValue = toNumberOrNull(row.supplier_invoice_value);
    const grandTotal = toNumber(row.grand_total);
    const amountPaid = toNumber(row.amount_paid);

    return {
      ...mapEditRow(row, items),
      organizationName: row.organization_name,
      organizationCode: row.organization_code,
      branchName: row.branch_name,
      supplierName: row.supplier_name,
      supplierGstin: row.supplier_gstin,
      supplierContactPerson: row.supplier_contact_person,
      supplierContactMobile: row.supplier_contact_mobile,
      warehouseName: row.warehouse_name,
      gateEntryNo: row.gate_entry_no,
      vehicleNo: row.vehicle_no,
      transportCompanyName: row.transport_company_name,
      invoiceValueMismatch: supplierInvoiceValue !== null && Math.abs(supplierInvoiceValue - grandTotal) > 0.5,
      balancePayable: Math.max(0, grandTotal - amountPaid),
      auditHistory,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  async findAuditHistory(grnId: string): Promise<GrnAuditEntry[]> {
    const result = await this.db.query<{
      id: string;
      action: string;
      previous_status: GrnStatus | null;
      new_status: GrnStatus | null;
      performed_at: Date;
      remarks: string | null;
      performed_by_name: string | null;
    }>(GrnQueries.findAuditHistory, [grnId]);

    return result.rows.map((row) => ({
      id: row.id,
      action: row.action,
      previousStatus: row.previous_status,
      newStatus: row.new_status,
      performedByName: row.performed_by_name,
      performedAt: row.performed_at,
      remarks: row.remarks,
    }));
  }

  async insert(input: GrnInsertRow, userId: string): Promise<string> {
    const result = await this.db.query<{ id: string }>(GrnQueries.insert, [
      input.organizationId,
      input.branchId,
      input.sourceType,
      input.gateEntryId,
      input.grnNo,
      input.grnDate,
      input.supplierId,
      input.warehouseId,
      input.supplierInvoiceNo,
      input.supplierInvoiceDate,
      input.supplierPoNo,
      input.supplierInvoiceValue,
      input.weightSlipRefNumber,
      input.tareWeight,
      input.grossWeight,
      input.netWeight,
      input.netWeightAsPerBill,
      input.vehicleId,
      input.transportCompanyId,
      input.lrDocketNo,
      input.ewayBillNo,
      input.freightAmount,
      input.freightPaidBy,
      input.transitPassRefNo,
      input.transitPassQty,
      input.transitPassValue,
      input.paymentStatus,
      input.amountPaid,
      input.paymentMode,
      input.paymentReference,
      input.paymentDate,
      input.paymentTerms,
      input.creditDays,
      input.paymentDueDate,
      input.subtotalAmount,
      input.taxAmount,
      input.otherCharges,
      input.roundOff,
      input.grandTotal,
      input.notes,
      input.grnStatus,
      userId,
    ]);
    const id = result.rows[0]?.id;
    if (!id) {
      throw new Error('Goods receipt note could not be created');
    }
    return id;
  }

  async replaceItems(grnId: string, items: GrnItemLine[]): Promise<void> {
    await this.db.query(GrnQueries.deleteItems, [grnId]);
    let lineOrder = 1;
    for (const item of items) {
      await this.db.query(GrnQueries.insertItem, [
        grnId,
        item.itemId,
        item.quantity,
        item.uomId,
        item.purchaseRate,
        item.taxPercent,
        item.lineAmount,
        item.lineTaxAmount,
        item.lineTotal,
        lineOrder,
      ]);
      lineOrder += 1;
    }
  }

  async insertAuditLog(
    grnId: string,
    action: string,
    previousStatus: string | null,
    newStatus: string | null,
    performedBy: string,
    remarks: string | null,
  ): Promise<void> {
    await this.db.query(GrnQueries.insertAuditLog, [grnId, action, previousStatus, newStatus, performedBy, remarks]);
  }

  async update(grnId: string, organizationId: string, input: GrnUpdateRow, userId: string): Promise<void> {
    await this.db.query(GrnQueries.update, [
      grnId,
      organizationId,
      input.branchId,
      input.supplierId,
      input.warehouseId,
      input.supplierInvoiceNo,
      input.supplierInvoiceDate,
      input.supplierPoNo,
      input.supplierInvoiceValue,
      input.vehicleId,
      input.transportCompanyId,
      input.lrDocketNo,
      input.ewayBillNo,
      input.freightAmount,
      input.freightPaidBy,
      input.transitPassRefNo,
      input.transitPassQty,
      input.transitPassValue,
      input.paymentStatus,
      input.amountPaid,
      input.paymentMode,
      input.paymentReference,
      input.paymentDate,
      input.paymentTerms,
      input.creditDays,
      input.paymentDueDate,
      input.subtotalAmount,
      input.taxAmount,
      input.otherCharges,
      input.roundOff,
      input.grandTotal,
      input.notes,
      userId,
    ]);
  }

  async updateStatus(grnId: string, organizationId: string, status: GrnStatus, userId: string): Promise<void> {
    await this.db.query(GrnQueries.updateStatus, [grnId, organizationId, status, userId]);
  }
}

export const grnRepository: GrnRepository = new PostgresGrnRepository();
