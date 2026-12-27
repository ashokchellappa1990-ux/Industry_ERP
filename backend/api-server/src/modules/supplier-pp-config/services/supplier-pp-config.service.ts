import { isUniqueViolation } from '../../../core/database/pg-error.util';
import { authorizationService } from '../../../core/authorization/authorization.service';
import type { ActionCode } from '../../../core/authorization/permission.types';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../../core/exceptions/app-error';
import type {
  ApplicablePpRate,
  SupplierPpConfigListItem,
  SupplierPpConfigListQuery,
  SupplierPpConfigListResult,
  SupplierPpConfigStatus,
} from '../models/supplier-pp-config.model';
import type { SupplierPpConfigRepository } from '../repositories/interfaces/supplier-pp-config.repository';
import type { CreateSupplierPpConfigInput, UpdateSupplierPpConfigInput } from '../types/supplier-pp-config.types';

export class SupplierPpConfigService {
  constructor(private readonly supplierPpConfigRepository: SupplierPpConfigRepository) {}

  async listConfigs(userId: string, query: SupplierPpConfigListQuery): Promise<SupplierPpConfigListResult> {
    await this.requireAnyViewPermission(userId);
    return this.supplierPpConfigRepository.list(userId, query);
  }

  async createConfig(userId: string, input: CreateSupplierPpConfigInput): Promise<SupplierPpConfigListItem> {
    const organization = await this.requireAccessibleActiveOrganization(input.organizationId, userId, 'organizationId');
    await this.requirePermission(userId, organization.id, 'CREATE');
    await this.validateInput(input);

    try {
      const config = await this.supplierPpConfigRepository.create(input, userId);
      const created = await this.supplierPpConfigRepository.findListItemById(config.id);
      if (!created) {
        throw new Error('Supplier PP Config was created but could not be re-read immediately afterwards');
      }
      return created;
    } catch (error) {
      this.rethrowAsConflict(error);
      throw error;
    }
  }

  async updateConfig(configId: string, userId: string, input: UpdateSupplierPpConfigInput): Promise<SupplierPpConfigListItem> {
    const existing = await this.supplierPpConfigRepository.findByIdForUser(configId, userId);
    if (!existing) {
      throw new NotFoundError('Supplier PP Config not found');
    }

    const organization = await this.requireAccessibleActiveOrganization(input.organizationId, userId, 'organizationId');
    await this.requirePermission(userId, organization.id, 'EDIT');
    await this.validateInput(input);

    try {
      await this.supplierPpConfigRepository.update(configId, input, userId);
    } catch (error) {
      this.rethrowAsConflict(error);
      throw error;
    }

    const updated = await this.supplierPpConfigRepository.findListItemById(configId);
    if (!updated) {
      throw new Error('Supplier PP Config was updated but could not be re-read immediately afterwards');
    }
    return updated;
  }

  async updateConfigStatus(configId: string, userId: string, status: SupplierPpConfigStatus): Promise<SupplierPpConfigListItem> {
    const existing = await this.supplierPpConfigRepository.findByIdForUser(configId, userId);
    if (!existing) {
      throw new NotFoundError('Supplier PP Config not found');
    }

    const organization = await this.requireAccessibleOrganization(existing.organizationId, userId);
    await this.requirePermission(userId, organization.id, 'STATUS_TOGGLE');

    await this.supplierPpConfigRepository.updateStatus(configId, status, userId);

    const updated = await this.supplierPpConfigRepository.findListItemById(configId);
    if (!updated) {
      throw new Error('Supplier PP Config status was updated but could not be re-read immediately afterwards');
    }
    return updated;
  }

  /**
   * The applicable PP rate for a supplier+item as of a given date - the latest active config row
   * whose effective_from is on or before that date, or null if none exists yet. Consumed by the
   * GRN create page (a cross-module read, permitted by AGENTS.md rule 5) to prefill Rate (PP)
   * instead of leaving that lookup to the frontend.
   */
  async getApplicableRate(userId: string, organizationId: string, supplierId: string, itemId: string, asOfDate: string): Promise<ApplicablePpRate | null> {
    await this.requireAnyViewPermission(userId);
    const organization = await this.requireAccessibleOrganization(organizationId, userId);
    return this.supplierPpConfigRepository.findApplicableRate(organization.id, supplierId, itemId, asOfDate);
  }

  private async requirePermission(userId: string, organizationId: string, action: ActionCode): Promise<void> {
    if (!(await authorizationService.hasPermission(userId, organizationId, 'SUPPLIER_PP_CONFIG', action))) {
      throw new ForbiddenError();
    }
  }

  private async requireAnyViewPermission(userId: string): Promise<void> {
    if (!(await authorizationService.hasAnyPermission(userId, 'SUPPLIER_PP_CONFIG', 'VIEW'))) {
      throw new ForbiddenError();
    }
  }

  private async requireAccessibleOrganization(organizationId: string, userId: string) {
    const organization = await this.supplierPpConfigRepository.findAccessibleOrganizationForUser(organizationId, userId);
    if (!organization) {
      throw new NotFoundError('Organization not found or not accessible');
    }
    return organization;
  }

  private async requireAccessibleActiveOrganization(organizationId: string, userId: string, field: string) {
    const organization = await this.requireAccessibleOrganization(organizationId, userId);
    if (organization.organizationStatus !== 'active') {
      throw new ValidationError([{ field, message: 'The selected organization is inactive and cannot accept new Supplier PP Configs' }]);
    }
    return organization;
  }

  private rethrowAsConflict(error: unknown): void {
    if (!isUniqueViolation(error)) return;

    if (error.constraint === 'uq_supplier_pp_configs_org_supplier_item_effective') {
      const message = 'A PP rate already exists for this supplier, item and effective date';
      throw new ConflictError(message, [{ field: 'effectiveFrom', message }]);
    }
  }

  private async validateInput(input: CreateSupplierPpConfigInput): Promise<void> {
    const supplier = await this.supplierPpConfigRepository.findSupplierById(input.supplierId);
    if (!supplier || supplier.organizationId !== input.organizationId) {
      throw new ValidationError([{ field: 'supplierId', message: 'Selected supplier does not belong to the selected organization' }]);
    }

    const item = await this.supplierPpConfigRepository.findItemById(input.itemId);
    if (!item || item.organizationId !== input.organizationId) {
      throw new ValidationError([{ field: 'itemId', message: 'Selected item does not belong to the selected organization' }]);
    }
  }
}
