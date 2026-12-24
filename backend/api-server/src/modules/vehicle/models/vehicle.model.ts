export type VehicleStatus = 'active' | 'inactive';
export type VehicleOwnerType = 'Own' | 'Hired' | 'Transporter' | 'Supplier' | 'Contract' | 'Customer';

export interface Vehicle {
  id: string;
  organizationId: string;
  tenantId: string;
  branchId: string | null;
  ownerType: VehicleOwnerType;
  vehicleNo: string;
  vehicleTypeId: string | null;
  vehicleCategory: string | null;
  make: string | null;
  model: string | null;
  manufacturingYear: number | null;
  registrationDate: string | null;
  vehicleStatus: VehicleStatus;
  capacity: string;
  capacityUnit: string | null;
  numberOfAxles: number | null;
  bodyTypeId: string | null;
  fuelTypeId: string | null;
  engineNumber: string | null;
  chassisNumber: string | null;
  colour: string | null;
  transportCompanyId: string | null;
  contractReference: string | null;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  rfidTagNo: string | null;
  gpsDeviceId: string | null;
  fastagId: string | null;
  registrationNo: string | null;
  registrationValidUpto: string | null;
  insuranceNo: string | null;
  insuranceValidUpto: string | null;
  fitnessNo: string | null;
  fitnessValidUpto: string | null;
  pollutionNo: string | null;
  pollutionValidUpto: string | null;
  permitNo: string | null;
  permitValidUpto: string | null;
  remarks: string | null;
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/** A vehicle row for the vehicle list page, with master/party names resolved for display. */
export interface VehicleListItem {
  id: string;
  vehicleNo: string;
  organizationId: string;
  organizationName: string;
  organizationCode: string;
  branchId: string | null;
  branchName: string | null;
  ownerType: VehicleOwnerType;
  vehicleTypeId: string | null;
  vehicleTypeName: string | null;
  capacity: string;
  capacityUnit: string | null;
  transportCompanyId: string | null;
  transportCompanyName: string | null;
  vehicleStatus: VehicleStatus;
  createdAt: Date;
}

export interface VehicleListFilters {
  search?: string;
  organizationId?: string;
  branchId?: string;
  ownerType?: VehicleOwnerType;
  transportCompanyId?: string;
  vehicleStatus?: VehicleStatus;
  createdAtFrom?: string;
  createdAtTo?: string;
}

export const VEHICLE_LIST_SORTABLE_COLUMNS = {
  vehicleNo: 'v.vehicle_no',
  organizationName: 'o.organization_name',
  ownerType: 'v.owner_type',
  capacity: 'v.capacity',
  vehicleStatus: 'v.vehicle_status',
  createdAt: 'v.created_at',
} as const;

export type VehicleListSortColumn = keyof typeof VEHICLE_LIST_SORTABLE_COLUMNS;

export interface VehicleListQuery {
  filters: VehicleListFilters;
  sortColumn: VehicleListSortColumn;
  sortDirection: 'asc' | 'desc';
  page: number;
  pageSize: number;
}

export interface VehicleListResult {
  items: VehicleListItem[];
  totalCount: number;
}

export interface VehicleSummaryCounts {
  total: number;
  active: number;
  inactive: number;
}
