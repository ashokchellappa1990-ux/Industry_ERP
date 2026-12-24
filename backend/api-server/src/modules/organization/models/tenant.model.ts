export type TenantStatus = 'active' | 'inactive' | 'suspended';

export interface Tenant {
  id: string;
  tenantCode: string;
  tenantName: string;
  tenantStatus: TenantStatus;
  createdAt: Date;
  updatedAt: Date;
}
