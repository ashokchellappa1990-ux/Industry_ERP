import type { OrganizationStatus } from '../../../organization/models/organization.model';
import type { PurchaseConfig } from '../../models/purchase-config.model';
import type { UpdatePurchaseConfigInput } from '../../types/purchase-config.types';

export interface AccessibleOrganization {
  id: string;
  organizationCode: string;
  organizationName: string;
  organizationStatus: OrganizationStatus;
  tenantId: string;
}

export interface PurchaseConfigRepository {
  findAccessibleOrganizationForUser(organizationId: string, userId: string): Promise<AccessibleOrganization | null>;
  getOrCreate(organizationId: string, userId: string): Promise<PurchaseConfig>;
  update(input: UpdatePurchaseConfigInput, userId: string): Promise<PurchaseConfig>;
}
