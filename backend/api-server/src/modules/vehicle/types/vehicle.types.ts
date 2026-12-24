import type { VehicleOwnerType, VehicleStatus } from '../models/vehicle.model';

export interface CreateVehicleInput {
  organizationId: string;
  /** Omitted/undefined = "Associated With: Whole Organization"; set = "Associated With: Specific Branch". */
  branchId?: string;
  ownerType: VehicleOwnerType;
  vehicleNo: string;
  // Full "Own" profile fields - all optional regardless of ownerType, per the feature spec's own
  // validation rules (only vehicleNo is required).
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

export interface UpdateVehicleInput extends CreateVehicleInput {
  vehicleStatus?: VehicleStatus;
}

/** Fully name-resolved vehicle detail for read-only viewing. */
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
  createdAt: Date;
  updatedAt: Date;
}

/** Full editable detail for pre-filling the Add/Edit Vehicle form. */
export interface VehicleEditDetail extends CreateVehicleInput {
  id: string;
  vehicleStatus: VehicleStatus;
}
