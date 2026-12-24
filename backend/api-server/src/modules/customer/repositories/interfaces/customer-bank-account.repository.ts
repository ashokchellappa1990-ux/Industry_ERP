import type { CustomerBankAccountMasked } from '../../models/customer-bank-account.model';
import type { CreateBankAccountInput } from '../../types/customer.types';

export interface CustomerBankAccountRepository {
  create(customerId: string, input: CreateBankAccountInput): Promise<CustomerBankAccountMasked>;
  findAllByCustomerId(customerId: string): Promise<CustomerBankAccountMasked[]>;
  deleteAllByCustomerId(customerId: string): Promise<void>;
  findFullNumberByIdForUser(bankAccountId: string, userId: string): Promise<{ accountNumber: string; customerId: string } | null>;
}
