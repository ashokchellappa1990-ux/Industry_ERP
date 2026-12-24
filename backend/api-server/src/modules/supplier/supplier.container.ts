import { platformSettingsService } from '../platform/platform.container';
import { supplierRepository } from './repositories/implementations/postgres-supplier.repository';
import { SupplierService } from './services/supplier.service';

export const supplierService = new SupplierService(supplierRepository, platformSettingsService);
