import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { ApiSuccessResponse } from '../../shared/models/api-response.model';
import type {
  CreateStorageLocationRequest,
  StorageLocationEditDetail,
  StorageLocationListItem,
  StorageLocationListQuery,
  StorageLocationListResult,
  StorageLocationOption,
  StorageLocationStatus,
  StorageLocationSummaryCounts,
  StorageLocationViewDetail,
  UpdateStorageLocationRequest,
} from '../../shared/models/storage-location.model';

interface StorageLocationResponseData {
  storageLocation: StorageLocationListItem;
}

interface StorageLocationEditResponseData {
  storageLocation: StorageLocationEditDetail | null;
}

interface StorageLocationViewResponseData {
  storageLocation: StorageLocationViewDetail | null;
}

interface StorageLocationSummaryResponseData {
  summary: StorageLocationSummaryCounts;
}

interface StorageLocationOptionsResponseData {
  storageLocations: StorageLocationOption[];
}

@Injectable({ providedIn: 'root' })
export class StorageLocationService {
  private readonly http = inject(HttpClient);

  async createStorageLocation(request: CreateStorageLocationRequest): Promise<StorageLocationListItem> {
    const response = await firstValueFrom(
      this.http.post<ApiSuccessResponse<StorageLocationResponseData>>(`${environment.apiBaseUrl}/storage-locations`, request),
    );
    return response.data.storageLocation;
  }

  async updateStorageLocation(storageLocationId: string, request: UpdateStorageLocationRequest): Promise<StorageLocationListItem> {
    const response = await firstValueFrom(
      this.http.put<ApiSuccessResponse<StorageLocationResponseData>>(`${environment.apiBaseUrl}/storage-locations/${storageLocationId}`, request),
    );
    return response.data.storageLocation;
  }

  async updateStorageLocationStatus(storageLocationId: string, storageLocationStatus: StorageLocationStatus): Promise<StorageLocationListItem> {
    const response = await firstValueFrom(
      this.http.patch<ApiSuccessResponse<StorageLocationResponseData>>(`${environment.apiBaseUrl}/storage-locations/${storageLocationId}/status`, {
        storageLocationStatus,
      }),
    );
    return response.data.storageLocation;
  }

  getStorageLocationForEdit(storageLocationId: string) {
    return this.http
      .get<ApiSuccessResponse<StorageLocationEditResponseData>>(`${environment.apiBaseUrl}/storage-locations/${storageLocationId}/edit`)
      .pipe(map((response) => response.data.storageLocation));
  }

  getStorageLocationForView(storageLocationId: string) {
    return this.http
      .get<ApiSuccessResponse<StorageLocationViewResponseData>>(`${environment.apiBaseUrl}/storage-locations/${storageLocationId}/view`)
      .pipe(map((response) => response.data.storageLocation));
  }

  listStorageLocations(query: StorageLocationListQuery) {
    let params = new HttpParams()
      .set('sortColumn', query.sortColumn)
      .set('sortDirection', query.sortDirection)
      .set('page', String(query.page))
      .set('pageSize', String(query.pageSize));

    const filters = query.filters;
    if (filters.search) params = params.set('search', filters.search);
    if (filters.organizationId) params = params.set('organizationId', filters.organizationId);
    if (filters.branchId) params = params.set('branchId', filters.branchId);
    if (filters.warehouseId) params = params.set('warehouseId', filters.warehouseId);
    if (filters.storageLocationTypeId) params = params.set('storageLocationTypeId', filters.storageLocationTypeId);
    if (filters.storageStructure) params = params.set('storageStructure', filters.storageStructure);
    if (filters.storageLocationStatus) params = params.set('storageLocationStatus', filters.storageLocationStatus);
    if (filters.createdAtFrom) params = params.set('createdAtFrom', filters.createdAtFrom);
    if (filters.createdAtTo) params = params.set('createdAtTo', filters.createdAtTo);

    return this.http
      .get<ApiSuccessResponse<StorageLocationListResult>>(`${environment.apiBaseUrl}/storage-locations`, { params })
      .pipe(map((response) => response.data));
  }

  getSummaryCounts() {
    return this.http
      .get<ApiSuccessResponse<StorageLocationSummaryResponseData>>(`${environment.apiBaseUrl}/storage-locations/summary`)
      .pipe(map((response) => response.data.summary));
  }

  listActiveByBranch(branchId: string) {
    return this.http
      .get<ApiSuccessResponse<StorageLocationOptionsResponseData>>(`${environment.apiBaseUrl}/storage-locations/by-branch/${branchId}`)
      .pipe(map((response) => response.data.storageLocations));
  }

  listActiveByWarehouse(warehouseId: string) {
    return this.http
      .get<ApiSuccessResponse<StorageLocationOptionsResponseData>>(`${environment.apiBaseUrl}/storage-locations/by-warehouse/${warehouseId}`)
      .pipe(map((response) => response.data.storageLocations));
  }
}
