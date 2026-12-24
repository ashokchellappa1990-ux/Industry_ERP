export interface OrganizationAddress {
  id: string;
  organizationId: string;
  addressTypeId: string;
  addressLine1: string;
  addressLine2: string | null;
  countryCode: string;
  stateId: string;
  city: string;
  postalCode: string;
  landmark: string | null;
  isPrimary: boolean;
  createdAt: Date;
  updatedAt: Date;
}
