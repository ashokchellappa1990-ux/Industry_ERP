export interface CustomerTaxRegistration {
  id: string;
  customerId: string;
  taxTypeId: string;
  registrationNumber: string | null;
  effectiveDate: string | null;
  expiryDate: string | null;
  createdAt: Date;
  updatedAt: Date;
}
