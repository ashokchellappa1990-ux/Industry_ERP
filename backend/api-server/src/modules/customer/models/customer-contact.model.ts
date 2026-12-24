export interface CustomerContact {
  id: string;
  customerId: string;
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
