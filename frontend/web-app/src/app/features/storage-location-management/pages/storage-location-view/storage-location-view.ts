import { DatePipe } from '@angular/common';
import type { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { PermissionService } from '../../../../core/services/permission.service';
import { StorageLocationService } from '../../../../core/services/storage-location.service';
import { AlertComponent } from '../../../../shared/components/alerts/alert/alert';
import { ButtonComponent } from '../../../../shared/components/buttons/button/button';
import { AppLoaderComponent } from '../../../../shared/components/loader/app-loader';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header';
import type { StorageLocationViewDetail } from '../../../../shared/models/storage-location.model';
import { extractApiError } from '../../../../shared/utilities/api-error.util';

// A dedicated, full-page read view (breadcrumb + page header + Back button), separate from the
// storage location list page's own minimal inline expansion - mirrors warehouse-view's structure exactly.
@Component({
  selector: 'app-storage-location-view-page',
  imports: [DatePipe, AlertComponent, ButtonComponent, PageHeaderComponent, AppLoaderComponent],
  templateUrl: './storage-location-view.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StorageLocationViewPage {
  private readonly storageLocationService = inject(StorageLocationService);
  private readonly permissionService = inject(PermissionService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly detail = signal<StorageLocationViewDetail | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly canEdit = computed(() => this.permissionService.can('STORAGE_LOCATION', 'EDIT'));

  constructor() {
    const storageLocationId = this.route.snapshot.paramMap.get('storageLocationId');

    if (!storageLocationId) {
      this.loadError.set('No storage location was specified to view.');
      this.loading.set(false);
      return;
    }

    this.storageLocationService
      .getStorageLocationForView(storageLocationId)
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: (detail) => {
          if (!detail) {
            this.loadError.set('No storage location was found with the requested id.');
          } else {
            this.detail.set(detail);
          }
          this.loading.set(false);
        },
        error: (error: HttpErrorResponse) => {
          this.loadError.set(extractApiError(error).message);
          this.loading.set(false);
        },
      });
  }

  protected async goToList(): Promise<void> {
    await this.router.navigate(['/dashboard/storage-locations']);
  }

  protected async goToEdit(): Promise<void> {
    const storageLocationId = this.route.snapshot.paramMap.get('storageLocationId');
    if (storageLocationId) await this.router.navigate(['/dashboard/storage-locations', storageLocationId, 'edit']);
  }
}
