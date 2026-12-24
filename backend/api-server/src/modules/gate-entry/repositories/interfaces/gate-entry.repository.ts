import type { OrganizationStatus } from '../../../organization/models/organization.model';
import type {
  EntryType,
  GateEntryListItem,
  GateEntryListQuery,
  GateEntryListResult,
  GateEntryStatus,
  GateEntrySummaryCounts,
} from '../../models/gate-entry.model';
import type { GateEntryAuditEntry, GateEntryEditDetail, GateEntryEditItem, GateEntryViewDetail, GateEntryViewItem } from '../../types/gate-entry.types';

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

export interface GateEntryStatusCheck {
  id: string;
  organizationId: string;
  gateEntryStatus: GateEntryStatus;
}

export interface GateEntryRepository {
  findAccessibleOrganizationForUser(organizationId: string, userId: string): Promise<AccessibleOrganization | null>;
  findBranchScopeCheckById(branchId: string): Promise<ScopeCheck | null>;
  findVehicleScopeCheckById(vehicleId: string): Promise<ScopeCheck | null>;
  findCustomerScopeCheckById(customerId: string): Promise<ScopeCheck | null>;
  findSupplierScopeCheckById(supplierId: string): Promise<ScopeCheck | null>;
  findTransportCompanyScopeCheckById(transportCompanyId: string): Promise<ScopeCheck | null>;
  findItemScopeCheckById(itemId: string): Promise<ScopeCheck | null>;
  findItemCategoryScopeCheckById(itemCategoryId: string): Promise<ScopeCheck | null>;
  findStatusCheckById(gateEntryId: string): Promise<GateEntryStatusCheck | null>;

  list(userId: string, query: GateEntryListQuery): Promise<GateEntryListResult>;
  summaryCounts(userId: string, entryType?: EntryType): Promise<GateEntrySummaryCounts>;
  findListItemById(gateEntryId: string, organizationId: string): Promise<GateEntryListItem | null>;
  findEditDetailByIdForUser(gateEntryId: string, userId: string): Promise<GateEntryEditDetail | null>;
  findViewDetailByIdForUser(gateEntryId: string, userId: string): Promise<GateEntryViewDetail | null>;
  findItemsByGateEntryId(gateEntryId: string): Promise<GateEntryEditItem[]>;
  findViewItemsByGateEntryId(gateEntryId: string): Promise<GateEntryViewItem[]>;
  findAuditHistory(gateEntryId: string): Promise<GateEntryAuditEntry[]>;

  insert(input: GateEntryInsertRow, userId: string): Promise<string>;
  replaceItems(gateEntryId: string, items: { itemId: string; quantity: number | null; uomId: string | null }[]): Promise<void>;
  insertAuditLog(gateEntryId: string, action: string, previousStatus: string | null, newStatus: string | null, performedBy: string, remarks: string | null): Promise<void>;
  update(gateEntryId: string, organizationId: string, input: GateEntryUpdateRow, userId: string): Promise<void>;
  updateStatus(gateEntryId: string, organizationId: string, status: GateEntryStatus, userId: string): Promise<void>;
}

export interface GateEntryInsertRow {
  organizationId: string;
  branchId: string;
  entryType: string;
  gateEntryNo: string;
  entryDateTime: string | null;
  securityOfficer: string | null;
  vehicleId: string;
  vehicleTypeId: string | null;
  transportCompanyId: string | null;
  transportMode: string | null;
  trailerNumber: string | null;
  containerNumber: string | null;
  dispatchType: string | null;
  customerId: string | null;
  deliveryAddress: string | null;
  supplierId: string | null;
  itemCategoryId: string | null;
  driverName: string | null;
  driverMobile: string | null;
  driverLicenseNo: string | null;
  helperName: string | null;
  helperMobile: string | null;
  vehicleCapacity: number | null;
  expectedLoadWeight: number | null;
  sealNumber: string | null;
  gpsAvailable: boolean;
  purpose: string | null;
  expectedExitTime: string | null;
  loadingBay: string | null;
  remarks: string | null;
  currencyMasterId: string | null;
  gateEntryStatus: string;
  applicationType: string;
}

export type GateEntryUpdateRow = Omit<GateEntryInsertRow, 'organizationId' | 'entryType' | 'gateEntryNo' | 'entryDateTime' | 'gateEntryStatus' | 'applicationType'>;
