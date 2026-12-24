import { authorizationService } from '../../../core/authorization/authorization.service';
import { ForbiddenError, NotFoundError, ValidationError } from '../../../core/exceptions/app-error';
import { platformSettingsService } from '../../platform/platform.container';
import type { GeneralSettings } from '../models/general-settings.model';
import type { GeneralSettingsRepository } from '../repositories/interfaces/general-settings.repository';
import type { UpdateGeneralSettingsInput } from '../types/general-settings.types';

export class GeneralSettingsService {
  constructor(private readonly generalSettingsRepository: GeneralSettingsRepository) {}

  async getSettings(organizationId: string, userId: string): Promise<GeneralSettings> {
    await this.requireAccessibleActiveOrganization(organizationId, userId);
    await this.requireAnyViewPermission(userId);
    return this.generalSettingsRepository.getOrCreate(organizationId, userId);
  }

  async updateSettings(userId: string, input: UpdateGeneralSettingsInput): Promise<GeneralSettings> {
    const organization = await this.requireAccessibleActiveOrganization(input.organizationId, userId);
    await this.requirePermission(userId, organization.id);

    await platformSettingsService.requireMasterById(input.defaultCurrencyMasterId, 'CURRENCY', 'defaultCurrencyMasterId');
    await platformSettingsService.requireMasterById(input.numberFormatId, 'NUMBER_FORMAT', 'numberFormatId');

    if (input.qtyDecimalPlaces < 0 || input.qtyDecimalPlaces > 6) {
      throw new ValidationError([{ field: 'qtyDecimalPlaces', message: 'Qty decimal places must be between 0 and 6' }]);
    }
    if (input.valueDecimalPlaces < 0 || input.valueDecimalPlaces > 6) {
      throw new ValidationError([{ field: 'valueDecimalPlaces', message: 'Value decimal places must be between 0 and 6' }]);
    }

    // Make sure a row exists before updating it (first visit ever, no prior GET).
    await this.generalSettingsRepository.getOrCreate(input.organizationId, userId);
    return this.generalSettingsRepository.update(input, userId);
  }

  private async requirePermission(userId: string, organizationId: string): Promise<void> {
    if (!(await authorizationService.hasPermission(userId, organizationId, 'GENERAL_SETTINGS', 'EDIT'))) {
      throw new ForbiddenError();
    }
  }

  private async requireAnyViewPermission(userId: string): Promise<void> {
    if (!(await authorizationService.hasAnyPermission(userId, 'GENERAL_SETTINGS', 'VIEW'))) {
      throw new ForbiddenError();
    }
  }

  private async requireAccessibleActiveOrganization(organizationId: string, userId: string) {
    const organization = await this.generalSettingsRepository.findAccessibleOrganizationForUser(organizationId, userId);
    if (!organization) {
      throw new NotFoundError('Organization not found or not accessible');
    }
    return organization;
  }
}
