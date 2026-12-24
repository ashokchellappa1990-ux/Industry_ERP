import type { SupplierAddress } from '../../models/supplier-address.model';
import type { CreateSupplierAddressInput } from '../../types/supplier.types';

export interface SupplierAddressRepository {
  create(supplierId: string, input: CreateSupplierAddressInput, isPrimary: boolean): Promise<SupplierAddress>;
  findAllBySupplierId(supplierId: string): Promise<SupplierAddress[]>;
  deleteAllBySupplierId(supplierId: string): Promise<void>;
}
