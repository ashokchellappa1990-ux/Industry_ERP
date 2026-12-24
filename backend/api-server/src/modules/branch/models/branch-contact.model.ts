export interface BranchContact {
  id: string;
  branchId: string;
  contactPerson: string;
  designation: string | null;
  mobileNumber: string;
  alternateMobileNumber: string | null;
  email: string | null;
  landlineNumber: string | null;
  isPrimary: boolean;
  createdAt: Date;
  updatedAt: Date;
}
