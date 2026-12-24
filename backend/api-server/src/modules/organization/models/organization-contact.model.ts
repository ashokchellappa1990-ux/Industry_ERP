export interface OrganizationContact {
  id: string;
  organizationId: string;
  contactPerson: string;
  email: string | null;
  mobileNumber: string;
  alternateMobileNumber: string | null;
  isPrimary: boolean;
  createdAt: Date;
  updatedAt: Date;
}
