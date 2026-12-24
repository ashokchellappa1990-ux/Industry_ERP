import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { ApiSuccessResponse } from '../../shared/models/api-response.model';
import type {
  CreateSupplierRequest,
  SupplierEditDetail,
  SupplierListItem,
  SupplierListQuery,
  SupplierListResult,
  SupplierStatus,
  SupplierSummaryCounts,
  SupplierViewDetail,
  UpdateSupplierRequest,
} from '../../shared/models/supplier.model';
import { extractWarnings } from '../../shared/utilities/api-warnings.util';

export interface SavedSupplierResult {
  item: SupplierListItem;
  warnings: string[];
}

interface SupplierResponseData {
  supplier: SupplierListItem;
}

interface SupplierEditResponseData {
  supplier: SupplierEditDetail | null;
}

interface SupplierViewResponseData {
  supplier: SupplierViewDetail | null;
}

interface SupplierSummaryResponseData {
  summary: SupplierSummaryCounts;
}

@Injectable({ providedIn: 'root' })
export class SupplierService {
  private readonly http = inject(HttpClient);

  async createSupplier(request: CreateSupplierRequest): Promise<SavedSupplierResult> {
    const response = await firstValueFrom(this.http.post<ApiSuccessResponse<SupplierResponseData>>(`${environment.apiBaseUrl}/suppliers`, request));
    return { item: response.data.supplier, warnings: extractWarnings(response.meta) };
  }

  async updateSupplier(supplierId: string, request: UpdateSupplierRequest): Promise<SavedSupplierResult> {
    const response = await firstValueFrom(
      this.http.put<ApiSuccessResponse<SupplierResponseData>>(`${environment.apiBaseUrl}/suppliers/${supplierId}`, request),
    );
    return { item: response.data.supplier, warnings: extractWarnings(response.meta) };
  }

  async updateSupplierStatus(supplierId: string, supplierStatus: SupplierStatus): Promise<SupplierListItem> {
    const response = await firstValueFrom(
      this.http.patch<ApiSuccessResponse<SupplierResponseData>>(`${environment.apiBaseUrl}/suppliers/${supplierId}/status`, { supplierStatus }),
    );
    return response.data.supplier;
  }

  getSupplierForEdit(supplierId: string) {
    return this.http
      .get<ApiSuccessResponse<SupplierEditResponseData>>(`${environment.apiBaseUrl}/suppliers/${supplierId}/edit`)
      .pipe(map((response) => response.data.supplier));
  }

  getSupplierForView(supplierId: string) {
    return this.http
      .get<ApiSuccessResponse<SupplierViewResponseData>>(`${environment.apiBaseUrl}/suppliers/${supplierId}/view`)
      .pipe(map((response) => response.data.supplier));
  }

  listSuppliers(query: SupplierListQuery) {
    let params = new HttpParams()
      .set('sortColumn', query.sortColumn)
      .set('sortDirection', query.sortDirection)
      .set('page', String(query.page))
      .set('pageSize', String(query.pageSize));

    const filters = query.filters;
    if (filters.search) params = params.set('search', filters.search);
    if (filters.organizationId) params = params.set('organizationId', filters.organizationId);
    if (filters.branchId) params = params.set('branchId', filters.branchId);
    if (filters.supplierTypeId) params = params.set('supplierTypeId', filters.supplierTypeId);
    if (filters.excludeTransportLinked) params = params.set('excludeTransportLinked', 'true');
    if (filters.countryCode) params = params.set('countryCode', filters.countryCode);
    if (filters.stateId) params = params.set('stateId', filters.stateId);
    if (filters.supplierScope) params = params.set('supplierScope', filters.supplierScope);
    if (filters.supplierStatus) params = params.set('supplierStatus', filters.supplierStatus);
    if (filters.createdAtFrom) params = params.set('createdAtFrom', filters.createdAtFrom);
    if (filters.createdAtTo) params = params.set('createdAtTo', filters.createdAtTo);

    return this.http
      .get<ApiSuccessResponse<SupplierListResult>>(`${environment.apiBaseUrl}/suppliers`, { params })
      .pipe(map((response) => response.data));
  }

  getSummaryCounts() {
    return this.http
      .get<ApiSuccessResponse<SupplierSummaryResponseData>>(`${environment.apiBaseUrl}/suppliers/summary`)
      .pipe(map((response) => response.data.summary));
  }
}
