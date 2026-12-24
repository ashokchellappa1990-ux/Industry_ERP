import type { DatabaseClient } from '../../../../core/database/connection/database-client.interface';
import type { OrganizationStatus } from '../../../organization/models/organization.model';
import type { RefNumberSetting, YearMonthFormat } from '../../models/ref-number-setting.model';
import type { UpdateRefNumberSettingInput } from '../../types/ref-number-setting.types';

export interface AccessibleOrganization {
  id: string;
  organizationCode: string;
  organizationName: string;
  organizationStatus: OrganizationStatus;
  tenantId: string;
}

export interface GeneratedReferenceNumber {
  nextNumber: number;
  prefix: string;
  separator: string;
  numberWidth: number;
  yearMonthFormat: YearMonthFormat;
}

/** The three reset-period tokens for "now", one per possible reset_frequency - `getNextReferenceNumber()`
 * always computes and provides all three regardless of a row's actual configured frequency, so the
 * repository's single UPDATE statement can pick the right one in SQL. */
export interface ResetPeriodTokens {
  monthly: string;
  calendarYear: string;
  financialYear: string;
}

export interface RefNumberSettingRepository {
  findAccessibleOrganizationForUser(organizationId: string, userId: string): Promise<AccessibleOrganization | null>;
  listByOrganization(organizationId: string): Promise<RefNumberSetting[]>;
  findByIdForOrganization(id: string, organizationId: string): Promise<RefNumberSetting | null>;
  update(input: UpdateRefNumberSettingInput & { id: string }, userId: string): Promise<RefNumberSetting>;

  /** Bootstraps the default row for a known transaction type if it doesn't exist yet, outside of
   * any transaction - used so the settings list screen can show every known transaction type even
   * before its first document has ever been generated. Idempotent. */
  ensureDefaultRow(organizationId: string, transactionCode: string, transactionName: string, defaultPrefix: string, userId: string): Promise<void>;

  /** Bootstraps the row if missing, then atomically increments/resets it - callable with a
   * transaction client so it participates in the caller's own transaction (e.g. Gate Entry
   * creation). */
  incrementAndGet(
    db: DatabaseClient,
    organizationId: string,
    transactionCode: string,
    transactionName: string,
    defaultPrefix: string,
    userId: string,
    periods: ResetPeriodTokens,
  ): Promise<GeneratedReferenceNumber>;
}
