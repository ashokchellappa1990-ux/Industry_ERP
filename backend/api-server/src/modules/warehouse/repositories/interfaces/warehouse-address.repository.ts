import type { WarehouseAddress } from '../../models/warehouse-address.model';
import type { CreateWarehouseAddressInput } from '../../types/warehouse.types';

export interface WarehouseAddressRepository {
  create(warehouseId: string, input: CreateWarehouseAddressInput, isPrimary: boolean): Promise<WarehouseAddress>;
  findAllByWarehouseId(warehouseId: string): Promise<WarehouseAddress[]>;
  deleteAllByWarehouseId(warehouseId: string): Promise<void>;
}
