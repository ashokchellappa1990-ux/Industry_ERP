import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { ApiSuccessResponse } from '../../shared/models/api-response.model';
import type {
  CreateWarehouseRequest,
  UpdateWarehouseRequest,
  WarehouseEditDetail,
  WarehouseListItem,
  WarehouseListQuery,
  WarehouseListResult,
  WarehouseOption,
  WarehouseStatus,
  WarehouseSummaryCounts,
  WarehouseViewDetail,
} from '../../shared/models/warehouse.model';

interface WarehouseResponseData {
  warehouse: WarehouseListItem;
}

interface WarehouseEditResponseData {
  warehouse: WarehouseEditDetail | null;
}

interface WarehouseViewResponseData {
  warehouse: WarehouseViewDetail | null;
}

interface WarehouseSummaryResponseData {
  summary: WarehouseSummaryCounts;
}

interface WarehouseOptionsResponseData {
  warehouses: WarehouseOption[];
}

@Injectable({ providedIn: 'root' })
export class WarehouseService {
  private readonly http = inject(HttpClient);

  async createWarehouse(request: CreateWarehouseRequest): Promise<WarehouseListItem> {
    const response = await firstValueFrom(
      this.http.post<ApiSuccessResponse<WarehouseResponseData>>(`${environment.apiBaseUrl}/warehouses`, request),
    );
    return response.data.warehouse;
  }

  async updateWarehouse(warehouseId: string, request: UpdateWarehouseRequest): Promise<WarehouseListItem> {
    const response = await firstValueFrom(
      this.http.put<ApiSuccessResponse<WarehouseResponseData>>(`${environment.apiBaseUrl}/warehouses/${warehouseId}`, request),
    );
    return response.data.warehouse;
  }

  async updateWarehouseStatus(warehouseId: string, warehouseStatus: WarehouseStatus): Promise<WarehouseListItem> {
    const response = await firstValueFrom(
      this.http.patch<ApiSuccessResponse<WarehouseResponseData>>(`${environment.apiBaseUrl}/warehouses/${warehouseId}/status`, { warehouseStatus }),
    );
    return response.data.warehouse;
  }

  getWarehouseForEdit(warehouseId: string) {
    return this.http
      .get<ApiSuccessResponse<WarehouseEditResponseData>>(`${environment.apiBaseUrl}/warehouses/${warehouseId}/edit`)
      .pipe(map((response) => response.data.warehouse));
  }

  getWarehouseForView(warehouseId: string) {
    return this.http
      .get<ApiSuccessResponse<WarehouseViewResponseData>>(`${environment.apiBaseUrl}/warehouses/${warehouseId}/view`)
      .pipe(map((response) => response.data.warehouse));
  }

  listWarehouses(query: WarehouseListQuery) {
    let params = new HttpParams()
      .set('sortColumn', query.sortColumn)
      .set('sortDirection', query.sortDirection)
      .set('page', String(query.page))
      .set('pageSize', String(query.pageSize));

    const filters = query.filters;
    if (filters.search) params = params.set('search', filters.search);
    if (filters.organizationId) params = params.set('organizationId', filters.organizationId);
    if (filters.branchId) params = params.set('branchId', filters.branchId);
    if (filters.warehouseTypeId) params = params.set('warehouseTypeId', filters.warehouseTypeId);
    if (filters.warehouseStatus) params = params.set('warehouseStatus', filters.warehouseStatus);
    if (filters.isDefault !== undefined) params = params.set('isDefault', String(filters.isDefault));
    if (filters.createdAtFrom) params = params.set('createdAtFrom', filters.createdAtFrom);
    if (filters.createdAtTo) params = params.set('createdAtTo', filters.createdAtTo);

    return this.http
      .get<ApiSuccessResponse<WarehouseListResult>>(`${environment.apiBaseUrl}/warehouses`, { params })
      .pipe(map((response) => response.data));
  }

  getSummaryCounts() {
    return this.http
      .get<ApiSuccessResponse<WarehouseSummaryResponseData>>(`${environment.apiBaseUrl}/warehouses/summary`)
      .pipe(map((response) => response.data.summary));
  }

  listActiveByBranch(branchId: string) {
    return this.http
      .get<ApiSuccessResponse<WarehouseOptionsResponseData>>(`${environment.apiBaseUrl}/warehouses/by-branch/${branchId}`)
      .pipe(map((response) => response.data.warehouses));
  }
}
