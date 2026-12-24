import type { DatabaseClient } from '../../../../core/database/connection/database-client.interface';
import { queryExecutor } from '../../../../core/database/query-executor/query-executor';
import type { BankAccountStatus, CustomerBankAccountMasked } from '../../models/customer-bank-account.model';
import { CustomerBankAccountQueries } from '../../queries/customer-bank-account.queries';
import type { CreateBankAccountInput } from '../../types/customer.types';
import type { CustomerBankAccountRepository } from '../interfaces/customer-bank-account.repository';

interface BankAccountRow {
  id: string;
  customer_id: string;
  bank_name: string;
  bank_branch_name: string;
  account_holder_name: string;
  account_number: string;
  account_number_last4: string;
  account_type_id: string;
  account_type_name: string;
  ifsc_code: string | null;
  swift_code: string | null;
  micr_code: string | null;
  bank_address: string | null;
  country_code: string;
  country_name: string;
  currency_code: string;
  account_purpose_id: string;
  account_purpose_name: string;
  is_primary_account: boolean;
  account_status: BankAccountStatus;
  remarks: string | null;
  created_at: Date;
  updated_at: Date;
}

function maskAccountNumber(last4: string): string {
  return `\u2022\u2022\u2022\u2022 ${last4}`;
}

function mapRowToMasked(row: BankAccountRow): CustomerBankAccountMasked {
  return {
    id: row.id,
    customerId: row.customer_id,
    bankName: row.bank_name,
    bankBranchName: row.bank_branch_name,
    accountHolderName: row.account_holder_name,
    accountNumberLast4: row.account_number_last4,
    maskedAccountNumber: maskAccountNumber(row.account_number_last4),
    accountTypeId: row.account_type_id,
    accountTypeName: row.account_type_name,
    ifscCode: row.ifsc_code,
    swiftCode: row.swift_code,
    micrCode: row.micr_code,
    bankAddress: row.bank_address,
    countryCode: row.country_code,
    countryName: row.country_name,
    currencyCode: row.currency_code,
    accountPurposeId: row.account_purpose_id,
    accountPurposeName: row.account_purpose_name,
    isPrimaryAccount: row.is_primary_account,
    accountStatus: row.account_status,
    remarks: row.remarks,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class PostgresCustomerBankAccountRepository implements CustomerBankAccountRepository {
  constructor(private readonly db: DatabaseClient) {}

  async create(customerId: string, input: CreateBankAccountInput): Promise<CustomerBankAccountMasked> {
    const trimmedAccountNumber = input.accountNumber.trim();
    const last4 = trimmedAccountNumber.slice(-4);

    const result = await this.db.query<{ id: string; account_type_id: string; account_purpose_id: string; country_code: string }>(
      CustomerBankAccountQueries.create,
      [
        customerId,
        input.bankName,
        input.bankBranchName,
        input.accountHolderName,
        trimmedAccountNumber,
        last4,
        input.accountTypeId,
        input.ifscCode ?? null,
        input.swiftCode ?? null,
        input.micrCode ?? null,
        input.bankAddress ?? null,
        input.countryCode,
        input.currencyCode,
        input.accountPurposeId,
        input.isPrimaryAccount,
        input.accountStatus ?? 'active',
        input.remarks ?? null,
      ],
    );

    const created = result.rows[0];
    const [withNames] = await this.findAllByCustomerId(customerId).then((accounts) => accounts.filter((account) => account.id === created.id));
    return withNames;
  }

  async findAllByCustomerId(customerId: string): Promise<CustomerBankAccountMasked[]> {
    const result = await this.db.query<BankAccountRow>(CustomerBankAccountQueries.findAllByCustomerId, [customerId]);
    return result.rows.map(mapRowToMasked);
  }

  async deleteAllByCustomerId(customerId: string): Promise<void> {
    await this.db.query(CustomerBankAccountQueries.deleteAllByCustomerId, [customerId]);
  }

  async findFullNumberByIdForUser(bankAccountId: string, userId: string): Promise<{ accountNumber: string; customerId: string } | null> {
    const result = await this.db.query<{ account_number: string; customer_id: string }>(CustomerBankAccountQueries.findFullByIdForUser, [
      bankAccountId,
      userId,
    ]);
    const row = result.rows[0];
    if (!row) return null;
    return { accountNumber: row.account_number, customerId: row.customer_id };
  }
}

export const customerBankAccountRepository: CustomerBankAccountRepository = new PostgresCustomerBankAccountRepository(queryExecutor);
