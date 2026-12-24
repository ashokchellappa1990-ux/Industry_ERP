import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { ApiSuccessResponse } from '../../shared/models/api-response.model';
import type {
  BranchEditDetail,
  BranchListItem,
  BranchListQuery,
  BranchListResult,
  BranchStatus,
  BranchSummaryCounts,
  BranchViewDetail,
  CreateBranchRequest,
  ParentBranchOption,
  UpdateBranchRequest,
} from '../../shared/models/branch.model';
import { extractWarnings } from '../../shared/utilities/api-warnings.util';

export interface SavedBranchResult {
  item: BranchListItem;
  warnings: string[];
}

interface BranchResponseData {
  branch: BranchListItem;
}

interface BranchEditResponseData {
  branch: BranchEditDetail | null;
}

interface BranchViewResponseData {
  branch: BranchViewDetail | null;
}

interface BranchSummaryResponseData {
  summary: BranchSummaryCounts;
}

interface ParentBranchOptionsResponseData {
  branches: ParentBranchOption[];
}

@Injectable({ providedIn: 'root' })
export class BranchService {
  private readonly http = inject(HttpClient);

  async createBranch(request: CreateBranchRequest): Promise<SavedBranchResult> {
    const response = await firstValueFrom(this.http.post<ApiSuccessResponse<BranchResponseData>>(`${environment.apiBaseUrl}/branches`, request));
    return { item: response.data.branch, warnings: extractWarnings(response.meta) };
  }

  async updateBranch(branchId: string, request: UpdateBranchRequest): Promise<SavedBranchResult> {
    const response = await firstValueFrom(
      this.http.put<ApiSuccessResponse<BranchResponseData>>(`${environment.apiBaseUrl}/branches/${branchId}`, request),
    );
    return { item: response.data.branch, warnings: extractWarnings(response.meta) };
  }

  async updateBranchStatus(branchId: string, branchStatus: BranchStatus): Promise<BranchListItem> {
    const response = await firstValueFrom(
      this.http.patch<ApiSuccessResponse<BranchResponseData>>(`${environment.apiBaseUrl}/branches/${branchId}/status`, { branchStatus }),
    );
    return response.data.branch;
  }

  getBranchForEdit(branchId: string) {
    return this.http
      .get<ApiSuccessResponse<BranchEditResponseData>>(`${environment.apiBaseUrl}/branches/${branchId}/edit`)
      .pipe(map((response) => response.data.branch));
  }

  getBranchForView(branchId: string) {
    return this.http
      .get<ApiSuccessResponse<BranchViewResponseData>>(`${environment.apiBaseUrl}/branches/${branchId}/view`)
      .pipe(map((response) => response.data.branch));
  }

  listBranches(query: BranchListQuery) {
    let params = new HttpParams()
      .set('sortColumn', query.sortColumn)
      .set('sortDirection', query.sortDirection)
      .set('page', String(query.page))
      .set('pageSize', String(query.pageSize));

    const filters = query.filters;
    if (filters.search) params = params.set('search', filters.search);
    if (filters.organizationId) params = params.set('organizationId', filters.organizationId);
    if (filters.branchEntityTypeId) params = params.set('branchEntityTypeId', filters.branchEntityTypeId);
    if (filters.countryCode) params = params.set('countryCode', filters.countryCode);
    if (filters.stateId) params = params.set('stateId', filters.stateId);
    if (filters.district) params = params.set('district', filters.district);
    if (filters.branchStatus) params = params.set('branchStatus', filters.branchStatus);
    if (filters.isPrimaryBranch !== undefined) params = params.set('isPrimaryBranch', String(filters.isPrimaryBranch));
    if (filters.createdAtFrom) params = params.set('createdAtFrom', filters.createdAtFrom);
    if (filters.createdAtTo) params = params.set('createdAtTo', filters.createdAtTo);

    return this.http
      .get<ApiSuccessResponse<BranchListResult>>(`${environment.apiBaseUrl}/branches`, { params })
      .pipe(map((response) => response.data));
  }

  getSummaryCounts() {
    return this.http
      .get<ApiSuccessResponse<BranchSummaryResponseData>>(`${environment.apiBaseUrl}/branches/summary`)
      .pipe(map((response) => response.data.summary));
  }

  listParentBranchOptions(organizationId: string, excludeBranchId?: string) {
    let params = new HttpParams().set('organizationId', organizationId);
    if (excludeBranchId) params = params.set('excludeBranchId', excludeBranchId);

    return this.http
      .get<ApiSuccessResponse<ParentBranchOptionsResponseData>>(`${environment.apiBaseUrl}/branches/parent-options`, { params })
      .pipe(map((response) => response.data.branches));
  }
}
