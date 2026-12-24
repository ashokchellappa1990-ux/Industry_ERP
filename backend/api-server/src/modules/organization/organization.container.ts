import { branchService } from '../branch/branch.container';
import { platformSettingsService } from '../platform/platform.container';
import { organizationRepository } from './repositories/implementations/postgres-organization.repository';
import { roleRepository } from './repositories/implementations/postgres-role.repository';
import { tenantRepository } from './repositories/implementations/postgres-tenant.repository';
import { OrganizationLogoService } from './services/organization-logo.service';
import { OrganizationSetupService } from './services/organization-setup.service';

export const organizationSetupService = new OrganizationSetupService(
  organizationRepository,
  platformSettingsService,
  roleRepository,
  tenantRepository,
  branchService,
);
export const organizationLogoService = new OrganizationLogoService(organizationRepository);
