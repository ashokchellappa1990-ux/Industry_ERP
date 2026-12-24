import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { BehaviorSubject, firstValueFrom, map, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { ApiSuccessResponse } from '../../shared/models/api-response.model';
import type {
  CreateOrganizationRequest,
  OrganizationEditDetail,
  OrganizationListItem,
  OrganizationSummary,
  OrganizationViewDetail,
  UpdateOrganizationRequest,
} from '../../shared/models/organization.model';
import { extractWarnings } from '../../shared/utilities/api-warnings.util';

export interface SavedOrganizationResult {
  item: OrganizationSummary;
  warnings: string[];
}

interface OrganizationResponseData {
  organization: OrganizationSummary | null;
}

interface OrganizationEditResponseData {
  organization: OrganizationEditDetail | null;
}

interface OrganizationViewResponseData {
  organization: OrganizationViewDetail | null;
}

interface OrganizationListResponseData {
  organizations: OrganizationListItem[];
}

@Injectable({ providedIn: 'root' })
export class OrganizationService {
  private readonly http = inject(HttpClient);

  // The app shell's header is mounted once for the whole session (it isn't re-created on
  // navigation like a routed page), so it can't just fetch-once on init - it needs to react to an
  // organization being created elsewhere. This subject is the shared "latest known organization"
  // every fetch (and a successful create) feeds into, so the header stays in sync without a
  // full page reload.
  private readonly currentOrganizationSubject = new BehaviorSubject<OrganizationSummary | null>(null);
  readonly currentOrganization$ = this.currentOrganizationSubject.asObservable();

  async createOrganization(request: CreateOrganizationRequest): Promise<SavedOrganizationResult> {
    const response = await firstValueFrom(
      this.http.post<ApiSuccessResponse<OrganizationResponseData>>(`${environment.apiBaseUrl}/organizations`, request),
    );
    const organization = response.data.organization as OrganizationSummary;
    this.currentOrganizationSubject.next(organization);
    return { item: organization, warnings: extractWarnings(response.meta) };
  }

  async updateOrganization(request: UpdateOrganizationRequest): Promise<SavedOrganizationResult> {
    const response = await firstValueFrom(
      this.http.put<ApiSuccessResponse<OrganizationResponseData>>(`${environment.apiBaseUrl}/organizations/current`, request),
    );
    const organization = response.data.organization as OrganizationSummary;
    this.currentOrganizationSubject.next(organization);
    return { item: organization, warnings: extractWarnings(response.meta) };
  }

  getOrganizationForEdit() {
    return this.http
      .get<ApiSuccessResponse<OrganizationEditResponseData>>(`${environment.apiBaseUrl}/organizations/current/edit`)
      .pipe(map((response) => response.data.organization));
  }

  getOrganizationForView() {
    return this.http
      .get<ApiSuccessResponse<OrganizationViewResponseData>>(`${environment.apiBaseUrl}/organizations/current/view`)
      .pipe(map((response) => response.data.organization));
  }

  getCurrentOrganization() {
    return this.http.get<ApiSuccessResponse<OrganizationResponseData>>(`${environment.apiBaseUrl}/organizations/current`).pipe(
      map((response) => response.data.organization),
      tap((organization) => this.currentOrganizationSubject.next(organization)),
    );
  }

  listOrganizations() {
    return this.http
      .get<ApiSuccessResponse<OrganizationListResponseData>>(`${environment.apiBaseUrl}/organizations`)
      .pipe(map((response) => response.data.organizations));
  }

  async uploadLogo(file: File): Promise<void> {
    const formData = new FormData();
    formData.append('logo', file);
    await firstValueFrom(
      this.http.post<ApiSuccessResponse<null>>(`${environment.apiBaseUrl}/organizations/current/logo`, formData),
    );
  }

  getLogoBlob() {
    return this.http.get(`${environment.apiBaseUrl}/organizations/current/logo`, { responseType: 'blob' });
  }
}
