import { supplierPpConfigRepository } from './repositories/implementations/postgres-supplier-pp-config.repository';
import { SupplierPpConfigService } from './services/supplier-pp-config.service';

export const supplierPpConfigService = new SupplierPpConfigService(supplierPpConfigRepository);
