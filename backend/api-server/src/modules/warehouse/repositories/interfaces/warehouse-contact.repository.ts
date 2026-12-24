import type { WarehouseContact } from '../../models/warehouse-contact.model';
import type { CreateWarehouseContactInput } from '../../types/warehouse.types';

export interface WarehouseContactRepository {
  create(warehouseId: string, input: CreateWarehouseContactInput, isPrimary: boolean): Promise<WarehouseContact>;
  findAllByWarehouseId(warehouseId: string): Promise<WarehouseContact[]>;
  deleteAllByWarehouseId(warehouseId: string): Promise<void>;
}
