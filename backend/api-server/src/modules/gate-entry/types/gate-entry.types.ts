import type { DispatchType, EntryType, GateEntryStatus, TransportMode } from '../models/gate-entry.model';

export interface GateEntryItemInput {
  itemId: string;
  quantity?: number;
  uomId?: string;
}

export interface CreateGateEntryInput {
  organizationId: string;
  branchId: string;
  entryType: EntryType;
  gateEntryNo?: string;
  entryDateTime?: string;
  securityOfficer?: string;
  vehicleId: string;
  vehicleTypeId?: string;
  transportCompanyId?: string;
  transportMode?: TransportMode;
  trailerNumber?: string;
  containerNumber?: string;
  dispatchType?: DispatchType;
  customerId?: string;
  deliveryAddress?: string;
  supplierId?: string;
  itemCategoryId?: string;
  driverName?: string;
  driverMobile?: string;
  driverLicenseNo?: string;
  helperName?: string;
  helperMobile?: string;
  vehicleCapacity?: number;
  expectedLoadWeight?: number;
  sealNumber?: string;
  gpsAvailable?: boolean;
  purpose?: string;
  expectedExitTime?: string;
  loadingBay?: string;
  remarks?: string;
  currencyMasterId?: string;
  items?: GateEntryItemInput[];
}

export interface UpdateGateEntryInput extends CreateGateEntryInput {
  gateEntryStatus?: GateEntryStatus;
}

export interface GateEntryEditItem {
  itemId: string;
  quantity: number | null;
  uomId: string | null;
}

export interface GateEntryEditDetail {
  id: string;
  organizationId: string;
  branchId: string;
  entryType: EntryType;
  gateEntryNo: string;
  entryDateTime: Date;
  securityOfficer: string | null;
  vehicleId: string;
  vehicleTypeId: string | null;
  transportCompanyId: string | null;
  transportMode: TransportMode | null;
  trailerNumber: string | null;
  containerNumber: string | null;
  dispatchType: DispatchType | null;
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
  expectedExitTime: Date | null;
  loadingBay: string | null;
  remarks: string | null;
  currencyMasterId: string | null;
  gateEntryStatus: GateEntryStatus;
  items: GateEntryEditItem[];
}

export interface GateEntryAuditEntry {
  id: string;
  action: string;
  previousStatus: GateEntryStatus | null;
  newStatus: GateEntryStatus | null;
  performedByName: string | null;
  performedAt: Date;
  remarks: string | null;
}

export interface GateEntryViewItem {
  itemId: string;
  itemCode: string;
  itemName: string;
  quantity: number | null;
  uomCode: string | null;
}

export interface GateEntryViewDetail extends Omit<GateEntryEditDetail, 'items'> {
  organizationName: string;
  organizationCode: string;
  branchName: string;
  vehicleNo: string;
  vehicleTypeName: string | null;
  transportCompanyName: string | null;
  customerName: string | null;
  supplierName: string | null;
  itemCategoryName: string | null;
  currencyCode: string | null;
  currencySymbol: string | null;
  items: GateEntryViewItem[];
  auditHistory: GateEntryAuditEntry[];
  createdAt: Date;
  updatedAt: Date;
}
