import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { ApiSuccessResponse } from '../../shared/models/api-response.model';
import type { PurchaseConfig, UpdatePurchaseConfigRequest } from '../../shared/models/purchase-config.model';

interface PurchaseConfigResponseData {
  config: PurchaseConfig;
}

@Injectable({ providedIn: 'root' })
export class PurchaseConfigService {
  private readonly http = inject(HttpClient);

  getConfig(organizationId: string) {
    return this.http
      .get<ApiSuccessResponse<PurchaseConfigResponseData>>(`${environment.apiBaseUrl}/purchase-config`, { params: { organizationId } })
      .pipe(map((response) => response.data.config));
  }

  async updateConfig(request: UpdatePurchaseConfigRequest): Promise<PurchaseConfig> {
    const response = await firstValueFrom(
      this.http.put<ApiSuccessResponse<PurchaseConfigResponseData>>(`${environment.apiBaseUrl}/purchase-config`, request),
    );
    return response.data.config;
  }
}
