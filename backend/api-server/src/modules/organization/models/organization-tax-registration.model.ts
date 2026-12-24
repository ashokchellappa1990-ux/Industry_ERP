export interface OrganizationTaxRegistration {
  id: string;
  organizationId: string;
  taxTypeId: string;
  registrationNumber: string | null;
  registrationStatusId: string;
  effectiveDate: string | null;
  expiryDate: string | null;
  createdAt: Date;
  updatedAt: Date;
}
