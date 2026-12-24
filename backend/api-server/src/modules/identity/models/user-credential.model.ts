export interface UserCredential {
  id: string;
  userId: string;
  passwordHash: string;
  passwordChangedAt: Date | null;
  mustChangePassword: boolean;
  createdAt: Date;
  updatedAt: Date;
}
