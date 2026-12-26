export interface CreateFirstWeighmentInput {
  gateEntryId: string;
  weighbridgeId?: string;
  tareWeight?: number;
  grossWeight?: number;
  operator?: string;
  supplierSlipNetWeight?: number;
  weightSlipRefNumber?: string;
  inventoryMovementStorageLocationId?: string;
  itemId?: string;
  remarks?: string;
}

export interface UpdateFirstWeighmentInput {
  weighbridgeId?: string;
  tareWeight?: number;
  grossWeight?: number;
  operator?: string;
  supplierSlipNetWeight?: number;
  weightSlipRefNumber?: string;
  inventoryMovementStorageLocationId?: string;
  itemId?: string;
  remarks?: string;
}
