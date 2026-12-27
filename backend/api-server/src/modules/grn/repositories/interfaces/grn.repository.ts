import type { OrganizationStatus } from '../../../organization/models/organization.model';
import type {
  GrnEligibleGateEntry,
  GrnEligibleGateEntrySortColumn,
  GrnListItem,
  GrnListQuery,
  GrnListResult,
  GrnStatus,
  GrnSummaryCounts,
} from '../../models/grn.model';
import type { GrnAuditEntry, GrnEditDetail, GrnEditItem, GrnViewDetail } from '../../types/grn.types';

export interface AccessibleOrganization {
  id: string;
  organizationCode: string;
  organizationName: string;
  organizationStatus: OrganizationStatus;
  tenantId: string;
}

export interface ScopeCheck {
  id: string;
  organizationId: string;
  status: string;
}

export interface ItemDetailForGrn {
  id: string;
  organizationId: string;
  itemStatus: string;
  gstRatePercent: number | null;
  baseUomId: string;
}

export interface GrnStatusCheck {
  id: string;
  organizationId: string;
  grnStatus: GrnStatus;
}

export interface VehicleDetailForGrn {
  id: string;
  organizationId: string;
  status: string;
  ownerType: string;
  transportCompanyId: string | null;
}

export interface GrnItemLine {
  itemId: string;
  quantity: number | null;
  uomId: string | null;
  purchaseRate: number;
  taxPercent: number;
  lineAmount: number;
  lineTaxAmount: number;
  lineTotal: number;
}

export interface GrnRepository {
  findAccessibleOrganizationForUser(organizationId: string, userId: string): Promise<AccessibleOrganization | null>;
  findBranchScopeCheckById(branchId: string): Promise<ScopeCheck | null>;
  findSupplierScopeCheckById(supplierId: string): Promise<ScopeCheck | null>;
  findWarehouseScopeCheckById(warehouseId: string): Promise<ScopeCheck | null>;
  findVehicleDetailForGrn(vehicleId: string): Promise<VehicleDetailForGrn | null>;
  findTransportCompanyScopeCheckById(transportCompanyId: string): Promise<ScopeCheck | null>;
  findItemDetailForGrn(itemId: string): Promise<ItemDetailForGrn | null>;
  findStatusCheckById(grnId: string): Promise<GrnStatusCheck | null>;

  findEligibleGateEntryById(gateEntryId: string, userId: string): Promise<GrnEligibleGateEntry | null>;
  listEligibleGateEntries(
    userId: string,
    search: string | null,
    supplierName: string | null,
    sortColumn: GrnEligibleGateEntrySortColumn,
    sortDirection: 'asc' | 'desc',
    page: number,
    pageSize: number,
  ): Promise<{ items: GrnEligibleGateEntry[]; totalCount: number }>;

  list(userId: string, query: GrnListQuery): Promise<GrnListResult>;
  summaryCounts(userId: string): Promise<GrnSummaryCounts>;
  findListItemById(grnId: string, organizationId: string): Promise<GrnListItem | null>;
  findEditDetailByIdForUser(grnId: string, userId: string): Promise<GrnEditDetail | null>;
  findViewDetailByIdForUser(grnId: string, userId: string): Promise<GrnViewDetail | null>;
  findItemsByGrnId(grnId: string): Promise<GrnEditItem[]>;
  findAuditHistory(grnId: string): Promise<GrnAuditEntry[]>;

  insert(input: GrnInsertRow, userId: string): Promise<string>;
  replaceItems(grnId: string, items: GrnItemLine[]): Promise<void>;
  insertAuditLog(grnId: string, action: string, previousStatus: string | null, newStatus: string | null, performedBy: string, remarks: string | null): Promise<void>;
  update(grnId: string, organizationId: string, input: GrnUpdateRow, userId: string): Promise<void>;
  updateStatus(grnId: string, organizationId: string, status: GrnStatus, userId: string): Promise<void>;
}

export interface GrnInsertRow {
  organizationId: string;
  branchId: string;
  sourceType: string;
  gateEntryId: string | null;
  grnNo: string;
  grnDate: string | null;
  supplierId: string;
  warehouseId: string | null;
  supplierInvoiceNo: string | null;
  supplierInvoiceDate: string | null;
  supplierPoNo: string | null;
  supplierInvoiceValue: number | null;
  weightSlipRefNumber: string | null;
  tareWeight: number | null;
  grossWeight: number | null;
  netWeight: number | null;
  netWeightAsPerBill: number | null;
  vehicleId: string | null;
  transportCompanyId: string | null;
  lrDocketNo: string | null;
  ewayBillNo: string | null;
  freightAmount: number;
  freightPaidBy: string | null;
  transitPassRefNo: string | null;
  transitPassQty: number | null;
  transitPassValue: number | null;
  paymentStatus: string;
  amountPaid: number;
  paymentMode: string | null;
  paymentReference: string | null;
  paymentDate: string | null;
  paymentTerms: string | null;
  creditDays: number | null;
  paymentDueDate: string | null;
  subtotalAmount: number;
  taxAmount: number;
  otherCharges: number;
  roundOff: number;
  grandTotal: number;
  notes: string | null;
  grnStatus: string;
}

export type GrnUpdateRow = Omit<
  GrnInsertRow,
  | 'organizationId'
  | 'sourceType'
  | 'gateEntryId'
  | 'grnNo'
  | 'grnDate'
  | 'weightSlipRefNumber'
  | 'tareWeight'
  | 'grossWeight'
  | 'netWeight'
  | 'netWeightAsPerBill'
  | 'grnStatus'
>;
