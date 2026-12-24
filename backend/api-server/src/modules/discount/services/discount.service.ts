import { isUniqueViolation } from '../../../core/database/pg-error.util';
import { authorizationService } from '../../../core/authorization/authorization.service';
import type { ActionCode } from '../../../core/authorization/permission.types';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../../core/exceptions/app-error';
import type { PlatformSettingsService } from '../../platform/services/platform-settings.service';
import type { DiscountListItem, DiscountListQuery, DiscountListResult, DiscountStatus, DiscountSummaryCounts } from '../models/discount.model';
import type { AccessibleBranch, DiscountRepository } from '../repositories/interfaces/discount.repository';
import type { CreateDiscountInput, DiscountEditDetail, DiscountViewDetail, UpdateDiscountInput } from '../types/discount.types';

const SCOPE_CONFLICT_MESSAGES: Record<string, string> = {
  uq_discounts_general_active: 'An active general discount already exists for this organization',
  uq_discounts_customer_active: 'An active discount already exists for this customer',
  uq_discounts_item_active: 'An active discount already exists for this item',
  uq_discounts_customer_item_active: 'An active discount already exists for this customer and item',
};

export class DiscountService {
  constructor(
    private readonly discountRepository: DiscountRepository,
    private readonly platformSettingsService: PlatformSettingsService,
  ) {}

  async listDiscounts(userId: string, query: DiscountListQuery): Promise<DiscountListResult> {
    await this.requireAnyViewPermission(userId);
    return this.discountRepository.list(userId, query);
  }

  async getSummaryCounts(userId: string): Promise<DiscountSummaryCounts> {
    await this.requireAnyViewPermission(userId);
    return this.discountRepository.summaryCounts(userId);
  }

  async createDiscount(userId: string, input: CreateDiscountInput): Promise<DiscountListItem> {
    const organization = await this.requireAccessibleActiveOrganization(input.organizationId, userId, 'organizationId');
    await this.requirePermission(userId, organization.id, 'CREATE');
    if (input.branchId) {
      await this.requireValidBranch(input.branchId, organization.id, 'branchId');
    }
    await this.validateInput(input);

    try {
      const discount = await this.discountRepository.create(input, userId);
      const created = await this.discountRepository.findListItemById(discount.id);
      if (!created) {
        throw new Error('Discount was created but could not be re-read immediately afterwards');
      }
      return created;
    } catch (error) {
      this.rethrowAsConflict(error);
      throw error;
    }
  }

  async updateDiscount(discountId: string, userId: string, input: UpdateDiscountInput): Promise<DiscountListItem> {
    const existing = await this.discountRepository.findByIdForUser(discountId, userId);
    if (!existing) {
      throw new NotFoundError('Discount not found');
    }

    const organization = await this.requireAccessibleActiveOrganization(input.organizationId, userId, 'organizationId');
    await this.requirePermission(userId, organization.id, 'EDIT');
    if (input.branchId) {
      await this.requireValidBranch(input.branchId, organization.id, 'branchId');
    }
    await this.validateInput(input);

    const resolvedStatus: DiscountStatus = input.discountStatus ?? existing.discountStatus;
    if (resolvedStatus === 'active' && organization.organizationStatus !== 'active') {
      throw new ValidationError([{ field: 'discountStatus', message: 'The parent organization is inactive and cannot have an active discount' }]);
    }

    try {
      await this.discountRepository.update(discountId, { ...input, discountStatus: resolvedStatus }, userId);
    } catch (error) {
      this.rethrowAsConflict(error);
      throw error;
    }

    const updated = await this.discountRepository.findListItemById(discountId);
    if (!updated) {
      throw new Error('Discount was updated but could not be re-read immediately afterwards');
    }
    return updated;
  }

  async updateDiscountStatus(discountId: string, userId: string, status: DiscountStatus): Promise<DiscountListItem> {
    const existing = await this.discountRepository.findByIdForUser(discountId, userId);
    if (!existing) {
      throw new NotFoundError('Discount not found');
    }

    const organization = await this.requireAccessibleOrganization(existing.organizationId, userId);
    await this.requirePermission(userId, organization.id, 'STATUS_TOGGLE');
    if (status === 'active' && organization.organizationStatus !== 'active') {
      throw new ValidationError([{ field: 'discountStatus', message: 'The parent organization is inactive and cannot have an active discount' }]);
    }

    try {
      await this.discountRepository.updateStatus(discountId, status, userId);
    } catch (error) {
      this.rethrowAsConflict(error);
      throw error;
    }

    const updated = await this.discountRepository.findListItemById(discountId);
    if (!updated) {
      throw new Error('Discount status was updated but could not be re-read immediately afterwards');
    }
    return updated;
  }

  async getDiscountForEdit(discountId: string, userId: string): Promise<DiscountEditDetail | null> {
    const discount = await this.discountRepository.findByIdForUser(discountId, userId);
    if (!discount) return null;
    await this.requirePermission(userId, discount.organizationId, 'VIEW');

    return {
      id: discount.id,
      organizationId: discount.organizationId,
      branchId: discount.branchId ?? undefined,
      discountScope: discount.discountScope,
      customerId: discount.customerId ?? undefined,
      itemId: discount.itemId ?? undefined,
      discountCode: discount.discountCode,
      discountName: discount.discountName,
      description: discount.description ?? undefined,
      discountValueType: discount.discountValueType,
      discountValue: Number(discount.discountValue),
      currencyCode: discount.currencyCode ?? undefined,
      effectiveFrom: discount.effectiveFrom,
      effectiveTo: discount.effectiveTo ?? undefined,
      remarks: discount.remarks ?? undefined,
      discountStatus: discount.discountStatus,
    };
  }

  async getDiscountForView(discountId: string, userId: string): Promise<DiscountViewDetail | null> {
    const discount = await this.discountRepository.findByIdForUser(discountId, userId);
    if (!discount) return null;

    const organization = await this.requireAccessibleOrganization(discount.organizationId, userId);
    await this.requirePermission(userId, organization.id, 'VIEW');
    const branch = discount.branchId ? await this.discountRepository.findBranchById(discount.branchId) : null;
    const customer = discount.customerId ? await this.discountRepository.findCustomerById(discount.customerId) : null;
    const item = discount.itemId ? await this.discountRepository.findItemById(discount.itemId) : null;

    return {
      id: discount.id,
      organizationName: organization.organizationName,
      organizationCode: organization.organizationCode,
      branchName: branch ? branch.branchName : null,
      discountScope: discount.discountScope,
      customerName: customer ? customer.customerName : null,
      itemName: item ? item.itemName : null,
      discountCode: discount.discountCode,
      discountName: discount.discountName,
      description: discount.description,
      discountValueType: discount.discountValueType,
      discountValue: discount.discountValue,
      currencyCode: discount.currencyCode,
      effectiveFrom: discount.effectiveFrom,
      effectiveTo: discount.effectiveTo,
      discountStatus: discount.discountStatus,
      remarks: discount.remarks,
      createdAt: discount.createdAt,
      updatedAt: discount.updatedAt,
    };
  }

  private async requirePermission(userId: string, organizationId: string, action: ActionCode): Promise<void> {
    if (!(await authorizationService.hasPermission(userId, organizationId, 'DISCOUNT', action))) {
      throw new ForbiddenError();
    }
  }

  private async requireAnyViewPermission(userId: string): Promise<void> {
    if (!(await authorizationService.hasAnyPermission(userId, 'DISCOUNT', 'VIEW'))) {
      throw new ForbiddenError();
    }
  }

  private async requireAccessibleOrganization(organizationId: string, userId: string) {
    const organization = await this.discountRepository.findAccessibleOrganizationForUser(organizationId, userId);
    if (!organization) {
      throw new NotFoundError('Organization not found or not accessible');
    }
    return organization;
  }

  private async requireAccessibleActiveOrganization(organizationId: string, userId: string, field: string) {
    const organization = await this.requireAccessibleOrganization(organizationId, userId);
    if (organization.organizationStatus !== 'active') {
      throw new ValidationError([{ field, message: 'The selected organization is inactive and cannot accept new discounts' }]);
    }
    return organization;
  }

  private async requireValidBranch(branchId: string, organizationId: string, field: string): Promise<AccessibleBranch> {
    const branch = await this.discountRepository.findBranchById(branchId);
    if (!branch || branch.organizationId !== organizationId) {
      throw new ValidationError([{ field, message: 'Selected branch does not belong to the selected organization' }]);
    }
    if (branch.branchStatus !== 'active') {
      throw new ValidationError([{ field, message: 'Selected branch is inactive' }]);
    }
    return branch;
  }

  private rethrowAsConflict(error: unknown): void {
    if (!isUniqueViolation(error)) return;

    if (error.constraint === 'uq_discounts_org_code') {
      throw new ConflictError('Discount Code already exists under the selected organization', [
        { field: 'discountCode', message: 'Discount Code already exists under the selected organization' },
      ]);
    }

    const scopeMessage = error.constraint ? SCOPE_CONFLICT_MESSAGES[error.constraint] : undefined;
    if (scopeMessage) {
      throw new ConflictError(scopeMessage, [{ field: 'discountScope', message: scopeMessage }]);
    }
  }

  private async validateInput(input: CreateDiscountInput): Promise<void> {
    const needsCustomer = input.discountScope === 'customer' || input.discountScope === 'customer_item';
    const needsItem = input.discountScope === 'item' || input.discountScope === 'customer_item';

    if (needsCustomer && input.customerId) {
      const customer = await this.discountRepository.findCustomerById(input.customerId);
      if (!customer || customer.organizationId !== input.organizationId) {
        throw new ValidationError([{ field: 'customerId', message: 'Selected customer does not belong to the selected organization' }]);
      }
    }

    if (needsItem && input.itemId) {
      const item = await this.discountRepository.findItemById(input.itemId);
      if (!item || item.organizationId !== input.organizationId) {
        throw new ValidationError([{ field: 'itemId', message: 'Selected item does not belong to the selected organization' }]);
      }
    }

    if (input.currencyCode) {
      await this.platformSettingsService.requireMasterByCode('CURRENCY', input.currencyCode, 'currencyCode');
    }
  }
}
