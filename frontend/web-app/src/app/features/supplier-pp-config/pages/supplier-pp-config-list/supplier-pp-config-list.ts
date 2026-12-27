import { DatePipe, DecimalPipe } from '@angular/common';
import type { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { ItemService } from '../../../../core/services/item.service';
import { OrganizationService } from '../../../../core/services/organization.service';
import { PermissionService } from '../../../../core/services/permission.service';
import { SupplierPpConfigService } from '../../../../core/services/supplier-pp-config.service';
import { SupplierService } from '../../../../core/services/supplier.service';
import { AlertComponent } from '../../../../shared/components/alerts/alert/alert';
import { ButtonComponent } from '../../../../shared/components/buttons/button/button';
import type { SelectOption } from '../../../../shared/components/dropdowns/select/select';
import { SelectComponent } from '../../../../shared/components/dropdowns/select/select';
import { TextInputComponent } from '../../../../shared/components/inputs/text-input/text-input';
import { AppLoaderComponent } from '../../../../shared/components/loader/app-loader';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header';
import type { OrganizationListItem } from '../../../../shared/models/organization.model';
import type { SupplierPpConfigListItem } from '../../../../shared/models/supplier-pp-config.model';
import { extractApiError } from '../../../../shared/utilities/api-error.util';
import { fieldError } from '../../../../shared/utilities/form-error.util';

const DECIMAL_CHAR_PATTERN = /[0-9.]/;

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

@Component({
  selector: 'app-supplier-pp-config-list-page',
  imports: [ReactiveFormsModule, FormsModule, DecimalPipe, DatePipe, AlertComponent, ButtonComponent, SelectComponent, TextInputComponent, PageHeaderComponent, AppLoaderComponent],
  templateUrl: './supplier-pp-config-list.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SupplierPpConfigListPage {
  private readonly formBuilder = inject(FormBuilder);
  private readonly organizationService = inject(OrganizationService);
  private readonly supplierService = inject(SupplierService);
  private readonly itemService = inject(ItemService);
  private readonly supplierPpConfigService = inject(SupplierPpConfigService);
  private readonly permissionService = inject(PermissionService);

  protected readonly fieldError = fieldError;
  protected readonly decimalCharPattern = DECIMAL_CHAR_PATTERN;

  protected readonly canCreate = computed(() => this.permissionService.can('SUPPLIER_PP_CONFIG', 'CREATE'));
  protected readonly canEdit = computed(() => this.permissionService.can('SUPPLIER_PP_CONFIG', 'EDIT'));
  protected readonly canToggleStatus = computed(() => this.permissionService.can('SUPPLIER_PP_CONFIG', 'STATUS_TOGGLE'));

  protected readonly organizations = signal<OrganizationListItem[]>([]);
  protected readonly organizationOptions = computed<SelectOption[]>(() =>
    this.organizations()
      .filter((organization) => organization.organizationStatus === 'active')
      .map((organization) => ({ value: organization.id, label: `${organization.organizationName} (${organization.organizationCode})` })),
  );

  protected readonly selectedOrganizationId = signal('');

  protected readonly suppliers = signal<{ id: string; supplierName: string }[]>([]);
  protected readonly supplierOptions = computed<SelectOption[]>(() =>
    this.suppliers().map((supplier) => ({ value: supplier.id, label: supplier.supplierName })),
  );

  protected readonly items = signal<{ id: string; itemName: string }[]>([]);
  protected readonly itemOptions = computed<SelectOption[]>(() => this.items().map((item) => ({ value: item.id, label: item.itemName })));

  protected readonly configs = signal<SupplierPpConfigListItem[]>([]);
  protected readonly loading = signal(false);
  protected readonly loadError = signal<string | null>(null);

  protected readonly editingConfigId = signal<string | null>(null);
  protected readonly submitting = signal(false);
  protected readonly formError = signal<string | null>(null);

  protected readonly form = this.formBuilder.nonNullable.group({
    supplierId: ['', [Validators.required]],
    itemId: ['', [Validators.required]],
    ppRate: ['', [Validators.required]],
    effectiveFrom: [today(), [Validators.required]],
  });

  constructor() {
    this.organizationService
      .listOrganizations()
      .pipe(takeUntilDestroyed())
      .subscribe((organizations) => {
        this.organizations.set(organizations);
        // A single available organization is the common case for most users - auto-select it
        // rather than forcing an extra click on a dropdown with only one option.
        if (organizations.length === 1 && !this.selectedOrganizationId()) {
          this.onOrganizationChange(organizations[0].id);
        }
      });
  }

  protected onOrganizationChange(organizationId: string): void {
    this.selectedOrganizationId.set(organizationId);
    this.suppliers.set([]);
    this.items.set([]);
    this.configs.set([]);
    this.loadError.set(null);
    this.cancelEdit();

    if (!organizationId) return;

    this.loadDependentOptions(organizationId);
    this.loadConfigs(organizationId);
  }

  private async loadDependentOptions(organizationId: string): Promise<void> {
    const [suppliers, items] = await Promise.all([
      firstValueFrom(
        this.supplierService.listSuppliers({
          filters: { organizationId, supplierStatus: 'active' },
          sortColumn: 'supplierName',
          sortDirection: 'asc',
          page: 1,
          pageSize: 100,
        }),
      ),
      firstValueFrom(
        this.itemService.listItems({
          filters: { organizationId, itemStatus: 'active' },
          sortColumn: 'itemName',
          sortDirection: 'asc',
          page: 1,
          pageSize: 100,
        }),
      ),
    ]);

    this.suppliers.set(suppliers.items.map((supplier) => ({ id: supplier.id, supplierName: supplier.supplierName })));
    this.items.set(items.items.map((item) => ({ id: item.id, itemName: item.itemName })));
  }

  private loadConfigs(organizationId: string): void {
    this.loading.set(true);
    this.supplierPpConfigService.listConfigs(organizationId).subscribe({
      next: (result) => {
        this.configs.set(result.items);
        this.loading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.loadError.set(extractApiError(error).message);
        this.loading.set(false);
      },
    });
  }

  protected openEditRow(config: SupplierPpConfigListItem): void {
    this.editingConfigId.set(config.id);
    this.formError.set(null);
    this.form.reset({
      supplierId: config.supplierId,
      itemId: config.itemId,
      ppRate: config.ppRate,
      effectiveFrom: config.effectiveFrom,
    });
  }

  protected cancelEdit(): void {
    this.editingConfigId.set(null);
    this.formError.set(null);
    this.form.reset({ supplierId: '', itemId: '', ppRate: '', effectiveFrom: today() });
  }

  protected async submit(): Promise<void> {
    const organizationId = this.selectedOrganizationId();
    if (!organizationId || this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const value = this.form.getRawValue();
    const request = {
      organizationId,
      supplierId: value.supplierId,
      itemId: value.itemId,
      ppRate: Number(value.ppRate),
      effectiveFrom: value.effectiveFrom,
    };

    this.submitting.set(true);
    this.formError.set(null);

    try {
      const editingId = this.editingConfigId();
      const saved = editingId
        ? await this.supplierPpConfigService.updateConfig(editingId, request)
        : await this.supplierPpConfigService.createConfig(request);

      this.configs.update((current) => {
        const existingIndex = current.findIndex((config) => config.id === saved.id);
        if (existingIndex === -1) return [saved, ...current];
        return current.map((config) => (config.id === saved.id ? saved : config));
      });
      this.cancelEdit();
    } catch (error) {
      this.formError.set(extractApiError(error as HttpErrorResponse).message);
    } finally {
      this.submitting.set(false);
    }
  }

  protected async toggleStatus(config: SupplierPpConfigListItem): Promise<void> {
    const nextStatus = config.configStatus === 'active' ? 'inactive' : 'active';
    try {
      const updated = await this.supplierPpConfigService.updateConfigStatus(config.id, nextStatus);
      this.configs.update((current) => current.map((item) => (item.id === updated.id ? updated : item)));
    } catch (error) {
      this.loadError.set(extractApiError(error as HttpErrorResponse).message);
    }
  }
}
