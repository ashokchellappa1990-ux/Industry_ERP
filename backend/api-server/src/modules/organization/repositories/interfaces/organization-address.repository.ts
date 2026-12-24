import type { OrganizationAddress } from '../../models/organization-address.model';
import type { CreateAddressInput } from '../../types/organization.types';

export interface OrganizationAddressRepository {
  create(organizationId: string, input: CreateAddressInput, isPrimary: boolean): Promise<OrganizationAddress>;
  findAllByOrganizationId(organizationId: string): Promise<OrganizationAddress[]>;
  deleteAllByOrganizationId(organizationId: string): Promise<void>;
}
