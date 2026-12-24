export interface Role {
  id: string;
  roleCode: string;
  roleName: string;
  description: string | null;
  isSystem: boolean;
}
