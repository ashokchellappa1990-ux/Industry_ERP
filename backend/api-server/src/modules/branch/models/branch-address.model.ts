export interface BranchAddress {
  id: string;
  branchId: string;
  addressLine1: string;
  addressLine2: string | null;
  countryCode: string;
  stateId: string;
  district: string | null;
  city: string;
  postalCode: string;
  latitude: number | null;
  longitude: number | null;
  isPrimary: boolean;
  createdAt: Date;
  updatedAt: Date;
}
