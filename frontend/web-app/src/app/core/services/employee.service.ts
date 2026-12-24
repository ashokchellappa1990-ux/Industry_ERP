import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { ApiSuccessResponse } from '../../shared/models/api-response.model';
import type {
  CreateEmployeeRequest,
  EmployeeEditDetail,
  EmployeeListItem,
  EmployeeListQuery,
  EmployeeListResult,
  EmployeeOption,
  EmployeeStatus,
  EmployeeSummaryCounts,
  EmployeeViewDetail,
  UpdateEmployeeRequest,
} from '../../shared/models/employee.model';

interface EmployeeResponseData {
  employee: EmployeeListItem;
}

interface EmployeeEditResponseData {
  employee: EmployeeEditDetail | null;
}

interface EmployeeViewResponseData {
  employee: EmployeeViewDetail | null;
}

interface EmployeeSummaryResponseData {
  summary: EmployeeSummaryCounts;
}

interface EmployeeOptionsResponseData {
  employees: EmployeeOption[];
}

@Injectable({ providedIn: 'root' })
export class EmployeeService {
  private readonly http = inject(HttpClient);

  async createEmployee(request: CreateEmployeeRequest): Promise<EmployeeListItem> {
    const response = await firstValueFrom(this.http.post<ApiSuccessResponse<EmployeeResponseData>>(`${environment.apiBaseUrl}/employees`, request));
    return response.data.employee;
  }

  async updateEmployee(employeeId: string, request: UpdateEmployeeRequest): Promise<EmployeeListItem> {
    const response = await firstValueFrom(
      this.http.put<ApiSuccessResponse<EmployeeResponseData>>(`${environment.apiBaseUrl}/employees/${employeeId}`, request),
    );
    return response.data.employee;
  }

  async updateEmployeeStatus(employeeId: string, employeeStatus: EmployeeStatus): Promise<EmployeeListItem> {
    const response = await firstValueFrom(
      this.http.patch<ApiSuccessResponse<EmployeeResponseData>>(`${environment.apiBaseUrl}/employees/${employeeId}/status`, { employeeStatus }),
    );
    return response.data.employee;
  }

  getEmployeeForEdit(employeeId: string) {
    return this.http
      .get<ApiSuccessResponse<EmployeeEditResponseData>>(`${environment.apiBaseUrl}/employees/${employeeId}/edit`)
      .pipe(map((response) => response.data.employee));
  }

  getEmployeeForView(employeeId: string) {
    return this.http
      .get<ApiSuccessResponse<EmployeeViewResponseData>>(`${environment.apiBaseUrl}/employees/${employeeId}/view`)
      .pipe(map((response) => response.data.employee));
  }

  listEmployees(query: EmployeeListQuery) {
    let params = new HttpParams()
      .set('sortColumn', query.sortColumn)
      .set('sortDirection', query.sortDirection)
      .set('page', String(query.page))
      .set('pageSize', String(query.pageSize));

    const filters = query.filters;
    if (filters.search) params = params.set('search', filters.search);
    if (filters.organizationId) params = params.set('organizationId', filters.organizationId);
    if (filters.branchId) params = params.set('branchId', filters.branchId);
    if (filters.departmentId) params = params.set('departmentId', filters.departmentId);
    if (filters.employeeStatus) params = params.set('employeeStatus', filters.employeeStatus);
    if (filters.dateOfJoiningFrom) params = params.set('dateOfJoiningFrom', filters.dateOfJoiningFrom);
    if (filters.dateOfJoiningTo) params = params.set('dateOfJoiningTo', filters.dateOfJoiningTo);

    return this.http.get<ApiSuccessResponse<EmployeeListResult>>(`${environment.apiBaseUrl}/employees`, { params }).pipe(map((response) => response.data));
  }

  getSummaryCounts() {
    return this.http
      .get<ApiSuccessResponse<EmployeeSummaryResponseData>>(`${environment.apiBaseUrl}/employees/summary`)
      .pipe(map((response) => response.data.summary));
  }

  listEmployeeOptions(organizationId: string, excludeEmployeeId?: string) {
    let params = new HttpParams().set('organizationId', organizationId);
    if (excludeEmployeeId) params = params.set('excludeEmployeeId', excludeEmployeeId);

    return this.http
      .get<ApiSuccessResponse<EmployeeOptionsResponseData>>(`${environment.apiBaseUrl}/employees/options`, { params })
      .pipe(map((response) => response.data.employees));
  }
}
