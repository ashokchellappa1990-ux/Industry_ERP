import type { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { OrganizationService } from '../../../../core/services/organization.service';
import { RefNumberSettingService } from '../../../../core/services/ref-number-setting.service';
import { AlertComponent } from '../../../../shared/components/alerts/alert/alert';
import { ButtonComponent } from '../../../../shared/components/buttons/button/button';
import type { SelectOption } from '../../../../shared/components/dropdowns/select/select';
import { SelectComponent } from '../../../../shared/components/dropdowns/select/select';
import { TextInputComponent } from '../../../../shared/components/inputs/text-input/text-input';
import { AppLoaderComponent } from '../../../../shared/components/loader/app-loader';
import { ModalComponent } from '../../../../shared/components/modals/modal/modal';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header';
import type { OrganizationListItem } from '../../../../shared/models/organization.model';
import type { RefNumberSetting, ResetFrequency, YearMonthFormat } from '../../../../shared/models/ref-number-setting.model';
import { extractApiError } from '../../../../shared/utilities/api-error.util';
import { fieldError } from '../../../../shared/utilities/form-error.util';

const INTEGER_CHAR_PATTERN = /[0-9]/;

const YEAR_MONTH_FORMAT_OPTIONS: SelectOption[] = [
  { value: 'NONE', label: 'None' },
  { value: 'MONTH', label: 'Month (MM)' },
  { value: 'MONTH_YEAR', label: 'Month + Year (MMYY)' },
  { value: 'CALENDAR_YEAR', label: 'Calendar Year (YYYY)' },
  { value: 'FINANCIAL_YEAR', label: 'Financial Year (YYYY-YYYY)' },
];

const RESET_FREQUENCY_OPTIONS: SelectOption[] = [
  { value: 'NEVER', label: 'Never' },
  { value: 'MONTHLY', label: 'Monthly' },
  { value: 'CALENDAR_YEAR', label: 'Every calendar year (1 January)' },
  { value: 'FINANCIAL_YEAR', label: 'Every financial year (1 April)' },
];

// Mirrors ref-number-setting.service.ts's own yearMonthToken() on the backend, so the preview
// shown here matches what a freshly generated number would actually look like.
function yearMonthToken(format: YearMonthFormat, now: Date): string | null {
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const year = String(now.getFullYear());
  switch (format) {
    case 'NONE':
      return null;
    case 'MONTH':
      return month;
    case 'MONTH_YEAR':
      return `${month}${year.slice(-2)}`;
    case 'CALENDAR_YEAR':
      return year;
    case 'FINANCIAL_YEAR': {
      const fyYear = now.getMonth() + 1 >= 4 ? now.getFullYear() : now.getFullYear() - 1;
      return `${fyYear}-${fyYear + 1}`;
    }
  }
}

function sampleReferenceNumber(setting: RefNumberSetting): string {
  const parts = [setting.prefix || null, yearMonthToken(setting.yearMonthFormat, new Date()), String(setting.nextNumber).padStart(setting.numberWidth, '0')];
  return parts.filter((part): part is string => !!part).join(setting.separator);
}

function resetFrequencyLabel(frequency: ResetFrequency): string {
  return RESET_FREQUENCY_OPTIONS.find((option) => option.value === frequency)?.label ?? frequency;
}

function yearMonthFormatLabel(format: YearMonthFormat): string {
  return YEAR_MONTH_FORMAT_OPTIONS.find((option) => option.value === format)?.label ?? format;
}

@Component({
  selector: 'app-ref-number-setting-list-page',
  imports: [
    ReactiveFormsModule,
    FormsModule,
    AlertComponent,
    ButtonComponent,
    SelectComponent,
    TextInputComponent,
    PageHeaderComponent,
    ModalComponent,
    AppLoaderComponent,
  ],
  templateUrl: './ref-number-setting-list.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RefNumberSettingListPage {
  private readonly formBuilder = inject(FormBuilder);
  private readonly organizationService = inject(OrganizationService);
  private readonly refNumberSettingService = inject(RefNumberSettingService);

  protected readonly fieldError = fieldError;
  protected readonly integerCharPattern = INTEGER_CHAR_PATTERN;
  protected readonly sampleReferenceNumber = sampleReferenceNumber;
  protected readonly yearMonthFormatLabel = yearMonthFormatLabel;
  protected readonly resetFrequencyLabel = resetFrequencyLabel;
  protected readonly yearMonthFormatOptions = YEAR_MONTH_FORMAT_OPTIONS;
  protected readonly resetFrequencyOptions = RESET_FREQUENCY_OPTIONS;

  protected readonly organizations = signal<OrganizationListItem[]>([]);
  protected readonly organizationOptions = computed<SelectOption[]>(() =>
    this.organizations()
      .filter((organization) => organization.organizationStatus === 'active')
      .map((organization) => ({ value: organization.id, label: `${organization.organizationName} (${organization.organizationCode})` })),
  );

  protected readonly selectedOrganizationId = signal('');
  protected readonly settings = signal<RefNumberSetting[]>([]);
  protected readonly loading = signal(false);
  protected readonly loadError = signal<string | null>(null);

  protected readonly editOpen = signal(false);
  protected readonly editSetting = signal<RefNumberSetting | null>(null);
  protected readonly editSubmitting = signal(false);
  protected readonly editError = signal<string | null>(null);

  protected readonly editForm = this.formBuilder.nonNullable.group({
    prefix: ['', [Validators.maxLength(20)]],
    separator: ['/', [Validators.maxLength(5)]],
    yearMonthFormat: ['FINANCIAL_YEAR' as YearMonthFormat],
    resetFrequency: ['FINANCIAL_YEAR' as ResetFrequency],
    numberWidth: ['6', [Validators.required]],
    isActive: [true],
  });

  constructor() {
    this.organizationService
      .listOrganizations()
      .pipe(takeUntilDestroyed())
      .subscribe((organizations) => this.organizations.set(organizations));
  }

  protected onOrganizationChange(organizationId: string): void {
    this.selectedOrganizationId.set(organizationId);
    this.settings.set([]);
    this.loadError.set(null);

    if (!organizationId) return;

    this.loading.set(true);
    this.refNumberSettingService.listSettings(organizationId).subscribe({
      next: (settings) => {
        this.settings.set(settings);
        this.loading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.loadError.set(extractApiError(error).message);
        this.loading.set(false);
      },
    });
  }

  protected openEdit(setting: RefNumberSetting): void {
    this.editSetting.set(setting);
    this.editError.set(null);
    this.editForm.reset({
      prefix: setting.prefix,
      separator: setting.separator,
      yearMonthFormat: setting.yearMonthFormat,
      resetFrequency: setting.resetFrequency,
      numberWidth: String(setting.numberWidth),
      isActive: setting.isActive,
    });
    this.editOpen.set(true);
  }

  protected closeEdit(): void {
    this.editOpen.set(false);
  }

  protected async submitEdit(): Promise<void> {
    const setting = this.editSetting();
    if (!setting || this.editForm.invalid) {
      this.editForm.markAllAsTouched();
      return;
    }

    const value = this.editForm.getRawValue();
    this.editSubmitting.set(true);
    this.editError.set(null);

    try {
      const updated = await this.refNumberSettingService.updateSettings(setting.id, {
        organizationId: setting.organizationId,
        prefix: value.prefix,
        separator: value.separator,
        yearMonthFormat: value.yearMonthFormat,
        resetFrequency: value.resetFrequency,
        numberWidth: Number(value.numberWidth),
        isActive: value.isActive,
      });
      this.settings.update((current) => current.map((item) => (item.id === updated.id ? updated : item)));
      this.editOpen.set(false);
    } catch (error) {
      this.editError.set(extractApiError(error as HttpErrorResponse).message);
    } finally {
      this.editSubmitting.set(false);
    }
  }
}
