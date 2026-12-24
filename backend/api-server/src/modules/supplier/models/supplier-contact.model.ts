export interface SupplierContact {
  id: string;
  supplierId: string;
  contactPerson: string;
  designation: string | null;
  mobileNumber: string | null;
  alternateMobileNumber: string | null;
  email: string | null;
  landlineNumber: string | null;
  isPrimary: boolean;
  createdAt: Date;
  updatedAt: Date;
}
