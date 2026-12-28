import type { AccountCode, ChartOfAccountSummary, JournalEntryHeaderInput, JournalEntryLineInput, JournalEntryLineWithAccountCode } from '../../models/accounting.model';
import type { DatabaseClient } from '../../../../core/database/connection/database-client.interface';
import type { OrganizationStatus } from '../../../organization/models/organization.model';

export interface AccessibleOrganization {
  id: string;
  organizationCode: string;
  organizationName: string;
  organizationStatus: OrganizationStatus;
  tenantId: string;
}

export interface AccountingRepository {
  findAccessibleOrganizationForUser(db: DatabaseClient, organizationId: string, userId: string): Promise<AccessibleOrganization | null>;
  getOrCreateChartOfAccounts(db: DatabaseClient, organizationId: string): Promise<Record<AccountCode, string>>;
  listChartOfAccounts(db: DatabaseClient, organizationId: string): Promise<ChartOfAccountSummary[]>;
  insertJournalEntry(
    db: DatabaseClient,
    organizationId: string,
    branchId: string,
    header: JournalEntryHeaderInput,
    lines: Array<JournalEntryLineInput & { accountId: string }>,
    userId: string,
  ): Promise<string>;
  findJournalEntryLinesWithAccountCode(db: DatabaseClient, journalEntryId: string): Promise<JournalEntryLineWithAccountCode[]>;
}
