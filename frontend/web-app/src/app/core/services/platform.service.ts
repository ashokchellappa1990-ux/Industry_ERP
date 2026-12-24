import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type { Observable } from 'rxjs';
import { catchError, map, of, shareReplay } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { ApiSuccessResponse } from '../../shared/models/api-response.model';
import type { AppConfiguration } from '../../shared/models/app-config.model';
import { DEFAULT_APP_CONFIG } from '../../shared/models/app-config.model';
import type { CommonMaster } from '../../shared/models/common-master.model';
import type { Country } from '../../shared/models/country.model';

interface CountriesResponseData {
  countries: Country[];
}

interface MastersResponseData {
  masters: CommonMaster[];
}

@Injectable({ providedIn: 'root' })
export class PlatformService {
  private readonly http = inject(HttpClient);

  // Cached for the lifetime of the app (cold until first subscribed, then shared): branding,
  // attribution and theme rarely change within a session, and several pages (login, register,
  // dashboard, the app shell) need the same data. Also awaited once by an APP_INITIALIZER (see
  // app.config.ts) so the theme is applied before the first paint, not after.
  private readonly appConfig$: Observable<AppConfiguration> = this.http
    .get<ApiSuccessResponse<AppConfiguration>>(`${environment.apiBaseUrl}/platform/app-config`)
    .pipe(
      map((response) => response.data),
      // Cosmetic only - if this fails, fall back rather than leaving headers/theme blank.
      catchError(() => of<AppConfiguration>(DEFAULT_APP_CONFIG)),
      shareReplay(1),
    );

  private readonly countries$: Observable<Country[]> = this.http
    .get<ApiSuccessResponse<CountriesResponseData>>(`${environment.apiBaseUrl}/platform/countries`)
    .pipe(
      map((response) => response.data.countries),
      shareReplay(1),
    );

  getAppConfig(): Observable<AppConfiguration> {
    return this.appConfig$;
  }

  getCountries(): Observable<Country[]> {
    return this.countries$;
  }

  // Not cached, unlike branding/countries above: callers pass varying (type, parentId,
  // countryCode) combinations (e.g. states per country, tax types per country) so a single
  // shared stream would not be meaningful here.
  getMasters(masterType: string, parentId?: string, countryCode?: string): Observable<CommonMaster[]> {
    const params: Record<string, string> = { type: masterType };
    if (parentId) params['parentId'] = parentId;
    if (countryCode) params['countryCode'] = countryCode;

    return this.http
      .get<ApiSuccessResponse<MastersResponseData>>(`${environment.apiBaseUrl}/platform/masters`, { params })
      .pipe(map((response) => response.data.masters));
  }
}
