import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { ApiSuccessResponse } from '../../shared/models/api-response.model';
import type {
  CreateUserRequest,
  UpdateUserRequest,
  UserEditDetail,
  UserListItem,
  UserListQuery,
  UserListResult,
  UserStatus,
  UserSummaryCounts,
  UserViewDetail,
} from '../../shared/models/user-management.model';

interface UserResponseData {
  user: UserListItem;
}

interface UserEditResponseData {
  user: UserEditDetail | null;
}

interface UserViewResponseData {
  user: UserViewDetail | null;
}

interface UserSummaryResponseData {
  summary: UserSummaryCounts;
}

@Injectable({ providedIn: 'root' })
export class UserManagementService {
  private readonly http = inject(HttpClient);

  async createUser(request: CreateUserRequest): Promise<UserListItem> {
    const response = await firstValueFrom(this.http.post<ApiSuccessResponse<UserResponseData>>(`${environment.apiBaseUrl}/users`, request));
    return response.data.user;
  }

  async updateUser(userId: string, request: UpdateUserRequest): Promise<UserListItem> {
    const response = await firstValueFrom(this.http.put<ApiSuccessResponse<UserResponseData>>(`${environment.apiBaseUrl}/users/${userId}`, request));
    return response.data.user;
  }

  async updateUserStatus(userId: string, userStatus: UserStatus): Promise<UserListItem> {
    const response = await firstValueFrom(
      this.http.patch<ApiSuccessResponse<UserResponseData>>(`${environment.apiBaseUrl}/users/${userId}/status`, { userStatus }),
    );
    return response.data.user;
  }

  getUserForEdit(userId: string) {
    return this.http.get<ApiSuccessResponse<UserEditResponseData>>(`${environment.apiBaseUrl}/users/${userId}/edit`).pipe(map((response) => response.data.user));
  }

  getUserForView(userId: string) {
    return this.http.get<ApiSuccessResponse<UserViewResponseData>>(`${environment.apiBaseUrl}/users/${userId}/view`).pipe(map((response) => response.data.user));
  }

  listUsers(query: UserListQuery) {
    let params = new HttpParams()
      .set('sortColumn', query.sortColumn)
      .set('sortDirection', query.sortDirection)
      .set('page', String(query.page))
      .set('pageSize', String(query.pageSize));

    const filters = query.filters;
    if (filters.search) params = params.set('search', filters.search);
    if (filters.organizationId) params = params.set('organizationId', filters.organizationId);
    if (filters.roleId) params = params.set('roleId', filters.roleId);
    if (filters.userStatus) params = params.set('userStatus', filters.userStatus);
    if (filters.createdAtFrom) params = params.set('createdAtFrom', filters.createdAtFrom);
    if (filters.createdAtTo) params = params.set('createdAtTo', filters.createdAtTo);

    return this.http.get<ApiSuccessResponse<UserListResult>>(`${environment.apiBaseUrl}/users`, { params }).pipe(map((response) => response.data));
  }

  getSummaryCounts() {
    return this.http.get<ApiSuccessResponse<UserSummaryResponseData>>(`${environment.apiBaseUrl}/users/summary`).pipe(map((response) => response.data.summary));
  }
}
