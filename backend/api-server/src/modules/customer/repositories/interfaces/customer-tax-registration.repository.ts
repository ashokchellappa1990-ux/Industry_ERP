import type { CustomerTaxRegistration } from '../../models/customer-tax-registration.model';
import type { CreateCustomerTaxRegistrationInput } from '../../types/customer.types';

export interface CustomerTaxRegistrationRepository {
  create(customerId: string, input: CreateCustomerTaxRegistrationInput): Promise<CustomerTaxRegistration>;
  findAllByCustomerId(customerId: string): Promise<CustomerTaxRegistration[]>;
  deleteAllByCustomerId(customerId: string): Promise<void>;
  findDuplicateRegistrationNumberInOrganization(
    organizationId: string,
    taxTypeId: string,
    registrationNumber: string,
    excludeCustomerId: string | null,
  ): Promise<string | null>;
}
