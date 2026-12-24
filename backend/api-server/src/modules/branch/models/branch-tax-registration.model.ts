export interface BranchTaxRegistration {
  id: string;
  branchId: string;
  taxTypeId: string;
  registrationNumber: string | null;
  effectiveDate: string | null;
  expiryDate: string | null;
  createdAt: Date;
  updatedAt: Date;
}
