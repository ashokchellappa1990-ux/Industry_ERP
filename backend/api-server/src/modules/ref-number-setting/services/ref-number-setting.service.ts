import type { DatabaseClient } from '../../../core/database/connection/database-client.interface';
import { authorizationService } from '../../../core/authorization/authorization.service';
import { ForbiddenError, NotFoundError, ValidationError } from '../../../core/exceptions/app-error';
import type { RefNumberSetting, YearMonthFormat } from '../models/ref-number-setting.model';
import type { RefNumberSettingRepository, ResetPeriodTokens } from '../repositories/interfaces/ref-number-setting.repository';
import type { UpdateRefNumberSettingInput } from '../types/ref-number-setting.types';

/** Two-digit current calendar month (01-12). */
function monthToken(now: Date): string {
  return String(now.getUTCMonth() + 1).padStart(2, '0');
}

/** Two-digit current calendar year, e.g. "25" for 2025. */
function twoDigitYear(now: Date): string {
  return String(now.getUTCFullYear()).slice(-2);
}

/** Four-digit calendar year, e.g. "2025". */
function calendarYear(now: Date): string {
  return String(now.getUTCFullYear());
}

/** India's April-March financial year convention, e.g. "2025-2026" for any date between
 * 2025-04-01 and 2026-03-31. No financial-year configuration exists anywhere in the app yet
 * (out of scope to add here) - this is a fixed, hardcoded rule. */
function financialYear(now: Date): string {
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth() + 1;
  return month >= 4 ? `${year}-${year + 1}` : `${year - 1}-${year}`;
}

/** The three possible reset-period tokens for "now" - always computed together so the repository's
 * single atomic UPDATE can pick the one matching whichever reset_frequency is actually configured. */
function resetPeriodTokensFor(now: Date): ResetPeriodTokens {
  return {
    monthly: `${calendarYear(now)}-${monthToken(now)}`,
    calendarYear: calendarYear(now),
    financialYear: financialYear(now),
  };
}

/** The year/month segment inserted into the generated number, per the organization's chosen
 * yearMonthFormat - independent of resetPeriodTokensFor, even though some formats compute the same
 * underlying value, since a displayed token and a reset-comparison token are different concerns. */
function yearMonthToken(format: YearMonthFormat, now: Date): string | null {
  switch (format) {
    case 'NONE':
      return null;
    case 'MONTH':
      return monthToken(now);
    case 'MONTH_YEAR':
      return `${monthToken(now)}${twoDigitYear(now)}`;
    case 'CALENDAR_YEAR':
      return calendarYear(now);
    case 'FINANCIAL_YEAR':
      return financialYear(now);
  }
}

/** Every transaction type this app currently generates reference numbers for. The settings list
 * screen bootstraps a default row for each of these (if missing) so an admin can configure the
 * prefix/format/reset cadence before the first document of that type is ever created, instead of
 * only finding out it exists after the fact. */
const KNOWN_TRANSACTION_TYPES: { code: string; name: string; defaultPrefix: string }[] = [
  { code: 'VEHICLE_GATE_ENTRY', name: 'Vehicle Gate Entry', defaultPrefix: 'GATE' },
  { code: 'GOODS_RECEIPT_NOTE', name: 'Goods Receipt Note', defaultPrefix: 'GRN' },
];

export class RefNumberSettingService {
  constructor(private readonly refNumberSettingRepository: RefNumberSettingRepository) {}

  async listSettings(organizationId: string, userId: string): Promise<RefNumberSetting[]> {
    await this.requireAccessibleActiveOrganization(organizationId, userId);
    await this.requireAnyViewPermission(userId);

    for (const type of KNOWN_TRANSACTION_TYPES) {
      await this.refNumberSettingRepository.ensureDefaultRow(organizationId, type.code, type.name, type.defaultPrefix, userId);
    }

    return this.refNumberSettingRepository.listByOrganization(organizationId);
  }

  async updateSettings(id: string, userId: string, input: UpdateRefNumberSettingInput): Promise<RefNumberSetting> {
    const organization = await this.requireAccessibleActiveOrganization(input.organizationId, userId);
    await this.requirePermission(userId, organization.id);

    const existing = await this.refNumberSettingRepository.findByIdForOrganization(id, input.organizationId);
    if (!existing) {
      throw new NotFoundError('Reference number setting not found');
    }
    if (input.numberWidth < 1 || input.numberWidth > 10) {
      throw new ValidationError([{ field: 'numberWidth', message: 'Number width must be between 1 and 10' }]);
    }

    return this.refNumberSettingRepository.update({ ...input, id }, userId);
  }

  /** Generates the next reference number for one (organization, transaction type), e.g.
   * "GATE/2025-2026/000123" or, with a MONTH_YEAR format and MONTHLY reset, "VHGE-1225-000001".
   * Must run inside the caller's own transaction (same `db` client) so the counter increment
   * commits/rolls back together with the document it numbers. */
  async getNextReferenceNumber(
    db: DatabaseClient,
    organizationId: string,
    userId: string,
    transactionCode: string,
    transactionName: string,
    defaultPrefix: string,
  ): Promise<string> {
    const now = new Date();
    const generated = await this.refNumberSettingRepository.incrementAndGet(
      db,
      organizationId,
      transactionCode,
      transactionName,
      defaultPrefix,
      userId,
      resetPeriodTokensFor(now),
    );

    const parts = [generated.prefix, yearMonthToken(generated.yearMonthFormat, now), String(generated.nextNumber).padStart(generated.numberWidth, '0')];
    return parts.filter((part): part is string => !!part).join(generated.separator);
  }

  private async requirePermission(userId: string, organizationId: string): Promise<void> {
    if (!(await authorizationService.hasPermission(userId, organizationId, 'REF_NUMBER_SETTING', 'EDIT'))) {
      throw new ForbiddenError();
    }
  }

  private async requireAnyViewPermission(userId: string): Promise<void> {
    if (!(await authorizationService.hasAnyPermission(userId, 'REF_NUMBER_SETTING', 'VIEW'))) {
      throw new ForbiddenError();
    }
  }

  private async requireAccessibleActiveOrganization(organizationId: string, userId: string) {
    const organization = await this.refNumberSettingRepository.findAccessibleOrganizationForUser(organizationId, userId);
    if (!organization) {
      throw new NotFoundError('Organization not found or not accessible');
    }
    return organization;
  }
}
