import { platformSettingsService } from '../platform/platform.container';
import { customerRepository } from './repositories/implementations/postgres-customer.repository';
import { CustomerService } from './services/customer.service';

export const customerService = new CustomerService(customerRepository, platformSettingsService);
