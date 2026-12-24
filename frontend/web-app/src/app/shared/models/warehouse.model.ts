export type WarehouseStatus = 'active' | 'inactive';

export interface CreateWarehouseAddressRequest {
  addressLine1: string;
  addressLine2?: string;
  countryCode: string;
  stateId: string;
  district?: string;
  city: string;
  postalCode?: string;
}

export interface CreateWarehouseContactRequest {
  contactPerson: string;
  mobileNumber?: string;
  email?: string;
  landlineNumber?: string;
}

export interface CreateWarehouseRequest {
  organizationId: string;
  branchId: string;
  warehouseCode: string;
  warehouseName: string;
  warehouseTypeId: string;
  warehouseDescription?: string;
  addresses: CreateWarehouseAddressRequest[];
  contacts: CreateWarehouseContactRequest[];
  isDefault: boolean;
  storageLocationTrackingEnabled: boolean;
  allowMultipleProducts: boolean;
  allowNegativeStock: boolean;
  capacity?: number;
  capacityUomId?: string;
  remarks?: string;
}

export interface UpdateWarehouseRequest extends CreateWarehouseRequest {
  warehouseStatus?: WarehouseStatus;
}

/** Full editable detail for the warehouse setup form's edit mode. */
export interface WarehouseEditDetail extends CreateWarehouseRequest {
  id: string;
  warehouseStatus: WarehouseStatus;
}

export interface WarehouseAddressView {
  addressLine1: string;
  addressLine2: string | null;
  countryName: string;
  stateName: string;
  district: string | null;
  city: string;
  postalCode: string | null;
  isPrimary: boolean;
}

export interface WarehouseContactView {
  contactPerson: string;
  mobileNumber: string | null;
  email: string | null;
  landlineNumber: string | null;
  isPrimary: boolean;
}

/** Fully name-resolved, read-only warehouse detail - everything the View page shows. */
export interface WarehouseViewDetail {
  id: string;
  organizationName: string;
  organizationCode: string;
  branchName: string;
  branchCode: string;
  warehouseCode: string;
  warehouseName: string;
  warehouseTypeName: string;
  warehouseDescription: string | null;
  addresses: WarehouseAddressView[];
  contacts: WarehouseContactView[];
  isDefault: boolean;
  storageLocationTrackingEnabled: boolean;
  allowMultipleProducts: boolean;
  allowNegativeStock: boolean;
  capacity: number | null;
  capacityUomName: string | null;
  warehouseStatus: WarehouseStatus;
  remarks: string | null;
  storageLocationCount: number;
  createdAt: string;
  updatedAt: string;
}

/** A warehouse row for the warehouse list page. */
export interface WarehouseListItem {
  id: string;
  warehouseCode: string;
  warehouseName: string;
  organizationId: string;
  organizationName: string;
  branchId: string;
  branchName: string;
  warehouseTypeName: string;
  city: string;
  isDefault: boolean;
  warehouseStatus: WarehouseStatus;
  createdAt: string;
}

export interface WarehouseListFilters {
  search?: string;
  organizationId?: string;
  branchId?: string;
  warehouseTypeId?: string;
  warehouseStatus?: WarehouseStatus;
  isDefault?: boolean;
  createdAtFrom?: string;
  createdAtTo?: string;
}

export type WarehouseListSortColumn =
  | 'warehouseCode'
  | 'warehouseName'
  | 'organizationName'
  | 'branchName'
  | 'warehouseTypeName'
  | 'city'
  | 'warehouseStatus'
  | 'createdAt';

export interface WarehouseListQuery {
  filters: WarehouseListFilters;
  sortColumn: WarehouseListSortColumn;
  sortDirection: 'asc' | 'desc';
  page: number;
  pageSize: number;
}

export interface WarehouseListResult {
  items: WarehouseListItem[];
  totalCount: number;
}

export interface WarehouseSummaryCounts {
  total: number;
  active: number;
  inactive: number;
}

export interface WarehouseOption {
  id: string;
  warehouseCode: string;
  warehouseName: string;
}
