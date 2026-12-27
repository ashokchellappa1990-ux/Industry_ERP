import type { DatabaseClient } from '../../../../core/database/connection/database-client.interface';
import { queryExecutor } from '../../../../core/database/query-executor/query-executor';
import type { OrganizationStatus } from '../../../organization/models/organization.model';
import {
  ITEM_LIST_SORTABLE_COLUMNS,
  type Item,
  type ItemGstRateType,
  type ItemListItem,
  type ItemListQuery,
  type ItemListResult,
  type ItemStatus,
  type ItemSummaryCounts,
} from '../../models/item.model';
import { ItemQueries } from '../../queries/item.queries';
import type { CreateItemInput, UpdateItemInput } from '../../types/item.types';
import type { AccessibleBranch, AccessibleOrganization, ItemRepository } from '../interfaces/item.repository';

interface ItemRow {
  id: string;
  organization_id: string;
  tenant_id: string;
  branch_id: string | null;
  item_type_id: string;
  item_category_id: string | null;
  base_uom_id: string;
  item_code: string;
  item_name: string;
  display_name: string | null;
  brand_name: string | null;
  short_description: string | null;
  hsn_code: string | null;
  gst_rate_type: ItemGstRateType;
  gst_rate_percent: string | null;
  is_stock_item: boolean;
  reorder_level: string | null;
  minimum_stock_level: string | null;
  maximum_stock_level: string | null;
  standard_purchase_rate: string | null;
  standard_sales_rate: string | null;
  currency_code: string | null;
  image_file_name: string | null;
  image_mime_type: string | null;
  image_size_bytes: number | null;
  item_status: ItemStatus;
  remarks: string | null;
  created_by: string | null;
  updated_by: string | null;
  created_at: Date;
  updated_at: Date;
}

interface ItemListRow {
  id: string;
  item_code: string;
  item_name: string;
  display_name: string | null;
  organization_id: string;
  organization_name: string;
  organization_code: string;
  branch_id: string | null;
  branch_name: string | null;
  item_type_name: string;
  item_category_name: string | null;
  base_uom_name: string;
  is_stock_item: boolean;
  item_status: ItemStatus;
  gst_rate_percent: string | null;
  created_at: Date;
}

function mapRowToItem(row: ItemRow): Item {
  return {
    id: row.id,
    organizationId: row.organization_id,
    tenantId: row.tenant_id,
    branchId: row.branch_id,
    itemTypeId: row.item_type_id,
    itemCategoryId: row.item_category_id,
    baseUomId: row.base_uom_id,
    itemCode: row.item_code,
    itemName: row.item_name,
    displayName: row.display_name,
    brandName: row.brand_name,
    shortDescription: row.short_description,
    hsnCode: row.hsn_code,
    gstRateType: row.gst_rate_type,
    gstRatePercent: row.gst_rate_percent,
    isStockItem: row.is_stock_item,
    reorderLevel: row.reorder_level,
    minimumStockLevel: row.minimum_stock_level,
    maximumStockLevel: row.maximum_stock_level,
    standardPurchaseRate: row.standard_purchase_rate,
    standardSalesRate: row.standard_sales_rate,
    currencyCode: row.currency_code,
    imageFileName: row.image_file_name,
    imageMimeType: row.image_mime_type,
    imageSizeBytes: row.image_size_bytes,
    itemStatus: row.item_status,
    remarks: row.remarks,
    createdBy: row.created_by,
    updatedBy: row.updated_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapRowToListItem(row: ItemListRow): ItemListItem {
  return {
    id: row.id,
    itemCode: row.item_code,
    itemName: row.item_name,
    displayName: row.display_name,
    organizationId: row.organization_id,
    organizationName: row.organization_name,
    organizationCode: row.organization_code,
    branchId: row.branch_id,
    branchName: row.branch_name,
    itemTypeName: row.item_type_name,
    itemCategoryName: row.item_category_name,
    baseUomName: row.base_uom_name,
    isStockItem: row.is_stock_item,
    itemStatus: row.item_status,
    gstRatePercent: row.gst_rate_percent,
    createdAt: row.created_at,
  };
}

export class PostgresItemRepository implements ItemRepository {
  constructor(private readonly db: DatabaseClient) {}

  async findAccessibleOrganizationForUser(organizationId: string, userId: string): Promise<AccessibleOrganization | null> {
    const result = await this.db.query<{ id: string; organization_code: string; organization_name: string; organization_status: OrganizationStatus }>(
      ItemQueries.findAccessibleOrganizationForUser,
      [organizationId, userId],
    );
    const row = result.rows[0];
    if (!row) return null;
    return { id: row.id, organizationCode: row.organization_code, organizationName: row.organization_name, organizationStatus: row.organization_status };
  }

  async findBranchById(branchId: string): Promise<AccessibleBranch | null> {
    const result = await this.db.query<{ id: string; organization_id: string; branch_name: string; branch_status: 'active' | 'inactive' }>(
      ItemQueries.findBranchById,
      [branchId],
    );
    const row = result.rows[0];
    if (!row) return null;
    return { id: row.id, organizationId: row.organization_id, branchName: row.branch_name, branchStatus: row.branch_status };
  }

  async list(userId: string, query: ItemListQuery): Promise<ItemListResult> {
    const { filters, sortColumn, sortDirection, page, pageSize } = query;
    const orderByColumn = ITEM_LIST_SORTABLE_COLUMNS[sortColumn];
    const direction = sortDirection === 'desc' ? 'DESC' : 'ASC';
    const offset = (page - 1) * pageSize;

    const params = [
      userId,
      filters.search ? `%${filters.search}%` : null,
      filters.organizationId ?? null,
      filters.branchId ?? null,
      filters.itemTypeId ?? null,
      filters.itemCategoryId ?? null,
      filters.itemScope ?? null,
      filters.itemStatus ?? null,
      filters.createdAtFrom ?? null,
      filters.createdAtTo ?? null,
    ];

    const [listResult, countResult] = await Promise.all([
      this.db.query<ItemListRow>(ItemQueries.list(orderByColumn, direction), [...params, pageSize, offset]),
      this.db.query<{ total: number }>(ItemQueries.count, params),
    ]);

    return {
      items: listResult.rows.map(mapRowToListItem),
      totalCount: countResult.rows[0]?.total ?? 0,
    };
  }

  async summaryCounts(userId: string): Promise<ItemSummaryCounts> {
    const result = await this.db.query<{ total: number; active: number; inactive: number }>(ItemQueries.summaryCounts, [userId]);
    const row = result.rows[0];
    return { total: row?.total ?? 0, active: row?.active ?? 0, inactive: row?.inactive ?? 0 };
  }

  async create(input: CreateItemInput, createdBy: string): Promise<Item> {
    const result = await this.db.query<ItemRow>(ItemQueries.create, [
      input.organizationId,
      input.branchId ?? null,
      input.itemTypeId,
      input.itemCategoryId ?? null,
      input.baseUomId,
      input.itemCode,
      input.itemName,
      input.displayName ?? null,
      input.brandName ?? null,
      input.shortDescription ?? null,
      input.hsnCode ?? null,
      input.gstRateType,
      input.gstRatePercent ?? null,
      input.isStockItem,
      input.reorderLevel ?? null,
      input.minimumStockLevel ?? null,
      input.maximumStockLevel ?? null,
      input.standardPurchaseRate ?? null,
      input.standardSalesRate ?? null,
      input.currencyCode ?? null,
      input.remarks ?? null,
      createdBy,
    ]);
    return mapRowToItem(result.rows[0]);
  }

  async update(itemId: string, input: UpdateItemInput, updatedBy: string): Promise<Item> {
    const result = await this.db.query<ItemRow>(ItemQueries.update, [
      itemId,
      input.branchId ?? null,
      input.itemTypeId,
      input.itemCategoryId ?? null,
      input.baseUomId,
      input.itemCode,
      input.itemName,
      input.displayName ?? null,
      input.brandName ?? null,
      input.shortDescription ?? null,
      input.hsnCode ?? null,
      input.gstRateType,
      input.gstRatePercent ?? null,
      input.isStockItem,
      input.reorderLevel ?? null,
      input.minimumStockLevel ?? null,
      input.maximumStockLevel ?? null,
      input.standardPurchaseRate ?? null,
      input.standardSalesRate ?? null,
      input.currencyCode ?? null,
      input.itemStatus ?? 'active',
      input.remarks ?? null,
      updatedBy,
    ]);
    return mapRowToItem(result.rows[0]);
  }

  async updateStatus(itemId: string, status: ItemStatus, updatedBy: string): Promise<Item> {
    const result = await this.db.query<ItemRow>(ItemQueries.updateStatus, [itemId, status, updatedBy]);
    return mapRowToItem(result.rows[0]);
  }

  async updateImageMeta(itemId: string, fileName: string, mimeType: string, sizeBytes: number): Promise<void> {
    await this.db.query(ItemQueries.updateImageMeta, [itemId, fileName, mimeType, sizeBytes]);
  }

  async findById(itemId: string): Promise<Item | null> {
    const result = await this.db.query<ItemRow>(ItemQueries.findById, [itemId]);
    return result.rows[0] ? mapRowToItem(result.rows[0]) : null;
  }

  async findListItemById(itemId: string): Promise<ItemListItem | null> {
    const result = await this.db.query<ItemListRow>(ItemQueries.findListItemById, [itemId]);
    return result.rows[0] ? mapRowToListItem(result.rows[0]) : null;
  }

  async findByIdForUser(itemId: string, userId: string): Promise<Item | null> {
    const result = await this.db.query<ItemRow>(ItemQueries.findByIdForUser, [itemId, userId]);
    return result.rows[0] ? mapRowToItem(result.rows[0]) : null;
  }
}

export const itemRepository: ItemRepository = new PostgresItemRepository(queryExecutor);
