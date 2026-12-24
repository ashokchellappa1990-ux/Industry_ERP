import type { OrganizationContact } from '../../models/organization-contact.model';
import type { CreateContactInput } from '../../types/organization.types';

export interface OrganizationContactRepository {
  create(organizationId: string, input: CreateContactInput, isPrimary: boolean): Promise<OrganizationContact>;
  findAllByOrganizationId(organizationId: string): Promise<OrganizationContact[]>;
  deleteAllByOrganizationId(organizationId: string): Promise<void>;
}
