import type { OrganizationStatus } from '../../../organization/models/organization.model';
import type { GeneralSettings } from '../../models/general-settings.model';
import type { UpdateGeneralSettingsInput } from '../../types/general-settings.types';

export interface AccessibleOrganization {
  id: string;
  organizationCode: string;
  organizationName: string;
  organizationStatus: OrganizationStatus;
  tenantId: string;
}

export interface GeneralSettingsRepository {
  findAccessibleOrganizationForUser(organizationId: string, userId: string): Promise<AccessibleOrganization | null>;
  getOrCreate(organizationId: string, userId: string): Promise<GeneralSettings>;
  update(input: UpdateGeneralSettingsInput, userId: string): Promise<GeneralSettings>;
}
