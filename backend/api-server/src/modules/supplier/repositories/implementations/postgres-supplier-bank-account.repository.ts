import type { DatabaseClient } from '../../../../core/database/connection/database-client.interface';
import { queryExecutor } from '../../../../core/database/query-executor/query-executor';
import type { BankAccountStatus, SupplierBankAccountMasked } from '../../models/supplier-bank-account.model';
import { SupplierBankAccountQueries } from '../../queries/supplier-bank-account.queries';
import type { CreateBankAccountInput } from '../../types/supplier.types';
import type { SupplierBankAccountRepository } from '../interfaces/supplier-bank-account.repository';

interface BankAccountRow {
  id: string;
  supplier_id: string;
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

function mapRowToMasked(row: BankAccountRow): SupplierBankAccountMasked {
  return {
    id: row.id,
    supplierId: row.supplier_id,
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

export class PostgresSupplierBankAccountRepository implements SupplierBankAccountRepository {
  constructor(private readonly db: DatabaseClient) {}

  async create(supplierId: string, input: CreateBankAccountInput): Promise<SupplierBankAccountMasked> {
    const trimmedAccountNumber = input.accountNumber.trim();
    const last4 = trimmedAccountNumber.slice(-4);

    const result = await this.db.query<{ id: string; account_type_id: string; account_purpose_id: string; country_code: string }>(
      SupplierBankAccountQueries.create,
      [
        supplierId,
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
    const [withNames] = await this.findAllBySupplierId(supplierId).then((accounts) => accounts.filter((account) => account.id === created.id));
    return withNames;
  }

  async findAllBySupplierId(supplierId: string): Promise<SupplierBankAccountMasked[]> {
    const result = await this.db.query<BankAccountRow>(SupplierBankAccountQueries.findAllBySupplierId, [supplierId]);
    return result.rows.map(mapRowToMasked);
  }

  async deleteAllBySupplierId(supplierId: string): Promise<void> {
    await this.db.query(SupplierBankAccountQueries.deleteAllBySupplierId, [supplierId]);
  }

  async findFullNumberByIdForUser(bankAccountId: string, userId: string): Promise<{ accountNumber: string; supplierId: string } | null> {
    const result = await this.db.query<{ account_number: string; supplier_id: string }>(SupplierBankAccountQueries.findFullByIdForUser, [
      bankAccountId,
      userId,
    ]);
    const row = result.rows[0];
    if (!row) return null;
    return { accountNumber: row.account_number, supplierId: row.supplier_id };
  }
}

export const supplierBankAccountRepository: SupplierBankAccountRepository = new PostgresSupplierBankAccountRepository(queryExecutor);
