import { authorizationService } from '../../../core/authorization/authorization.service';
import { ForbiddenError, NotFoundError, ValidationError } from '../../../core/exceptions/app-error';
import type { PurchaseConfig } from '../models/purchase-config.model';
import type { PurchaseConfigRepository } from '../repositories/interfaces/purchase-config.repository';
import type { UpdatePurchaseConfigInput } from '../types/purchase-config.types';

export class PurchaseConfigService {
  constructor(private readonly purchaseConfigRepository: PurchaseConfigRepository) {}

  async getConfig(organizationId: string, userId: string): Promise<PurchaseConfig> {
    await this.requireAccessibleActiveOrganization(organizationId, userId);
    await this.requireAnyViewPermission(userId);
    return this.purchaseConfigRepository.getOrCreate(organizationId, userId);
  }

  async updateConfig(userId: string, input: UpdatePurchaseConfigInput): Promise<PurchaseConfig> {
    const organization = await this.requireAccessibleActiveOrganization(input.organizationId, userId);
    await this.requirePermission(userId, organization.id);

    if (input.transitPassRatePerKg < 0) {
      throw new ValidationError([{ field: 'transitPassRatePerKg', message: 'Transit Pass rate per kg cannot be negative' }]);
    }

    // Make sure a row exists before updating it (first visit ever, no prior GET).
    await this.purchaseConfigRepository.getOrCreate(input.organizationId, userId);
    return this.purchaseConfigRepository.update(input, userId);
  }

  private async requirePermission(userId: string, organizationId: string): Promise<void> {
    if (!(await authorizationService.hasPermission(userId, organizationId, 'PURCHASE_CONFIG', 'EDIT'))) {
      throw new ForbiddenError();
    }
  }

  private async requireAnyViewPermission(userId: string): Promise<void> {
    if (!(await authorizationService.hasAnyPermission(userId, 'PURCHASE_CONFIG', 'VIEW'))) {
      throw new ForbiddenError();
    }
  }

  private async requireAccessibleActiveOrganization(organizationId: string, userId: string) {
    const organization = await this.purchaseConfigRepository.findAccessibleOrganizationForUser(organizationId, userId);
    if (!organization) {
      throw new NotFoundError('Organization not found or not accessible');
    }
    return organization;
  }
}
