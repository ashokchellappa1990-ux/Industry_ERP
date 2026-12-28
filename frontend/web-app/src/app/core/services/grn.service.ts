import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { ApiSuccessResponse } from '../../shared/models/api-response.model';
import type {
  CreateGrnRequest,
  GrnEditDetail,
  GrnEligibleGateEntryQuery,
  GrnEligibleGateEntryResult,
  GrnListItem,
  GrnListQuery,
  GrnListResult,
  GrnStatusAction,
  GrnSummaryCounts,
  GrnViewDetail,
  UpdateGrnRequest,
} from '../../shared/models/grn.model';

interface GrnResponseData {
  grn: GrnListItem;
}

interface GrnEditResponseData {
  grn: GrnEditDetail | null;
}

interface GrnViewResponseData {
  grn: GrnViewDetail | null;
}

@Injectable({ providedIn: 'root' })
export class GrnService {
  private readonly http = inject(HttpClient);

  async createGrn(request: CreateGrnRequest): Promise<GrnListItem> {
    const response = await firstValueFrom(this.http.post<ApiSuccessResponse<GrnResponseData>>(`${environment.apiBaseUrl}/grns`, request));
    return response.data.grn;
  }

  async updateGrn(grnId: string, request: UpdateGrnRequest): Promise<GrnListItem> {
    const response = await firstValueFrom(this.http.put<ApiSuccessResponse<GrnResponseData>>(`${environment.apiBaseUrl}/grns/${grnId}`, request));
    return response.data.grn;
  }

  async transitionStatus(grnId: string, action: GrnStatusAction, remarks?: string): Promise<GrnListItem> {
    const response = await firstValueFrom(
      this.http.patch<ApiSuccessResponse<GrnResponseData>>(`${environment.apiBaseUrl}/grns/${grnId}/status`, { action, remarks }),
    );
    return response.data.grn;
  }

  getGrnForEdit(grnId: string) {
    return this.http.get<ApiSuccessResponse<GrnEditResponseData>>(`${environment.apiBaseUrl}/grns/${grnId}/edit`).pipe(map((response) => response.data.grn));
  }

  getGrnForView(grnId: string) {
    return this.http.get<ApiSuccessResponse<GrnViewResponseData>>(`${environment.apiBaseUrl}/grns/${grnId}/view`).pipe(map((response) => response.data.grn));
  }

  listGrns(query: GrnListQuery) {
    let params = new HttpParams()
      .set('sortColumn', query.sortColumn)
      .set('sortDirection', query.sortDirection)
      .set('page', String(query.page))
      .set('pageSize', String(query.pageSize));

    const filters = query.filters;
    if (filters.search) params = params.set('search', filters.search);
    if (filters.organizationId) params = params.set('organizationId', filters.organizationId);
    if (filters.branchId) params = params.set('branchId', filters.branchId);
    if (filters.supplierId) params = params.set('supplierId', filters.supplierId);
    if (filters.supplierName) params = params.set('supplierName', filters.supplierName);
    if (filters.sourceType) params = params.set('sourceType', filters.sourceType);
    if (filters.grnStatus) params = params.set('grnStatus', filters.grnStatus);
    if (filters.paymentStatus) params = params.set('paymentStatus', filters.paymentStatus);
    if (filters.purchaseInvoiceStatus) params = params.set('purchaseInvoiceStatus', filters.purchaseInvoiceStatus);
    if (filters.grnDateFrom) params = params.set('grnDateFrom', filters.grnDateFrom);
    if (filters.grnDateTo) params = params.set('grnDateTo', filters.grnDateTo);

    return this.http.get<ApiSuccessResponse<GrnListResult>>(`${environment.apiBaseUrl}/grns`, { params }).pipe(map((response) => response.data));
  }

  getSummaryCounts() {
    return this.http.get<ApiSuccessResponse<GrnSummaryCounts>>(`${environment.apiBaseUrl}/grns/summary`).pipe(map((response) => response.data));
  }

  listEligibleGateEntries(query: GrnEligibleGateEntryQuery) {
    let params = new HttpParams()
      .set('sortColumn', query.sortColumn)
      .set('sortDirection', query.sortDirection)
      .set('page', String(query.page))
      .set('pageSize', String(query.pageSize));
    if (query.search) params = params.set('search', query.search);
    if (query.supplierName) params = params.set('supplierName', query.supplierName);

    return this.http
      .get<ApiSuccessResponse<GrnEligibleGateEntryResult>>(`${environment.apiBaseUrl}/grns/eligible-gate-entries`, { params })
      .pipe(map((response) => response.data));
  }
}
