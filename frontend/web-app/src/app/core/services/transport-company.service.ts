import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { ApiSuccessResponse } from '../../shared/models/api-response.model';
import type {
  CreateTransportCompanyRequest,
  TransportCompanyEditDetail,
  TransportCompanyListItem,
  TransportCompanyListQuery,
  TransportCompanyListResult,
  TransportCompanyStatus,
  TransportCompanySummaryCounts,
  TransportCompanyViewDetail,
  UpdateTransportCompanyRequest,
} from '../../shared/models/transport-company.model';

interface TransportCompanyResponseData {
  transportCompany: TransportCompanyListItem;
}

interface TransportCompanyEditResponseData {
  transportCompany: TransportCompanyEditDetail | null;
}

interface TransportCompanyViewResponseData {
  transportCompany: TransportCompanyViewDetail | null;
}

interface TransportCompanySummaryResponseData {
  summary: TransportCompanySummaryCounts;
}

interface TransportCompanyOptionsResponseData {
  items: TransportCompanyListItem[];
}

@Injectable({ providedIn: 'root' })
export class TransportCompanyService {
  private readonly http = inject(HttpClient);

  async createTransportCompany(request: CreateTransportCompanyRequest): Promise<TransportCompanyListItem> {
    const response = await firstValueFrom(
      this.http.post<ApiSuccessResponse<TransportCompanyResponseData>>(`${environment.apiBaseUrl}/transport-companies`, request),
    );
    return response.data.transportCompany;
  }

  async updateTransportCompany(transportCompanyId: string, request: UpdateTransportCompanyRequest): Promise<TransportCompanyListItem> {
    const response = await firstValueFrom(
      this.http.put<ApiSuccessResponse<TransportCompanyResponseData>>(`${environment.apiBaseUrl}/transport-companies/${transportCompanyId}`, request),
    );
    return response.data.transportCompany;
  }

  async updateTransportCompanyStatus(transportCompanyId: string, transportCompanyStatus: TransportCompanyStatus): Promise<TransportCompanyListItem> {
    const response = await firstValueFrom(
      this.http.patch<ApiSuccessResponse<TransportCompanyResponseData>>(`${environment.apiBaseUrl}/transport-companies/${transportCompanyId}/status`, {
        transportCompanyStatus,
      }),
    );
    return response.data.transportCompany;
  }

  getTransportCompanyForEdit(transportCompanyId: string) {
    return this.http
      .get<ApiSuccessResponse<TransportCompanyEditResponseData>>(`${environment.apiBaseUrl}/transport-companies/${transportCompanyId}/edit`)
      .pipe(map((response) => response.data.transportCompany));
  }

  getTransportCompanyForView(transportCompanyId: string) {
    return this.http
      .get<ApiSuccessResponse<TransportCompanyViewResponseData>>(`${environment.apiBaseUrl}/transport-companies/${transportCompanyId}/view`)
      .pipe(map((response) => response.data.transportCompany));
  }

  listTransportCompanies(query: TransportCompanyListQuery) {
    let params = new HttpParams()
      .set('sortColumn', query.sortColumn)
      .set('sortDirection', query.sortDirection)
      .set('page', String(query.page))
      .set('pageSize', String(query.pageSize));

    const filters = query.filters;
    if (filters.search) params = params.set('search', filters.search);
    if (filters.organizationId) params = params.set('organizationId', filters.organizationId);
    if (filters.branchId) params = params.set('branchId', filters.branchId);
    if (filters.transportCompanyStatus) params = params.set('transportCompanyStatus', filters.transportCompanyStatus);
    if (filters.createdAtFrom) params = params.set('createdAtFrom', filters.createdAtFrom);
    if (filters.createdAtTo) params = params.set('createdAtTo', filters.createdAtTo);

    return this.http
      .get<ApiSuccessResponse<TransportCompanyListResult>>(`${environment.apiBaseUrl}/transport-companies`, { params })
      .pipe(map((response) => response.data));
  }

  /** Active transport companies for one organization - used by Vehicle Setup's Transporter picker. */
  listOptions(organizationId: string) {
    const params = new HttpParams().set('organizationId', organizationId);
    return this.http
      .get<ApiSuccessResponse<TransportCompanyOptionsResponseData>>(`${environment.apiBaseUrl}/transport-companies/options`, { params })
      .pipe(map((response) => response.data.items));
  }

  getSummaryCounts() {
    return this.http
      .get<ApiSuccessResponse<TransportCompanySummaryResponseData>>(`${environment.apiBaseUrl}/transport-companies/summary`)
      .pipe(map((response) => response.data.summary));
  }
}
