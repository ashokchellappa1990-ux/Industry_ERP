import { DatePipe } from '@angular/common';
import type { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { PermissionService } from '../../../../core/services/permission.service';
import { VehicleService } from '../../../../core/services/vehicle.service';
import { AlertComponent } from '../../../../shared/components/alerts/alert/alert';
import { ButtonComponent } from '../../../../shared/components/buttons/button/button';
import { AppLoaderComponent } from '../../../../shared/components/loader/app-loader';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header';
import type { VehicleViewDetail } from '../../../../shared/models/vehicle.model';
import { extractApiError } from '../../../../shared/utilities/api-error.util';

// A dedicated, full-page read view (breadcrumb + page header + Back button), mirroring
// discount-view's/transport-company-view's structure.
@Component({
  selector: 'app-vehicle-view-page',
  imports: [DatePipe, AlertComponent, ButtonComponent, PageHeaderComponent, AppLoaderComponent],
  templateUrl: './vehicle-view.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VehicleViewPage {
  private readonly vehicleService = inject(VehicleService);
  private readonly permissionService = inject(PermissionService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly detail = signal<VehicleViewDetail | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly canEdit = computed(() => this.permissionService.can('VEHICLE', 'EDIT'));

  protected readonly isOwnVehicle = signal(false);

  constructor() {
    const vehicleId = this.route.snapshot.paramMap.get('vehicleId');

    if (!vehicleId) {
      this.loadError.set('No vehicle was specified to view.');
      this.loading.set(false);
      return;
    }

    this.vehicleService
      .getVehicleForView(vehicleId)
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: (detail) => {
          if (!detail) {
            this.loadError.set('No vehicle was found with the requested id.');
          } else {
            this.detail.set(detail);
            this.isOwnVehicle.set(detail.ownerType === 'Own');
          }
          this.loading.set(false);
        },
        error: (error: HttpErrorResponse) => {
          this.loadError.set(extractApiError(error).message);
          this.loading.set(false);
        },
      });
  }

  protected capacityDisplay(detail: VehicleViewDetail): string {
    if (!detail.capacity || Number(detail.capacity) === 0) return '—';
    return `${detail.capacity} ${detail.capacityUnit ?? ''}`.trim();
  }

  protected async goToList(): Promise<void> {
    await this.router.navigate(['/dashboard/vehicles']);
  }

  protected async goToEdit(): Promise<void> {
    const vehicleId = this.route.snapshot.paramMap.get('vehicleId');
    if (vehicleId) await this.router.navigate(['/dashboard/vehicles', vehicleId, 'edit']);
  }
}
