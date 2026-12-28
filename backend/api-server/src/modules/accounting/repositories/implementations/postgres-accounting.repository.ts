import type { DatabaseClient } from '../../../../core/database/connection/database-client.interface';
import type { OrganizationStatus } from '../../../organization/models/organization.model';
import type { AccountCode, ChartOfAccountSummary, JournalEntryHeaderInput, JournalEntryLineInput, JournalEntryLineWithAccountCode } from '../../models/accounting.model';
import { AccountingQueries } from '../../queries/accounting.queries';
import type { AccessibleOrganization, AccountingRepository } from '../interfaces/accounting.repository';

function toNumber(value: string): number {
  return Number(value);
}

export class PostgresAccountingRepository implements AccountingRepository {
  async findAccessibleOrganizationForUser(db: DatabaseClient, organizationId: string, userId: string): Promise<AccessibleOrganization | null> {
    const result = await db.query<{
      id: string;
      organization_code: string;
      organization_name: string;
      organization_status: OrganizationStatus;
      tenant_id: string;
    }>(AccountingQueries.findAccessibleOrganizationForUser, [organizationId, userId]);
    const row = result.rows[0];
    if (!row) return null;
    return {
      id: row.id,
      organizationCode: row.organization_code,
      organizationName: row.organization_name,
      organizationStatus: row.organization_status,
      tenantId: row.tenant_id,
    };
  }

  async getOrCreateChartOfAccounts(db: DatabaseClient, organizationId: string): Promise<Record<AccountCode, string>> {
    await db.query(AccountingQueries.ensureChartOfAccounts, [organizationId]);
    const result = await db.query<{ id: string; account_code: AccountCode }>(AccountingQueries.findChartOfAccounts, [organizationId]);

    const accounts = {} as Record<AccountCode, string>;
    for (const row of result.rows) {
      accounts[row.account_code] = row.id;
    }
    return accounts;
  }

  async listChartOfAccounts(db: DatabaseClient, organizationId: string): Promise<ChartOfAccountSummary[]> {
    await db.query(AccountingQueries.ensureChartOfAccounts, [organizationId]);
    const result = await db.query<{
      id: string;
      account_code: AccountCode;
      account_number: string;
      account_name: string;
      account_type: 'ASSET' | 'LIABILITY' | 'EXPENSE';
      is_system_account: boolean;
      created_at: Date;
    }>(AccountingQueries.findAllChartOfAccounts, [organizationId]);

    return result.rows.map((row) => ({
      id: row.id,
      accountCode: row.account_code,
      accountNumber: row.account_number,
      accountName: row.account_name,
      accountType: row.account_type,
      isSystemAccount: row.is_system_account,
      createdAt: row.created_at,
    }));
  }

  async insertJournalEntry(
    db: DatabaseClient,
    organizationId: string,
    branchId: string,
    header: JournalEntryHeaderInput,
    lines: Array<JournalEntryLineInput & { accountId: string }>,
    userId: string,
  ): Promise<string> {
    const result = await db.query<{ id: string }>(AccountingQueries.insertJournalEntry, [
      organizationId,
      branchId,
      header.sourceModule,
      header.sourceReferenceId,
      header.referenceNo,
      header.narration,
      header.isReversal ?? false,
      header.reversesJournalEntryId ?? null,
      userId,
    ]);
    const journalEntryId = result.rows[0]?.id;
    if (!journalEntryId) {
      throw new Error('Journal entry could not be created');
    }

    let lineOrder = 1;
    for (const line of lines) {
      await db.query(AccountingQueries.insertJournalEntryLine, [
        journalEntryId,
        lineOrder,
        line.accountId,
        line.debitAmount,
        line.creditAmount,
        line.supplierId ?? null,
        line.description ?? null,
      ]);
      lineOrder += 1;
    }

    return journalEntryId;
  }

  async findJournalEntryLinesWithAccountCode(db: DatabaseClient, journalEntryId: string): Promise<JournalEntryLineWithAccountCode[]> {
    const result = await db.query<{
      account_code: AccountCode;
      debit_amount: string;
      credit_amount: string;
      supplier_id: string | null;
      description: string | null;
    }>(AccountingQueries.findJournalEntryLinesWithAccountCode, [journalEntryId]);

    return result.rows.map((row) => ({
      accountCode: row.account_code,
      debitAmount: toNumber(row.debit_amount),
      creditAmount: toNumber(row.credit_amount),
      supplierId: row.supplier_id,
      description: row.description,
    }));
  }
}

export const accountingRepository: AccountingRepository = new PostgresAccountingRepository();
