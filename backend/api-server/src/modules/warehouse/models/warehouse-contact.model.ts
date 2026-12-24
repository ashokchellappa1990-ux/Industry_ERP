export interface WarehouseContact {
  id: string;
  warehouseId: string;
  contactPerson: string;
  mobileNumber: string | null;
  email: string | null;
  landlineNumber: string | null;
  isPrimary: boolean;
  createdAt: Date;
  updatedAt: Date;
}
