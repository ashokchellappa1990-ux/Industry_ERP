import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { ApiSuccessResponse } from '../../shared/models/api-response.model';
import type {
  CreateVehicleRequest,
  UpdateVehicleRequest,
  VehicleEditDetail,
  VehicleListItem,
  VehicleListQuery,
  VehicleListResult,
  VehicleStatus,
  VehicleSummaryCounts,
  VehicleViewDetail,
} from '../../shared/models/vehicle.model';

interface VehicleResponseData {
  vehicle: VehicleListItem;
}

interface VehicleEditResponseData {
  vehicle: VehicleEditDetail | null;
}

interface VehicleViewResponseData {
  vehicle: VehicleViewDetail | null;
}

interface VehicleSummaryResponseData {
  summary: VehicleSummaryCounts;
}

@Injectable({ providedIn: 'root' })
export class VehicleService {
  private readonly http = inject(HttpClient);

  async createVehicle(request: CreateVehicleRequest): Promise<VehicleListItem> {
    const response = await firstValueFrom(this.http.post<ApiSuccessResponse<VehicleResponseData>>(`${environment.apiBaseUrl}/vehicles`, request));
    return response.data.vehicle;
  }

  async updateVehicle(vehicleId: string, request: UpdateVehicleRequest): Promise<VehicleListItem> {
    const response = await firstValueFrom(
      this.http.put<ApiSuccessResponse<VehicleResponseData>>(`${environment.apiBaseUrl}/vehicles/${vehicleId}`, request),
    );
    return response.data.vehicle;
  }

  async updateVehicleStatus(vehicleId: string, vehicleStatus: VehicleStatus): Promise<VehicleListItem> {
    const response = await firstValueFrom(
      this.http.patch<ApiSuccessResponse<VehicleResponseData>>(`${environment.apiBaseUrl}/vehicles/${vehicleId}/status`, { vehicleStatus }),
    );
    return response.data.vehicle;
  }

  getVehicleForEdit(vehicleId: string) {
    return this.http
      .get<ApiSuccessResponse<VehicleEditResponseData>>(`${environment.apiBaseUrl}/vehicles/${vehicleId}/edit`)
      .pipe(map((response) => response.data.vehicle));
  }

  getVehicleForView(vehicleId: string) {
    return this.http
      .get<ApiSuccessResponse<VehicleViewResponseData>>(`${environment.apiBaseUrl}/vehicles/${vehicleId}/view`)
      .pipe(map((response) => response.data.vehicle));
  }

  listVehicles(query: VehicleListQuery) {
    let params = new HttpParams()
      .set('sortColumn', query.sortColumn)
      .set('sortDirection', query.sortDirection)
      .set('page', String(query.page))
      .set('pageSize', String(query.pageSize));

    const filters = query.filters;
    if (filters.search) params = params.set('search', filters.search);
    if (filters.organizationId) params = params.set('organizationId', filters.organizationId);
    if (filters.branchId) params = params.set('branchId', filters.branchId);
    if (filters.ownerType) params = params.set('ownerType', filters.ownerType);
    if (filters.transportCompanyId) params = params.set('transportCompanyId', filters.transportCompanyId);
    if (filters.vehicleStatus) params = params.set('vehicleStatus', filters.vehicleStatus);
    if (filters.createdAtFrom) params = params.set('createdAtFrom', filters.createdAtFrom);
    if (filters.createdAtTo) params = params.set('createdAtTo', filters.createdAtTo);

    return this.http.get<ApiSuccessResponse<VehicleListResult>>(`${environment.apiBaseUrl}/vehicles`, { params }).pipe(map((response) => response.data));
  }

  getSummaryCounts() {
    return this.http
      .get<ApiSuccessResponse<VehicleSummaryResponseData>>(`${environment.apiBaseUrl}/vehicles/summary`)
      .pipe(map((response) => response.data.summary));
  }
}
