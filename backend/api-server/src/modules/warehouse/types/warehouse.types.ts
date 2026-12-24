import type { WarehouseStatus } from '../models/warehouse.model';

export interface CreateWarehouseAddressInput {
  addressLine1: string;
  addressLine2?: string;
  countryCode: string;
  stateId: string;
  district?: string;
  city: string;
  postalCode?: string;
}

export interface CreateWarehouseContactInput {
  contactPerson: string;
  mobileNumber?: string;
  email?: string;
  landlineNumber?: string;
}

export interface CreateWarehouseInput {
  organizationId: string;
  branchId: string;
  warehouseCode: string;
  warehouseName: string;
  warehouseTypeId: string;
  warehouseDescription?: string;
  addresses: CreateWarehouseAddressInput[];
  contacts: CreateWarehouseContactInput[];
  isDefault: boolean;
  storageLocationTrackingEnabled: boolean;
  allowMultipleProducts: boolean;
  allowNegativeStock: boolean;
  capacity?: number;
  capacityUomId?: string;
  remarks?: string;
}

export interface UpdateWarehouseInput extends CreateWarehouseInput {
  warehouseStatus?: WarehouseStatus;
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

/** Fully name-resolved warehouse detail for read-only viewing. */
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
  createdAt: Date;
  updatedAt: Date;
}

/** Full editable detail for pre-filling the Add/Edit Warehouse form. */
export interface WarehouseEditDetail extends CreateWarehouseInput {
  id: string;
  warehouseStatus: WarehouseStatus;
}
