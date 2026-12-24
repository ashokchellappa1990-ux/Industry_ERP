import type { OrganizationTaxRegistration } from '../../models/organization-tax-registration.model';
import type { CreateTaxRegistrationInput } from '../../types/organization.types';

export interface OrganizationTaxRegistrationRepository {
  create(organizationId: string, input: CreateTaxRegistrationInput): Promise<OrganizationTaxRegistration>;
  findAllByOrganizationId(organizationId: string): Promise<OrganizationTaxRegistration[]>;
  deleteAllByOrganizationId(organizationId: string): Promise<void>;
}
