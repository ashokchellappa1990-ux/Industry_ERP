import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { ApiSuccessResponse } from '../../shared/models/api-response.model';
import type {
  CreateCustomerRequest,
  CustomerEditDetail,
  CustomerListItem,
  CustomerListQuery,
  CustomerListResult,
  CustomerStatus,
  CustomerSummaryCounts,
  CustomerViewDetail,
  UpdateCustomerRequest,
} from '../../shared/models/customer.model';
import { extractWarnings } from '../../shared/utilities/api-warnings.util';

export interface SavedCustomerResult {
  item: CustomerListItem;
  warnings: string[];
}

interface CustomerResponseData {
  customer: CustomerListItem;
}

interface CustomerEditResponseData {
  customer: CustomerEditDetail | null;
}

interface CustomerViewResponseData {
  customer: CustomerViewDetail | null;
}

interface CustomerSummaryResponseData {
  summary: CustomerSummaryCounts;
}

@Injectable({ providedIn: 'root' })
export class CustomerService {
  private readonly http = inject(HttpClient);

  async createCustomer(request: CreateCustomerRequest): Promise<SavedCustomerResult> {
    const response = await firstValueFrom(this.http.post<ApiSuccessResponse<CustomerResponseData>>(`${environment.apiBaseUrl}/customers`, request));
    return { item: response.data.customer, warnings: extractWarnings(response.meta) };
  }

  async updateCustomer(customerId: string, request: UpdateCustomerRequest): Promise<SavedCustomerResult> {
    const response = await firstValueFrom(
      this.http.put<ApiSuccessResponse<CustomerResponseData>>(`${environment.apiBaseUrl}/customers/${customerId}`, request),
    );
    return { item: response.data.customer, warnings: extractWarnings(response.meta) };
  }

  async updateCustomerStatus(customerId: string, customerStatus: CustomerStatus): Promise<CustomerListItem> {
    const response = await firstValueFrom(
      this.http.patch<ApiSuccessResponse<CustomerResponseData>>(`${environment.apiBaseUrl}/customers/${customerId}/status`, { customerStatus }),
    );
    return response.data.customer;
  }

  getCustomerForEdit(customerId: string) {
    return this.http
      .get<ApiSuccessResponse<CustomerEditResponseData>>(`${environment.apiBaseUrl}/customers/${customerId}/edit`)
      .pipe(map((response) => response.data.customer));
  }

  getCustomerForView(customerId: string) {
    return this.http
      .get<ApiSuccessResponse<CustomerViewResponseData>>(`${environment.apiBaseUrl}/customers/${customerId}/view`)
      .pipe(map((response) => response.data.customer));
  }

  listCustomers(query: CustomerListQuery) {
    let params = new HttpParams()
      .set('sortColumn', query.sortColumn)
      .set('sortDirection', query.sortDirection)
      .set('page', String(query.page))
      .set('pageSize', String(query.pageSize));

    const filters = query.filters;
    if (filters.search) params = params.set('search', filters.search);
    if (filters.organizationId) params = params.set('organizationId', filters.organizationId);
    if (filters.branchId) params = params.set('branchId', filters.branchId);
    if (filters.customerTypeId) params = params.set('customerTypeId', filters.customerTypeId);
    if (filters.countryCode) params = params.set('countryCode', filters.countryCode);
    if (filters.stateId) params = params.set('stateId', filters.stateId);
    if (filters.customerScope) params = params.set('customerScope', filters.customerScope);
    if (filters.customerStatus) params = params.set('customerStatus', filters.customerStatus);
    if (filters.createdAtFrom) params = params.set('createdAtFrom', filters.createdAtFrom);
    if (filters.createdAtTo) params = params.set('createdAtTo', filters.createdAtTo);

    return this.http
      .get<ApiSuccessResponse<CustomerListResult>>(`${environment.apiBaseUrl}/customers`, { params })
      .pipe(map((response) => response.data));
  }

  getSummaryCounts() {
    return this.http
      .get<ApiSuccessResponse<CustomerSummaryResponseData>>(`${environment.apiBaseUrl}/customers/summary`)
      .pipe(map((response) => response.data.summary));
  }
}
