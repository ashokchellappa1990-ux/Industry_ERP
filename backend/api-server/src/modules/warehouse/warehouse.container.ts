import { platformSettingsService } from '../platform/platform.container';
import { warehouseRepository } from './repositories/implementations/postgres-warehouse.repository';
import { WarehouseService } from './services/warehouse.service';

export const warehouseService = new WarehouseService(warehouseRepository, platformSettingsService);
