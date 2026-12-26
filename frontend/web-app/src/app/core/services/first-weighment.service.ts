import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { ApiSuccessResponse } from '../../shared/models/api-response.model';
import type {
  CreateFirstWeighmentRequest,
  FirstWeighment,
  FirstWeighmentCompletedListResult,
  FirstWeighmentDetail,
  FirstWeighmentEligibleListResult,
  FirstWeighmentListQuery,
  FirstWeighmentSummaryCounts,
  UpdateFirstWeighmentRequest,
} from '../../shared/models/first-weighment.model';
import type { GateEntryType } from '../../shared/models/gate-entry.model';

interface FirstWeighmentResponseData {
  firstWeighment: FirstWeighment;
}

interface FirstWeighmentDetailResponseData {
  firstWeighment: FirstWeighmentDetail;
}

function toListParams(query: FirstWeighmentListQuery): HttpParams {
  let params = new HttpParams().set('page', String(query.page)).set('pageSize', String(query.pageSize));
  const filters = query.filters;
  if (filters.entryType) params = params.set('entryType', filters.entryType);
  if (filters.search) params = params.set('search', filters.search);
  if (filters.arrivalFrom) params = params.set('arrivalFrom', filters.arrivalFrom);
  if (filters.arrivalTo) params = params.set('arrivalTo', filters.arrivalTo);
  return params;
}

@Injectable({ providedIn: 'root' })
export class FirstWeighmentService {
  private readonly http = inject(HttpClient);

  listEligibleGateEntries(query: FirstWeighmentListQuery) {
    return this.http
      .get<ApiSuccessResponse<FirstWeighmentEligibleListResult>>(`${environment.apiBaseUrl}/first-weighments/eligible-gate-entries`, {
        params: toListParams(query),
      })
      .pipe(map((response) => response.data));
  }

  listCompleted(query: FirstWeighmentListQuery) {
    return this.http
      .get<ApiSuccessResponse<FirstWeighmentCompletedListResult>>(`${environment.apiBaseUrl}/first-weighments`, { params: toListParams(query) })
      .pipe(map((response) => response.data));
  }

  getSummaryCounts(entryType?: GateEntryType) {
    let params = new HttpParams();
    if (entryType) params = params.set('entryType', entryType);

    return this.http
      .get<ApiSuccessResponse<FirstWeighmentSummaryCounts>>(`${environment.apiBaseUrl}/first-weighments/summary`, { params })
      .pipe(map((response) => response.data));
  }

  async createFirstWeighment(request: CreateFirstWeighmentRequest): Promise<FirstWeighment> {
    const response = await firstValueFrom(
      this.http.post<ApiSuccessResponse<FirstWeighmentResponseData>>(`${environment.apiBaseUrl}/first-weighments`, request),
    );
    return response.data.firstWeighment;
  }

  getDetail(id: string) {
    return this.http
      .get<ApiSuccessResponse<FirstWeighmentDetailResponseData>>(`${environment.apiBaseUrl}/first-weighments/${id}`)
      .pipe(map((response) => response.data.firstWeighment));
  }

  async updateFirstWeighment(id: string, request: UpdateFirstWeighmentRequest): Promise<FirstWeighmentDetail> {
    const response = await firstValueFrom(
      this.http.put<ApiSuccessResponse<FirstWeighmentDetailResponseData>>(`${environment.apiBaseUrl}/first-weighments/${id}`, request),
    );
    return response.data.firstWeighment;
  }
}
