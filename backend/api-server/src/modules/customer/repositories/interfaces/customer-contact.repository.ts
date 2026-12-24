import type { CustomerContact } from '../../models/customer-contact.model';
import type { CreateCustomerContactInput } from '../../types/customer.types';

export interface CustomerContactRepository {
  create(customerId: string, input: CreateCustomerContactInput, isPrimary: boolean): Promise<CustomerContact>;
  findAllByCustomerId(customerId: string): Promise<CustomerContact[]>;
  deleteAllByCustomerId(customerId: string): Promise<void>;
}
