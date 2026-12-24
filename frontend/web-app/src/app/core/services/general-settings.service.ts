import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { ApiSuccessResponse } from '../../shared/models/api-response.model';
import type { GeneralSettings, UpdateGeneralSettingsRequest } from '../../shared/models/general-settings.model';

interface GeneralSettingsResponseData {
  settings: GeneralSettings;
}

@Injectable({ providedIn: 'root' })
export class GeneralSettingsService {
  private readonly http = inject(HttpClient);

  getSettings(organizationId: string) {
    return this.http
      .get<ApiSuccessResponse<GeneralSettingsResponseData>>(`${environment.apiBaseUrl}/general-settings`, { params: { organizationId } })
      .pipe(map((response) => response.data.settings));
  }

  async updateSettings(request: UpdateGeneralSettingsRequest): Promise<GeneralSettings> {
    const response = await firstValueFrom(
      this.http.put<ApiSuccessResponse<GeneralSettingsResponseData>>(`${environment.apiBaseUrl}/general-settings`, request),
    );
    return response.data.settings;
  }
}
