import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { ApiSuccessResponse } from '../../shared/models/api-response.model';
import type {
  CreateDiscountRequest,
  DiscountEditDetail,
  DiscountListItem,
  DiscountListQuery,
  DiscountListResult,
  DiscountStatus,
  DiscountSummaryCounts,
  DiscountViewDetail,
  UpdateDiscountRequest,
} from '../../shared/models/discount.model';

interface DiscountResponseData {
  discount: DiscountListItem;
}

interface DiscountEditResponseData {
  discount: DiscountEditDetail | null;
}

interface DiscountViewResponseData {
  discount: DiscountViewDetail | null;
}

interface DiscountSummaryResponseData {
  summary: DiscountSummaryCounts;
}

@Injectable({ providedIn: 'root' })
export class DiscountService {
  private readonly http = inject(HttpClient);

  async createDiscount(request: CreateDiscountRequest): Promise<DiscountListItem> {
    const response = await firstValueFrom(this.http.post<ApiSuccessResponse<DiscountResponseData>>(`${environment.apiBaseUrl}/discounts`, request));
    return response.data.discount;
  }

  async updateDiscount(discountId: string, request: UpdateDiscountRequest): Promise<DiscountListItem> {
    const response = await firstValueFrom(
      this.http.put<ApiSuccessResponse<DiscountResponseData>>(`${environment.apiBaseUrl}/discounts/${discountId}`, request),
    );
    return response.data.discount;
  }

  async updateDiscountStatus(discountId: string, discountStatus: DiscountStatus): Promise<DiscountListItem> {
    const response = await firstValueFrom(
      this.http.patch<ApiSuccessResponse<DiscountResponseData>>(`${environment.apiBaseUrl}/discounts/${discountId}/status`, { discountStatus }),
    );
    return response.data.discount;
  }

  getDiscountForEdit(discountId: string) {
    return this.http
      .get<ApiSuccessResponse<DiscountEditResponseData>>(`${environment.apiBaseUrl}/discounts/${discountId}/edit`)
      .pipe(map((response) => response.data.discount));
  }

  getDiscountForView(discountId: string) {
    return this.http
      .get<ApiSuccessResponse<DiscountViewResponseData>>(`${environment.apiBaseUrl}/discounts/${discountId}/view`)
      .pipe(map((response) => response.data.discount));
  }

  listDiscounts(query: DiscountListQuery) {
    let params = new HttpParams()
      .set('sortColumn', query.sortColumn)
      .set('sortDirection', query.sortDirection)
      .set('page', String(query.page))
      .set('pageSize', String(query.pageSize));

    const filters = query.filters;
    if (filters.search) params = params.set('search', filters.search);
    if (filters.organizationId) params = params.set('organizationId', filters.organizationId);
    if (filters.branchId) params = params.set('branchId', filters.branchId);
    if (filters.discountScope) params = params.set('discountScope', filters.discountScope);
    if (filters.customerId) params = params.set('customerId', filters.customerId);
    if (filters.itemId) params = params.set('itemId', filters.itemId);
    if (filters.discountStatus) params = params.set('discountStatus', filters.discountStatus);
    if (filters.createdAtFrom) params = params.set('createdAtFrom', filters.createdAtFrom);
    if (filters.createdAtTo) params = params.set('createdAtTo', filters.createdAtTo);

    return this.http.get<ApiSuccessResponse<DiscountListResult>>(`${environment.apiBaseUrl}/discounts`, { params }).pipe(map((response) => response.data));
  }

  getSummaryCounts() {
    return this.http
      .get<ApiSuccessResponse<DiscountSummaryResponseData>>(`${environment.apiBaseUrl}/discounts/summary`)
      .pipe(map((response) => response.data.summary));
  }
}
