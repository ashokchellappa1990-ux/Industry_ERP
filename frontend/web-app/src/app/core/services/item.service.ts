import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { ApiSuccessResponse } from '../../shared/models/api-response.model';
import type {
  CreateItemCategoryRequest,
  CreateItemRequest,
  ItemCategory,
  ItemEditDetail,
  ItemListItem,
  ItemListQuery,
  ItemListResult,
  ItemStatus,
  ItemSummaryCounts,
  ItemViewDetail,
  UpdateItemRequest,
} from '../../shared/models/item.model';

interface ItemResponseData {
  item: ItemListItem;
}

interface ItemEditResponseData {
  item: ItemEditDetail | null;
}

interface ItemViewResponseData {
  item: ItemViewDetail | null;
}

interface ItemSummaryResponseData {
  summary: ItemSummaryCounts;
}

interface ItemCategoryListResponseData {
  categories: ItemCategory[];
}

interface ItemCategoryResponseData {
  category: ItemCategory;
}

@Injectable({ providedIn: 'root' })
export class ItemService {
  private readonly http = inject(HttpClient);

  async createItem(request: CreateItemRequest): Promise<ItemListItem> {
    const response = await firstValueFrom(this.http.post<ApiSuccessResponse<ItemResponseData>>(`${environment.apiBaseUrl}/items`, request));
    return response.data.item;
  }

  async updateItem(itemId: string, request: UpdateItemRequest): Promise<ItemListItem> {
    const response = await firstValueFrom(this.http.put<ApiSuccessResponse<ItemResponseData>>(`${environment.apiBaseUrl}/items/${itemId}`, request));
    return response.data.item;
  }

  async updateItemStatus(itemId: string, itemStatus: ItemStatus): Promise<ItemListItem> {
    const response = await firstValueFrom(
      this.http.patch<ApiSuccessResponse<ItemResponseData>>(`${environment.apiBaseUrl}/items/${itemId}/status`, { itemStatus }),
    );
    return response.data.item;
  }

  getItemForEdit(itemId: string) {
    return this.http.get<ApiSuccessResponse<ItemEditResponseData>>(`${environment.apiBaseUrl}/items/${itemId}/edit`).pipe(map((response) => response.data.item));
  }

  getItemForView(itemId: string) {
    return this.http.get<ApiSuccessResponse<ItemViewResponseData>>(`${environment.apiBaseUrl}/items/${itemId}/view`).pipe(map((response) => response.data.item));
  }

  listItems(query: ItemListQuery) {
    let params = new HttpParams()
      .set('sortColumn', query.sortColumn)
      .set('sortDirection', query.sortDirection)
      .set('page', String(query.page))
      .set('pageSize', String(query.pageSize));

    const filters = query.filters;
    if (filters.search) params = params.set('search', filters.search);
    if (filters.organizationId) params = params.set('organizationId', filters.organizationId);
    if (filters.branchId) params = params.set('branchId', filters.branchId);
    if (filters.itemTypeId) params = params.set('itemTypeId', filters.itemTypeId);
    if (filters.itemCategoryId) params = params.set('itemCategoryId', filters.itemCategoryId);
    if (filters.itemScope) params = params.set('itemScope', filters.itemScope);
    if (filters.itemStatus) params = params.set('itemStatus', filters.itemStatus);
    if (filters.createdAtFrom) params = params.set('createdAtFrom', filters.createdAtFrom);
    if (filters.createdAtTo) params = params.set('createdAtTo', filters.createdAtTo);

    return this.http.get<ApiSuccessResponse<ItemListResult>>(`${environment.apiBaseUrl}/items`, { params }).pipe(map((response) => response.data));
  }

  getSummaryCounts() {
    return this.http
      .get<ApiSuccessResponse<ItemSummaryResponseData>>(`${environment.apiBaseUrl}/items/summary`)
      .pipe(map((response) => response.data.summary));
  }

  listItemCategories(organizationId: string) {
    const params = new HttpParams().set('organizationId', organizationId);
    return this.http
      .get<ApiSuccessResponse<ItemCategoryListResponseData>>(`${environment.apiBaseUrl}/items/categories`, { params })
      .pipe(map((response) => response.data.categories));
  }

  async createItemCategory(request: CreateItemCategoryRequest): Promise<ItemCategory> {
    const response = await firstValueFrom(
      this.http.post<ApiSuccessResponse<ItemCategoryResponseData>>(`${environment.apiBaseUrl}/items/categories`, request),
    );
    return response.data.category;
  }

  async uploadItemImage(itemId: string, file: File): Promise<void> {
    const formData = new FormData();
    formData.append('image', file);
    await firstValueFrom(this.http.post<ApiSuccessResponse<null>>(`${environment.apiBaseUrl}/items/${itemId}/image`, formData));
  }

  getItemImageBlob(itemId: string) {
    return this.http.get(`${environment.apiBaseUrl}/items/${itemId}/image`, { responseType: 'blob' });
  }
}
