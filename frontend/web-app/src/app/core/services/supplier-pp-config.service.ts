import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { ApiSuccessResponse } from '../../shared/models/api-response.model';
import type {
  ApplicablePpRate,
  CreateSupplierPpConfigRequest,
  SupplierPpConfigListItem,
  SupplierPpConfigListResult,
  SupplierPpConfigStatus,
  UpdateSupplierPpConfigRequest,
} from '../../shared/models/supplier-pp-config.model';

interface SupplierPpConfigResponseData {
  config: SupplierPpConfigListItem;
}

interface ApplicableRateResponseData {
  rate: ApplicablePpRate | null;
}

@Injectable({ providedIn: 'root' })
export class SupplierPpConfigService {
  private readonly http = inject(HttpClient);

  listConfigs(organizationId: string) {
    const params = new HttpParams().set('organizationId', organizationId).set('pageSize', '100');
    return this.http
      .get<ApiSuccessResponse<SupplierPpConfigListResult>>(`${environment.apiBaseUrl}/supplier-pp-configs`, { params })
      .pipe(map((response) => response.data));
  }

  async createConfig(request: CreateSupplierPpConfigRequest): Promise<SupplierPpConfigListItem> {
    const response = await firstValueFrom(
      this.http.post<ApiSuccessResponse<SupplierPpConfigResponseData>>(`${environment.apiBaseUrl}/supplier-pp-configs`, request),
    );
    return response.data.config;
  }

  async updateConfig(configId: string, request: UpdateSupplierPpConfigRequest): Promise<SupplierPpConfigListItem> {
    const response = await firstValueFrom(
      this.http.put<ApiSuccessResponse<SupplierPpConfigResponseData>>(`${environment.apiBaseUrl}/supplier-pp-configs/${configId}`, request),
    );
    return response.data.config;
  }

  async updateConfigStatus(configId: string, configStatus: SupplierPpConfigStatus): Promise<SupplierPpConfigListItem> {
    const response = await firstValueFrom(
      this.http.patch<ApiSuccessResponse<SupplierPpConfigResponseData>>(`${environment.apiBaseUrl}/supplier-pp-configs/${configId}/status`, { configStatus }),
    );
    return response.data.config;
  }

  getApplicableRate(organizationId: string, supplierId: string, itemId: string, asOfDate: string) {
    const params = new HttpParams().set('organizationId', organizationId).set('supplierId', supplierId).set('itemId', itemId).set('asOfDate', asOfDate);
    return this.http
      .get<ApiSuccessResponse<ApplicableRateResponseData>>(`${environment.apiBaseUrl}/supplier-pp-configs/applicable-rate`, { params })
      .pipe(map((response) => response.data.rate));
  }
}
