export type VehicleStatus = 'active' | 'inactive';
export type VehicleOwnerType = 'Own' | 'Hired' | 'Transporter' | 'Supplier' | 'Contract' | 'Customer';

export interface CreateVehicleRequest {
  organizationId: string;
  /** Omitted = "Associated With: Whole Organization"; set = "Associated With: Specific Branch". */
  branchId?: string;
  ownerType: VehicleOwnerType;
  vehicleNo: string;
  vehicleTypeId?: string;
  vehicleCategory?: string;
  make?: string;
  model?: string;
  manufacturingYear?: number;
  registrationDate?: string;
  capacity?: number;
  capacityUnit?: string;
  numberOfAxles?: number;
  bodyTypeId?: string;
  fuelTypeId?: string;
  engineNumber?: string;
  chassisNumber?: string;
  colour?: string;
  transportCompanyId?: string;
  contractReference?: string;
  effectiveFrom?: string;
  effectiveTo?: string;
  rfidTagNo?: string;
  gpsDeviceId?: string;
  fastagId?: string;
  registrationNo?: string;
  registrationValidUpto?: string;
  insuranceNo?: string;
  insuranceValidUpto?: string;
  fitnessNo?: string;
  fitnessValidUpto?: string;
  pollutionNo?: string;
  pollutionValidUpto?: string;
  permitNo?: string;
  permitValidUpto?: string;
  remarks?: string;
}

export interface UpdateVehicleRequest extends CreateVehicleRequest {
  vehicleStatus?: VehicleStatus;
}

/** Full editable detail for the vehicle setup form's edit mode. */
export interface VehicleEditDetail extends CreateVehicleRequest {
  id: string;
  vehicleStatus: VehicleStatus;
}

/** Fully name-resolved, read-only vehicle detail - everything the View page shows. */
export interface VehicleViewDetail {
  id: string;
  organizationName: string;
  organizationCode: string;
  branchName: string | null;
  ownerType: VehicleOwnerType;
  vehicleNo: string;
  vehicleTypeName: string | null;
  vehicleCategory: string | null;
  make: string | null;
  model: string | null;
  manufacturingYear: number | null;
  registrationDate: string | null;
  vehicleStatus: VehicleStatus;
  capacity: string;
  capacityUnit: string | null;
  numberOfAxles: number | null;
  bodyTypeName: string | null;
  fuelTypeName: string | null;
  engineNumber: string | null;
  chassisNumber: string | null;
  colour: string | null;
  transportCompanyName: string | null;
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
  createdAt: string;
  updatedAt: string;
}

/** A vehicle row for the list page. */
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
  createdAt: string;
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

export type VehicleListSortColumn = 'vehicleNo' | 'organizationName' | 'ownerType' | 'capacity' | 'vehicleStatus' | 'createdAt';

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
