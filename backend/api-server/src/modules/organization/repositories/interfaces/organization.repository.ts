import type { Organization, OrganizationListItem, OrganizationSummary } from '../../models/organization.model';
import type { OrganizationLogoMeta } from '../../models/organization-logo.model';
import type { CreateOrganizationInput, UpdateOrganizationInput } from '../../types/organization.types';

export interface OrganizationRepository {
  create(tenantId: string, input: CreateOrganizationInput): Promise<Organization>;
  update(organizationId: string, input: UpdateOrganizationInput): Promise<Organization>;
  findByUserId(userId: string): Promise<Organization | null>;
  findSummaryByUserId(userId: string): Promise<OrganizationSummary | null>;
  findAllByUserId(userId: string): Promise<OrganizationListItem[]>;
  findLogoMetaByUserId(userId: string): Promise<OrganizationLogoMeta | null>;
  updateLogo(organizationId: string, fileName: string, mimeType: string, sizeBytes: number): Promise<void>;
}
