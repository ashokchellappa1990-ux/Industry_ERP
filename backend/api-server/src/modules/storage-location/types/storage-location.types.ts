import type { StorageLocationStatus } from '../models/storage-location.model';

export interface CreateStorageLocationInput {
  organizationId: string;
  branchId: string;
  warehouseId?: string;
  storageLocationCode: string;
  storageLocationName: string;
  storageLocationTypeId: string;
  description?: string;
  parentStorageLocationId?: string;
  capacity?: number;
  capacityUomId?: string;
  inventoryTrackingEnabled: boolean;
  allowMultipleProducts: boolean;
  allowNegativeStock: boolean;
  remarks?: string;
}

export interface UpdateStorageLocationInput extends CreateStorageLocationInput {
  storageLocationStatus?: StorageLocationStatus;
}

/** Fully name-resolved storage location detail for read-only viewing. */
export interface StorageLocationViewDetail {
  id: string;
  organizationName: string;
  organizationCode: string;
  branchName: string;
  branchCode: string;
  warehouseName: string | null;
  storageLocationCode: string;
  storageLocationName: string;
  storageLocationTypeName: string;
  description: string | null;
  parentStorageLocationName: string | null;
  capacity: number | null;
  capacityUomName: string | null;
  inventoryTrackingEnabled: boolean;
  allowMultipleProducts: boolean;
  allowNegativeStock: boolean;
  storageLocationStatus: StorageLocationStatus;
  remarks: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/** Full editable detail for pre-filling the Add/Edit Storage Location form. */
export interface StorageLocationEditDetail extends CreateStorageLocationInput {
  id: string;
  storageLocationStatus: StorageLocationStatus;
}
