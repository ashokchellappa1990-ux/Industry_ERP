import type { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { GeneralSettingsService } from '../../../../core/services/general-settings.service';
import { OrganizationService } from '../../../../core/services/organization.service';
import { PlatformService } from '../../../../core/services/platform.service';
import { AlertComponent } from '../../../../shared/components/alerts/alert/alert';
import { ButtonComponent } from '../../../../shared/components/buttons/button/button';
import type { SelectOption } from '../../../../shared/components/dropdowns/select/select';
import { SelectComponent } from '../../../../shared/components/dropdowns/select/select';
import { TextInputComponent } from '../../../../shared/components/inputs/text-input/text-input';
import { AppLoaderComponent } from '../../../../shared/components/loader/app-loader';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header';
import type { CommonMaster } from '../../../../shared/models/common-master.model';
import type { GeneralSettings } from '../../../../shared/models/general-settings.model';
import type { OrganizationListItem } from '../../../../shared/models/organization.model';
import { extractApiError } from '../../../../shared/utilities/api-error.util';
import { fieldError } from '../../../../shared/utilities/form-error.util';

const INTEGER_CHAR_PATTERN = /[0-9]/;

function toCodeSelectOptions(masters: CommonMaster[]): SelectOption[] {
  return masters.map((master) => ({ value: master.id, label: master.masterName }));
}

@Component({
  selector: 'app-general-settings-page',
  imports: [ReactiveFormsModule, AlertComponent, ButtonComponent, SelectComponent, TextInputComponent, PageHeaderComponent, AppLoaderComponent],
  templateUrl: './general-settings.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GeneralSettingsPage {
  private readonly formBuilder = inject(FormBuilder);
  private readonly organizationService = inject(OrganizationService);
  private readonly platformService = inject(PlatformService);
  private readonly generalSettingsService = inject(GeneralSettingsService);

  protected readonly fieldError = fieldError;
  protected readonly integerCharPattern = INTEGER_CHAR_PATTERN;

  protected readonly form = this.formBuilder.nonNullable.group({
    organizationId: ['', [Validators.required]],
    defaultCurrencyMasterId: ['', [Validators.required]],
    numberFormatId: ['', [Validators.required]],
    qtyDecimalPlaces: ['2', [Validators.required]],
    valueDecimalPlaces: ['2', [Validators.required]],
  });

  protected readonly organizations = signal<OrganizationListItem[]>([]);
  protected readonly currencies = signal<CommonMaster[]>([]);
  protected readonly numberFormats = signal<CommonMaster[]>([]);

  protected readonly organizationOptions = computed<SelectOption[]>(() =>
    this.organizations()
      .filter((organization) => organization.organizationStatus === 'active')
      .map((organization) => ({ value: organization.id, label: `${organization.organizationName} (${organization.organizationCode})` })),
  );
  protected readonly currencyOptions = computed<SelectOption[]>(() => toCodeSelectOptions(this.currencies()));
  protected readonly numberFormatOptions = computed<SelectOption[]>(() => toCodeSelectOptions(this.numberFormats()));

  protected readonly loadingSettings = signal(false);
  protected readonly isSubmitting = signal(false);
  protected readonly serverError = signal<string | null>(null);
  protected readonly successMessage = signal<string | null>(null);
  protected readonly currentSettings = signal<GeneralSettings | null>(null);

  constructor() {
    this.organizationService
      .listOrganizations()
      .pipe(takeUntilDestroyed())
      .subscribe((organizations) => this.organizations.set(organizations));

    this.loadStaticMaster('CURRENCY', this.currencies);
    this.loadStaticMaster('NUMBER_FORMAT', this.numberFormats);

    this.form.controls.organizationId.valueChanges.pipe(takeUntilDestroyed()).subscribe((organizationId) => this.onOrganizationChange(organizationId));
  }

  private loadStaticMaster(masterType: string, target: ReturnType<typeof signal<CommonMaster[]>>): void {
    this.platformService
      .getMasters(masterType)
      .pipe(takeUntilDestroyed())
      .subscribe((masters) => target.set(masters));
  }

  private onOrganizationChange(organizationId: string): void {
    this.serverError.set(null);
    this.successMessage.set(null);
    this.currentSettings.set(null);

    if (!organizationId) {
      this.form.patchValue({ defaultCurrencyMasterId: '', numberFormatId: '', qtyDecimalPlaces: '2', valueDecimalPlaces: '2' }, { emitEvent: false });
      return;
    }

    this.loadingSettings.set(true);
    this.generalSettingsService.getSettings(organizationId).subscribe({
      next: (settings) => {
        this.currentSettings.set(settings);
        this.form.patchValue(
          {
            defaultCurrencyMasterId: settings.defaultCurrencyMasterId,
            numberFormatId: settings.numberFormatId,
            qtyDecimalPlaces: String(settings.qtyDecimalPlaces),
            valueDecimalPlaces: String(settings.valueDecimalPlaces),
          },
          { emitEvent: false },
        );
        this.loadingSettings.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.serverError.set(extractApiError(error).message);
        this.loadingSettings.set(false);
      },
    });
  }

  protected organizationIdError(): string | null {
    return this.fieldError(this.form.controls.organizationId, { required: 'Please select an organization' });
  }

  protected defaultCurrencyMasterIdError(): string | null {
    return this.fieldError(this.form.controls.defaultCurrencyMasterId, { required: 'Please select a default currency' });
  }

  protected numberFormatIdError(): string | null {
    return this.fieldError(this.form.controls.numberFormatId, { required: 'Please select a number format' });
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
      const saved = await this.generalSettingsService.updateSettings({
        organizationId: value.organizationId,
        defaultCurrencyMasterId: value.defaultCurrencyMasterId,
        numberFormatId: value.numberFormatId,
        qtyDecimalPlaces: Number(value.qtyDecimalPlaces),
        valueDecimalPlaces: Number(value.valueDecimalPlaces),
      });
      this.currentSettings.set(saved);
      this.successMessage.set('General Settings were saved successfully.');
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
