import type { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { OrganizationService } from '../../../../core/services/organization.service';
import { PurchaseConfigService } from '../../../../core/services/purchase-config.service';
import { AlertComponent } from '../../../../shared/components/alerts/alert/alert';
import { ButtonComponent } from '../../../../shared/components/buttons/button/button';
import type { SelectOption } from '../../../../shared/components/dropdowns/select/select';
import { SelectComponent } from '../../../../shared/components/dropdowns/select/select';
import { TextInputComponent } from '../../../../shared/components/inputs/text-input/text-input';
import { AppLoaderComponent } from '../../../../shared/components/loader/app-loader';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header';
import type { OrganizationListItem } from '../../../../shared/models/organization.model';
import type { PurchaseConfig } from '../../../../shared/models/purchase-config.model';
import { extractApiError } from '../../../../shared/utilities/api-error.util';
import { fieldError } from '../../../../shared/utilities/form-error.util';

const DECIMAL_CHAR_PATTERN = /[0-9.]/;

@Component({
  selector: 'app-purchase-config-page',
  imports: [ReactiveFormsModule, AlertComponent, ButtonComponent, SelectComponent, TextInputComponent, PageHeaderComponent, AppLoaderComponent],
  templateUrl: './purchase-config.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PurchaseConfigPage {
  private readonly formBuilder = inject(FormBuilder);
  private readonly organizationService = inject(OrganizationService);
  private readonly purchaseConfigService = inject(PurchaseConfigService);

  protected readonly fieldError = fieldError;
  protected readonly decimalCharPattern = DECIMAL_CHAR_PATTERN;

  protected readonly form = this.formBuilder.nonNullable.group({
    organizationId: ['', [Validators.required]],
    enableTransitPass: [true],
    transitPassRatePerKg: ['0', [Validators.required]],
  });

  protected readonly organizations = signal<OrganizationListItem[]>([]);
  protected readonly organizationOptions = computed<SelectOption[]>(() =>
    this.organizations()
      .filter((organization) => organization.organizationStatus === 'active')
      .map((organization) => ({ value: organization.id, label: `${organization.organizationName} (${organization.organizationCode})` })),
  );

  protected readonly loadingConfig = signal(false);
  protected readonly isSubmitting = signal(false);
  protected readonly serverError = signal<string | null>(null);
  protected readonly successMessage = signal<string | null>(null);
  protected readonly currentConfig = signal<PurchaseConfig | null>(null);

  constructor() {
    this.organizationService
      .listOrganizations()
      .pipe(takeUntilDestroyed())
      .subscribe((organizations) => {
        this.organizations.set(organizations);
        if (organizations.length === 1 && !this.form.controls.organizationId.value) {
          this.form.controls.organizationId.setValue(organizations[0].id);
        }
      });

    this.form.controls.organizationId.valueChanges.pipe(takeUntilDestroyed()).subscribe((organizationId) => this.onOrganizationChange(organizationId));
  }

  private onOrganizationChange(organizationId: string): void {
    this.serverError.set(null);
    this.successMessage.set(null);
    this.currentConfig.set(null);

    if (!organizationId) {
      this.form.patchValue({ enableTransitPass: true, transitPassRatePerKg: '0' }, { emitEvent: false });
      return;
    }

    this.loadingConfig.set(true);
    this.purchaseConfigService.getConfig(organizationId).subscribe({
      next: (config) => {
        this.currentConfig.set(config);
        this.form.patchValue(
          { enableTransitPass: config.enableTransitPass, transitPassRatePerKg: config.transitPassRatePerKg },
          { emitEvent: false },
        );
        this.loadingConfig.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.serverError.set(extractApiError(error).message);
        this.loadingConfig.set(false);
      },
    });
  }

  protected organizationIdError(): string | null {
    return this.fieldError(this.form.controls.organizationId, { required: 'Please select an organization' });
  }

  protected transitPassRatePerKgError(): string | null {
    return this.fieldError(this.form.controls.transitPassRatePerKg, { required: 'Transit Pass rate per kg is required' });
  }

  protected async onSubmit(): Promise<void> {
    this.serverError.set(null);
    this.successMessage.set(null);

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const value = this.form.getRawValue();
    this.isSubmitting.set(true);

    try {
      const saved = await this.purchaseConfigService.updateConfig({
        organizationId: value.organizationId,
        enableTransitPass: value.enableTransitPass,
        transitPassRatePerKg: Number(value.transitPassRatePerKg),
      });
      this.currentConfig.set(saved);
      this.successMessage.set('Purchase Config was saved successfully.');
    } catch (error) {
      const details = extractApiError(error as HttpErrorResponse);
      this.serverError.set(details.message);
      for (const fieldErr of details.fieldErrors) {
        const control = this.form.get(fieldErr.field);
        if (control) {
          control.setErrors({ server: fieldErr.message });
          control.markAsTouched();
        }
      }
    } finally {
      this.isSubmitting.set(false);
    }
  }
}
