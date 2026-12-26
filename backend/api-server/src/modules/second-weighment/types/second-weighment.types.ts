export interface CreateSecondWeighmentInput {
  gateEntryId: string;
  weighbridgeId?: string;
  tareWeight?: number;
  grossWeight?: number;
  operator?: string;
  remarks?: string;
}

export interface UpdateSecondWeighmentInput {
  weighbridgeId?: string;
  tareWeight?: number;
  grossWeight?: number;
  operator?: string;
  remarks?: string;
}
