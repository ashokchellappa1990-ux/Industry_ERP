import { withTransaction } from '../../../core/database/transaction/transaction-manager';
import { isUniqueViolation } from '../../../core/database/pg-error.util';
import { authorizationService } from '../../../core/authorization/authorization.service';
import type { ActionCode } from '../../../core/authorization/permission.types';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../../core/exceptions/app-error';
import type { PlatformSettingsService } from '../../platform/services/platform-settings.service';
import type { ItemListItem, ItemListQuery, ItemListResult, ItemStatus, ItemSummaryCounts } from '../models/item.model';
import { PostgresItemTaxSlabRepository } from '../repositories/implementations/postgres-item-tax-slab.repository';
import { PostgresItemRepository } from '../repositories/implementations/postgres-item.repository';
import type { ItemCategoryRepository } from '../repositories/interfaces/item-category.repository';
import type { ItemTaxSlabRepository } from '../repositories/interfaces/item-tax-slab.repository';
import type { AccessibleBranch, ItemRepository } from '../repositories/interfaces/item.repository';
import type { CreateItemInput, ItemEditDetail, ItemViewDetail, UpdateItemInput } from '../types/item.types';
import type { ItemImageFile, ItemImageService } from './item-image.service';

const MASTER_TYPES = {
  ITEM_TYPE: 'ITEM_TYPE',
  UOM: 'UOM',
  CURRENCY: 'CURRENCY',
} as const;

export class ItemService {
  constructor(
    private readonly itemRepository: ItemRepository,
    private readonly itemCategoryRepository: ItemCategoryRepository,
    private readonly itemTaxSlabRepository: ItemTaxSlabRepository,
    private readonly platformSettingsService: PlatformSettingsService,
    private readonly itemImageService: ItemImageService,
  ) {}

  async listItems(userId: string, query: ItemListQuery): Promise<ItemListResult> {
    await this.requireAnyViewPermission(userId);
    return this.itemRepository.list(userId, query);
  }

  async getSummaryCounts(userId: string): Promise<ItemSummaryCounts> {
    await this.requireAnyViewPermission(userId);
    return this.itemRepository.summaryCounts(userId);
  }

  async createItem(userId: string, input: CreateItemInput): Promise<ItemListItem> {
    const organization = await this.requireAccessibleActiveOrganization(input.organizationId, userId, 'organizationId');
    await this.requirePermission(userId, organization.id, 'CREATE');
    if (input.branchId) {
      await this.requireValidBranch(input.branchId, organization.id, 'branchId');
    }
    await this.validateInput(input);

    try {
      const itemId = await withTransaction(async (db) => {
        const txItemRepository = new PostgresItemRepository(db);
        const txTaxSlabRepository = new PostgresItemTaxSlabRepository(db);

        const item = await txItemRepository.create(input, userId);
        for (let index = 0; index < input.taxSlabs.length; index += 1) {
          await txTaxSlabRepository.create(item.id, input.taxSlabs[index], index);
        }
        return item.id;
      });

      const created = await this.itemRepository.findListItemById(itemId);
      if (!created) {
        throw new Error('Item was created but could not be re-read immediately afterwards');
      }
      return created;
    } catch (error) {
      this.rethrowAsConflictIfItemCodeTaken(error);
      throw error;
    }
  }

  async updateItem(itemId: string, userId: string, input: UpdateItemInput): Promise<ItemListItem> {
    const existing = await this.itemRepository.findByIdForUser(itemId, userId);
    if (!existing) {
      throw new NotFoundError('Item not found');
    }

    const organization = await this.requireAccessibleActiveOrganization(input.organizationId, userId, 'organizationId');
    await this.requirePermission(userId, organization.id, 'EDIT');
    if (input.branchId) {
      await this.requireValidBranch(input.branchId, organization.id, 'branchId');
    }
    await this.validateInput(input);

    const resolvedStatus: ItemStatus = input.itemStatus ?? existing.itemStatus;
    if (resolvedStatus === 'active' && organization.organizationStatus !== 'active') {
      throw new ValidationError([{ field: 'itemStatus', message: 'The parent organization is inactive and cannot have an active item' }]);
    }

    try {
      await withTransaction(async (db) => {
        const txItemRepository = new PostgresItemRepository(db);
        const txTaxSlabRepository = new PostgresItemTaxSlabRepository(db);

        await txItemRepository.update(itemId, { ...input, itemStatus: resolvedStatus }, userId);

        // Replace-all semantics for the tax slab collection, matching the array the form submits -
        // simplest correct behaviour, consistent with how it's created in one shot.
        await txTaxSlabRepository.deleteAllByItemId(itemId);
        for (let index = 0; index < input.taxSlabs.length; index += 1) {
          await txTaxSlabRepository.create(itemId, input.taxSlabs[index], index);
        }
      });
    } catch (error) {
      this.rethrowAsConflictIfItemCodeTaken(error);
      throw error;
    }

    const updated = await this.itemRepository.findListItemById(itemId);
    if (!updated) {
      throw new Error('Item was updated but could not be re-read immediately afterwards');
    }
    return updated;
  }

  async updateItemStatus(itemId: string, userId: string, status: ItemStatus): Promise<ItemListItem> {
    const existing = await this.itemRepository.findByIdForUser(itemId, userId);
    if (!existing) {
      throw new NotFoundError('Item not found');
    }

    const organization = await this.requireAccessibleOrganization(existing.organizationId, userId);
    await this.requirePermission(userId, organization.id, 'STATUS_TOGGLE');
    if (status === 'active' && organization.organizationStatus !== 'active') {
      throw new ValidationError([{ field: 'itemStatus', message: 'The parent organization is inactive and cannot have an active item' }]);
    }

    await this.itemRepository.updateStatus(itemId, status, userId);
    const updated = await this.itemRepository.findListItemById(itemId);
    if (!updated) {
      throw new Error('Item status was updated but could not be re-read immediately afterwards');
    }
    return updated;
  }

  async getItemForEdit(itemId: string, userId: string): Promise<ItemEditDetail | null> {
    const item = await this.itemRepository.findByIdForUser(itemId, userId);
    if (!item) return null;
    await this.requirePermission(userId, item.organizationId, 'VIEW');

    const taxSlabs = await this.itemTaxSlabRepository.findAllByItemId(itemId);

    return {
      id: item.id,
      organizationId: item.organizationId,
      branchId: item.branchId ?? undefined,
      itemTypeId: item.itemTypeId,
      itemCategoryId: item.itemCategoryId ?? undefined,
      baseUomId: item.baseUomId,
      itemCode: item.itemCode,
      itemName: item.itemName,
      displayName: item.displayName ?? undefined,
      brandName: item.brandName ?? undefined,
      shortDescription: item.shortDescription ?? undefined,
      hsnCode: item.hsnCode ?? undefined,
      gstRateType: item.gstRateType,
      gstRatePercent: item.gstRatePercent ? Number(item.gstRatePercent) : undefined,
      taxSlabs: taxSlabs.map((slab) => ({
        minValue: Number(slab.minValue),
        maxValue: slab.maxValue !== null ? Number(slab.maxValue) : undefined,
        gstPercent: Number(slab.gstPercent),
      })),
      isStockItem: item.isStockItem,
      reorderLevel: item.reorderLevel ? Number(item.reorderLevel) : undefined,
      minimumStockLevel: item.minimumStockLevel ? Number(item.minimumStockLevel) : undefined,
      maximumStockLevel: item.maximumStockLevel ? Number(item.maximumStockLevel) : undefined,
      standardPurchaseRate: item.standardPurchaseRate ? Number(item.standardPurchaseRate) : undefined,
      standardSalesRate: item.standardSalesRate ? Number(item.standardSalesRate) : undefined,
      currencyCode: item.currencyCode ?? undefined,
      remarks: item.remarks ?? undefined,
      itemStatus: item.itemStatus,
      hasImage: Boolean(item.imageFileName),
    };
  }

  async getItemForView(itemId: string, userId: string): Promise<ItemViewDetail | null> {
    const item = await this.itemRepository.findByIdForUser(itemId, userId);
    if (!item) return null;

    const organization = await this.requireAccessibleOrganization(item.organizationId, userId);
    await this.requirePermission(userId, organization.id, 'VIEW');
    const branch = item.branchId ? await this.itemRepository.findBranchById(item.branchId) : null;
    const category = item.itemCategoryId ? await this.itemCategoryRepository.findById(item.itemCategoryId) : null;

    const [itemTypeName, baseUomName, taxSlabs] = await Promise.all([
      this.resolveMasterName(item.itemTypeId, MASTER_TYPES.ITEM_TYPE),
      this.resolveMasterName(item.baseUomId, MASTER_TYPES.UOM),
      this.itemTaxSlabRepository.findAllByItemId(itemId),
    ]);

    return {
      id: item.id,
      organizationName: organization.organizationName,
      organizationCode: organization.organizationCode,
      branchName: branch ? branch.branchName : null,
      itemTypeName,
      itemCategoryName: category ? category.categoryName : null,
      baseUomName,
      itemCode: item.itemCode,
      itemName: item.itemName,
      displayName: item.displayName,
      brandName: item.brandName,
      shortDescription: item.shortDescription,
      hsnCode: item.hsnCode,
      gstRateType: item.gstRateType,
      gstRatePercent: item.gstRatePercent,
      taxSlabs: taxSlabs.map((slab) => ({ id: slab.id, minValue: slab.minValue, maxValue: slab.maxValue, gstPercent: slab.gstPercent })),
      isStockItem: item.isStockItem,
      reorderLevel: item.reorderLevel,
      minimumStockLevel: item.minimumStockLevel,
      maximumStockLevel: item.maximumStockLevel,
      standardPurchaseRate: item.standardPurchaseRate,
      standardSalesRate: item.standardSalesRate,
      currencyCode: item.currencyCode,
      hasImage: Boolean(item.imageFileName),
      itemStatus: item.itemStatus,
      remarks: item.remarks,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    };
  }

  async uploadImage(itemId: string, userId: string, buffer: Buffer): Promise<void> {
    const item = await this.itemRepository.findByIdForUser(itemId, userId);
    if (!item) {
      throw new NotFoundError('Item not found');
    }
    await this.requirePermission(userId, item.organizationId, 'EDIT');
    await this.itemImageService.uploadImage(itemId, buffer);
  }

  async getImage(itemId: string, userId: string): Promise<ItemImageFile> {
    const item = await this.itemRepository.findByIdForUser(itemId, userId);
    if (!item) {
      throw new NotFoundError('Item not found');
    }
    await this.requirePermission(userId, item.organizationId, 'VIEW');
    const image = await this.itemImageService.getImage(itemId);
    if (!image) {
      throw new NotFoundError('No image has been uploaded for this item yet');
    }
    return image;
  }

  private async requirePermission(userId: string, organizationId: string, action: ActionCode): Promise<void> {
    if (!(await authorizationService.hasPermission(userId, organizationId, 'ITEM', action))) {
      throw new ForbiddenError();
    }
  }

  private async requireAnyViewPermission(userId: string): Promise<void> {
    if (!(await authorizationService.hasAnyPermission(userId, 'ITEM', 'VIEW'))) {
      throw new ForbiddenError();
    }
  }

  private async requireAccessibleOrganization(organizationId: string, userId: string) {
    const organization = await this.itemRepository.findAccessibleOrganizationForUser(organizationId, userId);
    if (!organization) {
      throw new NotFoundError('Organization not found or not accessible');
    }
    return organization;
  }

  private async requireAccessibleActiveOrganization(organizationId: string, userId: string, field: string) {
    const organization = await this.requireAccessibleOrganization(organizationId, userId);
    if (organization.organizationStatus !== 'active') {
      throw new ValidationError([{ field, message: 'The selected organization is inactive and cannot accept new items' }]);
    }
    return organization;
  }

  private async requireValidBranch(branchId: string, organizationId: string, field: string): Promise<AccessibleBranch> {
    const branch = await this.itemRepository.findBranchById(branchId);
    if (!branch || branch.organizationId !== organizationId) {
      throw new ValidationError([{ field, message: 'Selected branch does not belong to the selected organization' }]);
    }
    if (branch.branchStatus !== 'active') {
      throw new ValidationError([{ field, message: 'Selected branch is inactive' }]);
    }
    return branch;
  }

  private rethrowAsConflictIfItemCodeTaken(error: unknown): void {
    if (isUniqueViolation(error) && error.constraint === 'uq_items_org_code') {
      throw new ConflictError('Item Code already exists under the selected organization', [
        { field: 'itemCode', message: 'Item Code already exists under the selected organization' },
      ]);
    }
  }

  private async validateInput(input: CreateItemInput): Promise<void> {
    await this.platformSettingsService.requireMasterById(input.itemTypeId, MASTER_TYPES.ITEM_TYPE, 'itemTypeId');
    await this.platformSettingsService.requireMasterById(input.baseUomId, MASTER_TYPES.UOM, 'baseUomId');

    if (input.itemCategoryId) {
      const category = await this.itemCategoryRepository.findById(input.itemCategoryId);
      if (!category || category.organizationId !== input.organizationId) {
        throw new ValidationError([{ field: 'itemCategoryId', message: 'Selected category does not belong to the selected organization' }]);
      }
    }

    if (input.currencyCode) {
      await this.platformSettingsService.requireMasterByCode(MASTER_TYPES.CURRENCY, input.currencyCode, 'currencyCode');
    }

    if (input.gstRateType === 'slab') {
      if (input.taxSlabs.length === 0) {
        throw new ValidationError([{ field: 'taxSlabs', message: 'At least one tax slab is required for slab-based GST' }]);
      }
      // Slab-based GST keeps its rates in the tax slab rows, not on the item itself - keeps the
      // stored row consistent with the DB's ck_items_gst_rate_type_consistency check rather than
      // surfacing a raw constraint-violation error.
      input.gstRatePercent = undefined;
    } else {
      // Flat GST never carries slab rows, regardless of what the client sent.
      input.taxSlabs = [];
    }
  }

  private async resolveMasterName(id: string, masterType: string): Promise<string> {
    try {
      const master = await this.platformSettingsService.requireMasterById(id, masterType, 'id');
      return master.masterName;
    } catch {
      return id;
    }
  }
}
