import { queryExecutor } from '../../../core/database/query-executor/query-executor';
import { authorizationService } from '../../../core/authorization/authorization.service';
import { ForbiddenError, NotFoundError, ValidationError } from '../../../core/exceptions/app-error';
import type { DatabaseClient } from '../../../core/database/connection/database-client.interface';
import type { AccountingRepository } from '../repositories/interfaces/accounting.repository';
import type { ChartOfAccountSummary, JournalEntryHeaderInput, JournalEntryLineInput, JournalEntryLineWithAccountCode } from '../models/accounting.model';

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** The posting engine other modules call through (AGENTS.md rule 5 - callers use this service,
 * never accountingRepository directly). postJournalEntry/findJournalEntryLinesWithAccountCode
 * always take the transaction-scoped `db` the caller already has open, so the posting commits/
 * rolls back together with the record it belongs to. listChartOfAccounts is the one entry point
 * called directly (from the read-only Chart of Accounts master page), so it owns its own
 * organization-access and permission checks and runs outside of any caller's transaction. */
export class AccountingService {
  constructor(private readonly accountingRepository: AccountingRepository) {}

  async listChartOfAccounts(userId: string, organizationId: string): Promise<ChartOfAccountSummary[]> {
    const organization = await this.accountingRepository.findAccessibleOrganizationForUser(queryExecutor, organizationId, userId);
    if (!organization) {
      throw new NotFoundError('Organization not found or not accessible');
    }
    if (organization.organizationStatus !== 'active') {
      throw new ValidationError([{ field: 'organizationId', message: 'The selected organization is inactive' }]);
    }
    if (!(await authorizationService.hasPermission(userId, organization.id, 'CHART_OF_ACCOUNTS', 'VIEW'))) {
      throw new ForbiddenError();
    }
    return this.accountingRepository.listChartOfAccounts(queryExecutor, organization.id);
  }

  async postJournalEntry(
    db: DatabaseClient,
    organizationId: string,
    branchId: string,
    header: JournalEntryHeaderInput,
    lines: JournalEntryLineInput[],
    userId: string,
  ): Promise<string> {
    if (lines.length === 0) {
      throw new Error('A journal entry must have at least one line');
    }

    const totalDebit = round2(lines.reduce((sum, line) => sum + line.debitAmount, 0));
    const totalCredit = round2(lines.reduce((sum, line) => sum + line.creditAmount, 0));
    if (totalDebit !== totalCredit) {
      throw new Error(`Journal entry is not balanced: total debit ${totalDebit} does not equal total credit ${totalCredit}`);
    }

    const accounts = await this.accountingRepository.getOrCreateChartOfAccounts(db, organizationId);
    const resolvedLines = lines.map((line) => {
      const accountId = accounts[line.accountCode];
      if (!accountId) {
        throw new Error(`Chart of accounts is missing account ${line.accountCode} for organization ${organizationId}`);
      }
      return { ...line, accountId };
    });

    return this.accountingRepository.insertJournalEntry(db, organizationId, branchId, header, resolvedLines, userId);
  }

  async findJournalEntryLinesWithAccountCode(db: DatabaseClient, journalEntryId: string): Promise<JournalEntryLineWithAccountCode[]> {
    return this.accountingRepository.findJournalEntryLinesWithAccountCode(db, journalEntryId);
  }
}
