import { platformSettingsService } from '../platform/platform.container';
import { supplierService } from '../supplier/supplier.container';
import { transportCompanyRepository } from './repositories/implementations/postgres-transport-company.repository';
import { TransportCompanyService } from './services/transport-company.service';

export const transportCompanyService = new TransportCompanyService(transportCompanyRepository, supplierService, platformSettingsService);
