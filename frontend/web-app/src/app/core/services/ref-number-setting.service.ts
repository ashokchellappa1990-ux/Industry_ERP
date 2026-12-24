import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { ApiSuccessResponse } from '../../shared/models/api-response.model';
import type { RefNumberSetting, UpdateRefNumberSettingRequest } from '../../shared/models/ref-number-setting.model';

interface RefNumberSettingListResponseData {
  settings: RefNumberSetting[];
}

interface RefNumberSettingResponseData {
  setting: RefNumberSetting;
}

@Injectable({ providedIn: 'root' })
export class RefNumberSettingService {
  private readonly http = inject(HttpClient);

  listSettings(organizationId: string) {
    return this.http
      .get<ApiSuccessResponse<RefNumberSettingListResponseData>>(`${environment.apiBaseUrl}/ref-number-settings`, { params: { organizationId } })
      .pipe(map((response) => response.data.settings));
  }

  async updateSettings(id: string, request: UpdateRefNumberSettingRequest): Promise<RefNumberSetting> {
    const response = await firstValueFrom(
      this.http.put<ApiSuccessResponse<RefNumberSettingResponseData>>(`${environment.apiBaseUrl}/ref-number-settings/${id}`, request),
    );
    return response.data.setting;
  }
}
