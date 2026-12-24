export interface WarehouseAddress {
  id: string;
  warehouseId: string;
  addressLine1: string;
  addressLine2: string | null;
  countryCode: string;
  stateId: string;
  district: string | null;
  city: string;
  postalCode: string | null;
  isPrimary: boolean;
  createdAt: Date;
  updatedAt: Date;
}
