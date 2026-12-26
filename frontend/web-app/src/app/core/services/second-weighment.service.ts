import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { ApiSuccessResponse } from '../../shared/models/api-response.model';
import type { GateEntryType } from '../../shared/models/gate-entry.model';
import type {
  CreateSecondWeighmentRequest,
  SecondWeighment,
  SecondWeighmentCompletedListResult,
  SecondWeighmentDetail,
  SecondWeighmentEligibleListResult,
  SecondWeighmentListQuery,
  SecondWeighmentSummaryCounts,
  UpdateSecondWeighmentRequest,
} from '../../shared/models/second-weighment.model';

interface SecondWeighmentResponseData {
  secondWeighment: SecondWeighment;
}

interface SecondWeighmentDetailResponseData {
  secondWeighment: SecondWeighmentDetail;
}

function toListParams(query: SecondWeighmentListQuery): HttpParams {
  let params = new HttpParams().set('page', String(query.page)).set('pageSize', String(query.pageSize));
  const filters = query.filters;
  if (filters.entryType) params = params.set('entryType', filters.entryType);
  if (filters.search) params = params.set('search', filters.search);
  if (filters.arrivalFrom) params = params.set('arrivalFrom', filters.arrivalFrom);
  if (filters.arrivalTo) params = params.set('arrivalTo', filters.arrivalTo);
  return params;
}

@Injectable({ providedIn: 'root' })
export class SecondWeighmentService {
  private readonly http = inject(HttpClient);

  listEligibleGateEntries(query: SecondWeighmentListQuery) {
    return this.http
      .get<ApiSuccessResponse<SecondWeighmentEligibleListResult>>(`${environment.apiBaseUrl}/second-weighments/eligible-gate-entries`, {
        params: toListParams(query),
      })
      .pipe(map((response) => response.data));
  }

  listCompleted(query: SecondWeighmentListQuery) {
    return this.http
      .get<ApiSuccessResponse<SecondWeighmentCompletedListResult>>(`${environment.apiBaseUrl}/second-weighments`, { params: toListParams(query) })
      .pipe(map((response) => response.data));
  }

  getSummaryCounts(entryType?: GateEntryType) {
    let params = new HttpParams();
    if (entryType) params = params.set('entryType', entryType);

    return this.http
      .get<ApiSuccessResponse<SecondWeighmentSummaryCounts>>(`${environment.apiBaseUrl}/second-weighments/summary`, { params })
      .pipe(map((response) => response.data));
  }

  async createSecondWeighment(request: CreateSecondWeighmentRequest): Promise<SecondWeighment> {
    const response = await firstValueFrom(
      this.http.post<ApiSuccessResponse<SecondWeighmentResponseData>>(`${environment.apiBaseUrl}/second-weighments`, request),
    );
    return response.data.secondWeighment;
  }

  getDetail(id: string) {
    return this.http
      .get<ApiSuccessResponse<SecondWeighmentDetailResponseData>>(`${environment.apiBaseUrl}/second-weighments/${id}`)
      .pipe(map((response) => response.data.secondWeighment));
  }

  async updateSecondWeighment(id: string, request: UpdateSecondWeighmentRequest): Promise<SecondWeighmentDetail> {
    const response = await firstValueFrom(
      this.http.put<ApiSuccessResponse<SecondWeighmentDetailResponseData>>(`${environment.apiBaseUrl}/second-weighments/${id}`, request),
    );
    return response.data.secondWeighment;
  }
}
