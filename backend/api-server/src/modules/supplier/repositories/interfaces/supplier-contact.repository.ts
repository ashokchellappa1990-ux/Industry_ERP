import type { SupplierContact } from '../../models/supplier-contact.model';
import type { CreateSupplierContactInput } from '../../types/supplier.types';

export interface SupplierContactRepository {
  create(supplierId: string, input: CreateSupplierContactInput, isPrimary: boolean): Promise<SupplierContact>;
  findAllBySupplierId(supplierId: string): Promise<SupplierContact[]>;
  deleteAllBySupplierId(supplierId: string): Promise<void>;
}
