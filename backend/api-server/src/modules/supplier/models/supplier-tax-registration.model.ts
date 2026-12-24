export interface SupplierTaxRegistration {
  id: string;
  supplierId: string;
  taxTypeId: string;
  registrationNumber: string | null;
  effectiveDate: string | null;
  expiryDate: string | null;
  createdAt: Date;
  updatedAt: Date;
}
