import type { SupplierBankAccountMasked } from '../../models/supplier-bank-account.model';
import type { CreateBankAccountInput } from '../../types/supplier.types';

export interface SupplierBankAccountRepository {
  create(supplierId: string, input: CreateBankAccountInput): Promise<SupplierBankAccountMasked>;
  findAllBySupplierId(supplierId: string): Promise<SupplierBankAccountMasked[]>;
  deleteAllBySupplierId(supplierId: string): Promise<void>;
  findFullNumberByIdForUser(bankAccountId: string, userId: string): Promise<{ accountNumber: string; supplierId: string } | null>;
}
