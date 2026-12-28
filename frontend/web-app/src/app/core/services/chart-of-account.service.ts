import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { map } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { ApiSuccessResponse } from '../../shared/models/api-response.model';
import type { ChartOfAccountSummary } from '../../shared/models/chart-of-account.model';

interface ChartOfAccountsResponseData {
  chartOfAccounts: ChartOfAccountSummary[];
}

@Injectable({ providedIn: 'root' })
export class ChartOfAccountService {
  private readonly http = inject(HttpClient);

  listChartOfAccounts(organizationId: string) {
    const params = new HttpParams().set('organizationId', organizationId);
    return this.http
      .get<ApiSuccessResponse<ChartOfAccountsResponseData>>(`${environment.apiBaseUrl}/chart-of-accounts`, { params })
      .pipe(map((response) => response.data.chartOfAccounts));
  }
}
