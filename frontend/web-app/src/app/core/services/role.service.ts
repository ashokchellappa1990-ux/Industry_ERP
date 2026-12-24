import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { ApiSuccessResponse } from '../../shared/models/api-response.model';
import type {
  CreateRoleRequest,
  PermissionModuleGroup,
  RoleEditDetail,
  RoleListItem,
  RoleListQuery,
  RoleListResult,
  RoleOption,
  RoleStatus,
  RoleSummaryCounts,
  RoleViewDetail,
  UpdateRoleRequest,
} from '../../shared/models/role.model';

interface RoleResponseData {
  role: RoleListItem;
}

interface RoleEditResponseData {
  role: RoleEditDetail | null;
}

interface RoleViewResponseData {
  role: RoleViewDetail | null;
}

interface RoleSummaryResponseData {
  summary: RoleSummaryCounts;
}

interface PermissionCatalogResponseData {
  catalog: PermissionModuleGroup[];
}

interface RoleOptionsResponseData {
  roles: RoleOption[];
}

@Injectable({ providedIn: 'root' })
export class RoleService {
  private readonly http = inject(HttpClient);

  async createRole(request: CreateRoleRequest): Promise<RoleListItem> {
    const response = await firstValueFrom(this.http.post<ApiSuccessResponse<RoleResponseData>>(`${environment.apiBaseUrl}/roles`, request));
    return response.data.role;
  }

  async updateRole(roleId: string, request: UpdateRoleRequest): Promise<RoleListItem> {
    const response = await firstValueFrom(this.http.put<ApiSuccessResponse<RoleResponseData>>(`${environment.apiBaseUrl}/roles/${roleId}`, request));
    return response.data.role;
  }

  async updateRoleStatus(roleId: string, roleStatus: RoleStatus): Promise<RoleListItem> {
    const response = await firstValueFrom(
      this.http.patch<ApiSuccessResponse<RoleResponseData>>(`${environment.apiBaseUrl}/roles/${roleId}/status`, { roleStatus }),
    );
    return response.data.role;
  }

  getRoleForEdit(roleId: string) {
    return this.http.get<ApiSuccessResponse<RoleEditResponseData>>(`${environment.apiBaseUrl}/roles/${roleId}/edit`).pipe(map((response) => response.data.role));
  }

  getRoleForView(roleId: string) {
    return this.http.get<ApiSuccessResponse<RoleViewResponseData>>(`${environment.apiBaseUrl}/roles/${roleId}/view`).pipe(map((response) => response.data.role));
  }

  listRoles(query: RoleListQuery) {
    let params = new HttpParams()
      .set('sortColumn', query.sortColumn)
      .set('sortDirection', query.sortDirection)
      .set('page', String(query.page))
      .set('pageSize', String(query.pageSize));

    const filters = query.filters;
    if (filters.search) params = params.set('search', filters.search);
    if (filters.organizationId) params = params.set('organizationId', filters.organizationId);
    if (filters.roleStatus) params = params.set('roleStatus', filters.roleStatus);
    if (filters.createdAtFrom) params = params.set('createdAtFrom', filters.createdAtFrom);
    if (filters.createdAtTo) params = params.set('createdAtTo', filters.createdAtTo);

    return this.http.get<ApiSuccessResponse<RoleListResult>>(`${environment.apiBaseUrl}/roles`, { params }).pipe(map((response) => response.data));
  }

  getSummaryCounts() {
    return this.http.get<ApiSuccessResponse<RoleSummaryResponseData>>(`${environment.apiBaseUrl}/roles/summary`).pipe(map((response) => response.data.summary));
  }

  getPermissionCatalog() {
    return this.http
      .get<ApiSuccessResponse<PermissionCatalogResponseData>>(`${environment.apiBaseUrl}/roles/permissions`)
      .pipe(map((response) => response.data.catalog));
  }

  getRoleOptions(organizationId: string) {
    return this.http
      .get<ApiSuccessResponse<RoleOptionsResponseData>>(`${environment.apiBaseUrl}/roles/options`, { params: { organizationId } })
      .pipe(map((response) => response.data.roles));
  }
}
