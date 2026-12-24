import type { CustomerAddress } from '../../models/customer-address.model';
import type { CreateCustomerAddressInput } from '../../types/customer.types';

export interface CustomerAddressRepository {
  create(customerId: string, input: CreateCustomerAddressInput, isPrimary: boolean): Promise<CustomerAddress>;
  findAllByCustomerId(customerId: string): Promise<CustomerAddress[]>;
  deleteAllByCustomerId(customerId: string): Promise<void>;
}
