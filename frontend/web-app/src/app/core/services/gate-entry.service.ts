import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { ApiSuccessResponse } from '../../shared/models/api-response.model';
import type {
  CreateGateEntryRequest,
  GateEntryEditDetail,
  GateEntryListItem,
  GateEntryListQuery,
  GateEntryListResult,
  GateEntryStatusAction,
  GateEntrySummaryCounts,
  GateEntryType,
  GateEntryViewDetail,
  UpdateGateEntryRequest,
} from '../../shared/models/gate-entry.model';

interface GateEntryResponseData {
  gateEntry: GateEntryListItem;
}

interface GateEntryEditResponseData {
  gateEntry: GateEntryEditDetail | null;
}

interface GateEntryViewResponseData {
  gateEntry: GateEntryViewDetail | null;
}

@Injectable({ providedIn: 'root' })
export class GateEntryService {
  private readonly http = inject(HttpClient);

  async createGateEntry(request: CreateGateEntryRequest): Promise<GateEntryListItem> {
    const response = await firstValueFrom(this.http.post<ApiSuccessResponse<GateEntryResponseData>>(`${environment.apiBaseUrl}/gate-entries`, request));
    return response.data.gateEntry;
  }

  async updateGateEntry(gateEntryId: string, request: UpdateGateEntryRequest): Promise<GateEntryListItem> {
    const response = await firstValueFrom(
      this.http.put<ApiSuccessResponse<GateEntryResponseData>>(`${environment.apiBaseUrl}/gate-entries/${gateEntryId}`, request),
    );
    return response.data.gateEntry;
  }

  async transitionStatus(gateEntryId: string, action: GateEntryStatusAction, remarks?: string): Promise<GateEntryListItem> {
    const response = await firstValueFrom(
      this.http.patch<ApiSuccessResponse<GateEntryResponseData>>(`${environment.apiBaseUrl}/gate-entries/${gateEntryId}/status`, { action, remarks }),
    );
    return response.data.gateEntry;
  }

  getGateEntryForEdit(gateEntryId: string) {
    return this.http
      .get<ApiSuccessResponse<GateEntryEditResponseData>>(`${environment.apiBaseUrl}/gate-entries/${gateEntryId}/edit`)
      .pipe(map((response) => response.data.gateEntry));
  }

  getGateEntryForView(gateEntryId: string) {
    return this.http
      .get<ApiSuccessResponse<GateEntryViewResponseData>>(`${environment.apiBaseUrl}/gate-entries/${gateEntryId}/view`)
      .pipe(map((response) => response.data.gateEntry));
  }

  listGateEntries(query: GateEntryListQuery) {
    let params = new HttpParams()
      .set('sortColumn', query.sortColumn)
      .set('sortDirection', query.sortDirection)
      .set('page', String(query.page))
      .set('pageSize', String(query.pageSize));

    const filters = query.filters;
    if (filters.search) params = params.set('search', filters.search);
    if (filters.organizationId) params = params.set('organizationId', filters.organizationId);
    if (filters.branchId) params = params.set('branchId', filters.branchId);
    if (filters.entryType) params = params.set('entryType', filters.entryType);
    if (filters.gateEntryStatus) params = params.set('gateEntryStatus', filters.gateEntryStatus);
    if (filters.entryDateFrom) params = params.set('entryDateFrom', filters.entryDateFrom);
    if (filters.entryDateTo) params = params.set('entryDateTo', filters.entryDateTo);

    return this.http
      .get<ApiSuccessResponse<GateEntryListResult>>(`${environment.apiBaseUrl}/gate-entries`, { params })
      .pipe(map((response) => response.data));
  }

  getSummaryCounts(entryType?: GateEntryType) {
    let params = new HttpParams();
    if (entryType) params = params.set('entryType', entryType);

    return this.http
      .get<ApiSuccessResponse<GateEntrySummaryCounts>>(`${environment.apiBaseUrl}/gate-entries/summary`, { params })
      .pipe(map((response) => response.data));
  }
}
