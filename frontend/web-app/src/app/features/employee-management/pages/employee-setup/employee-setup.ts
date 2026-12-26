import type { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { BranchService } from '../../../../core/services/branch.service';
import { EmployeeService } from '../../../../core/services/employee.service';
import { OrganizationService } from '../../../../core/services/organization.service';
import { PlatformService } from '../../../../core/services/platform.service';
import { AlertComponent } from '../../../../shared/components/alerts/alert/alert';
import { ButtonComponent } from '../../../../shared/components/buttons/button/button';
import type { SelectOption } from '../../../../shared/components/dropdowns/select/select';
import { SelectComponent } from '../../../../shared/components/dropdowns/select/select';
import { TextInputComponent } from '../../../../shared/components/inputs/text-input/text-input';
import { AppLoaderComponent } from '../../../../shared/components/loader/app-loader';
import { ModalComponent } from '../../../../shared/components/modals/modal/modal';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header';
import type { ParentBranchOption } from '../../../../shared/models/branch.model';
import type { CommonMaster } from '../../../../shared/models/common-master.model';
import type { Country } from '../../../../shared/models/country.model';
import type { EmployeeEditDetail, EmployeeOption, UpdateEmployeeRequest } from '../../../../shared/models/employee.model';
import type { OrganizationListItem } from '../../../../shared/models/organization.model';
import { extractApiError } from '../../../../shared/utilities/api-error.util';
import { fieldError } from '../../../../shared/utilities/form-error.util';

const EMPLOYEE_CODE_PATTERN = /^[A-Z0-9_-]+$/;
const EMPLOYEE_CODE_CHAR_PATTERN = /[A-Z0-9_-]/;
const PERSON_NAME_PATTERN = /^[A-Za-z .'-]+$/;
const MOBILE_NUMBER_PATTERN = /^\+?[1-9]\d{7,14}$/;

export interface EmployeeSetupTab {
  label: string;
}

const TABS: EmployeeSetupTab[] = [{ label: 'Personal Details' }, { label: 'Employment Details' }, { label: 'Address & Emergency Contact' }];

const TAB_FIELD_NAMES: string[][] = [
  ['fullName', 'employeeCode', 'dateOfBirth', 'gender', 'mobileNumber', 'alternateMobileNumber', 'personalEmail'],
  ['organizationId', 'branchId', 'departmentId', 'designationId', 'employmentTypeId', 'dateOfJoining', 'dateOfLeaving', 'reportingManagerId', 'remarks'],
  ['address', 'emergencyContact'],
];

const GENDER_OPTIONS: SelectOption[] = [
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
  { value: 'other', label: 'Other' },
];

// A fixed system status (a DB check constraint on employees.employee_status), not a
// common_masters list - same two options every other module's status field already uses.
const STATUS_OPTIONS: SelectOption[] = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
];

@Component({
  selector: 'app-employee-setup-page',
  imports: [ReactiveFormsModule, AlertComponent, ButtonComponent, SelectComponent, TextInputComponent, PageHeaderComponent, ModalComponent, AppLoaderComponent],
  templateUrl: './employee-setup.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmployeeSetupPage {
  private readonly formBuilder = inject(FormBuilder);
  private readonly organizationService = inject(OrganizationService);
  private readonly branchService = inject(BranchService);
  private readonly platformService = inject(PlatformService);
  private readonly employeeService = inject(EmployeeService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly fieldError = fieldError;
  protected readonly employeeCodeCharPattern = EMPLOYEE_CODE_CHAR_PATTERN;
  protected readonly genderOptions = GENDER_OPTIONS;
  protected readonly statusOptions = STATUS_OPTIONS;

  protected readonly form = this.formBuilder.nonNullable.group({
    organizationId: ['', [Validators.required]],
    branchId: ['', [Validators.required]],
    employeeCode: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(30), Validators.pattern(EMPLOYEE_CODE_PATTERN)]],
    fullName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(150), Validators.pattern(PERSON_NAME_PATTERN)]],
    dateOfBirth: [''],
    gender: [''],
    mobileNumber: ['', [Validators.required, Validators.pattern(MOBILE_NUMBER_PATTERN)]],
    alternateMobileNumber: ['', [Validators.pattern(MOBILE_NUMBER_PATTERN)]],
    personalEmail: ['', [Validators.email, Validators.maxLength(254)]],
    departmentId: ['', [Validators.required]],
    designationId: ['', [Validators.required]],
    employmentTypeId: ['', [Validators.required]],
    dateOfJoining: ['', [Validators.required]],
    dateOfLeaving: [''],
    reportingManagerId: [''],
    remarks: ['', [Validators.maxLength(500)]],
    // Edit-only (hidden on create - a brand new employee is always active).
    employeeStatus: ['active' as 'active' | 'inactive'],
    address: this.formBuilder.nonNullable.group({
      addressLine1: ['', [Validators.maxLength(150)]],
      addressLine2: ['', [Validators.maxLength(150)]],
      countryCode: [''],
      stateId: [''],
      district: ['', [Validators.maxLength(100)]],
      city: ['', [Validators.maxLength(100)]],
      postalCode: ['', [Validators.maxLength(20)]],
    }),
    emergencyContact: this.formBuilder.nonNullable.group({
      contactName: ['', [Validators.maxLength(150)]],
      relationship: ['', [Validators.maxLength(100)]],
      mobileNumber: ['', [Validators.pattern(MOBILE_NUMBER_PATTERN)]],
      alternateMobileNumber: ['', [Validators.pattern(MOBILE_NUMBER_PATTERN)]],
      email: ['', [Validators.email, Validators.maxLength(254)]],
    }),
  });

  protected readonly organizations = signal<OrganizationListItem[]>([]);
  protected readonly branches = signal<ParentBranchOption[]>([]);
  protected readonly departments = signal<CommonMaster[]>([]);
  protected readonly designations = signal<CommonMaster[]>([]);
  protected readonly employmentTypes = signal<CommonMaster[]>([]);
  protected readonly reportingManagerOptions = signal<EmployeeOption[]>([]);
  protected readonly countries = signal<Country[]>([]);
  protected readonly states = signal<CommonMaster[]>([]);

  protected readonly organizationOptions = computed<SelectOption[]>(() =>
    this.organizations()
      .filter((organization) => organization.organizationStatus === 'active')
      .map((organization) => ({ value: organization.id, label: `${organization.organizationName} (${organization.organizationCode})` })),
  );
  protected readonly branchOptions = computed<SelectOption[]>(() =>
    this.branches().map((branch) => ({ value: branch.id, label: `${branch.branchName} (${branch.branchCode})` })),
  );
  protected readonly departmentOptions = computed<SelectOption[]>(() =>
    this.departments().map((department) => ({ value: department.id, label: department.masterName })),
  );
  protected readonly designationOptions = computed<SelectOption[]>(() =>
    this.designations().map((designation) => ({ value: designation.id, label: designation.masterName })),
  );
  protected readonly employmentTypeOptions = computed<SelectOption[]>(() =>
    this.employmentTypes().map((employmentType) => ({ value: employmentType.id, label: employmentType.masterName })),
  );
  protected readonly reportingManagerSelectOptions = computed<SelectOption[]>(() =>
    this.reportingManagerOptions().map((option) => ({ value: option.id, label: `${option.fullName} (${option.employeeCode})` })),
  );
  protected readonly countryOptions = computed<SelectOption[]>(() => this.countries().map((country) => ({ value: country.iso2, label: country.name })));
  protected readonly stateOptions = computed<SelectOption[]>(() => this.states().map((state) => ({ value: state.id, label: state.masterName })));

  protected selectedOrganizationCode(): string | null {
    const id = this.form.controls.organizationId.value;
    return this.organizations().find((organization) => organization.id === id)?.organizationCode ?? null;
  }

  protected readonly isSubmitting = signal(false);
  protected readonly serverError = signal<string | null>(null);
  protected readonly confirmationOpen = signal(false);
  protected readonly savedSuccessfully = signal(false);
  protected readonly savedEmployeeName = signal<string | null>(null);

  protected readonly isEditMode = signal(false);
  protected readonly loadingEditDetail = signal(false);
  protected readonly editEmployeeId = signal<string | null>(null);

  protected readonly submitButtonLabel = computed(() => (this.isEditMode() ? 'Review & Save Changes' : 'Review & Create Employee'));
  protected readonly confirmModalTitle = computed(() => {
    if (this.savedSuccessfully()) return this.isEditMode() ? 'Employee Updated' : 'Employee Created';
    return this.isEditMode() ? 'Confirm Employee Changes' : 'Confirm Employee Details';
  });
  protected readonly confirmModalIntro = computed(() =>
    this.isEditMode()
      ? 'Please review the details below before the changes are saved.'
      : 'Please review the details below before the employee is created.',
  );
  protected readonly confirmSubmitLabel = computed(() => (this.isEditMode() ? 'Confirm & Save' : 'Confirm & Create'));

  protected readonly tabs = TABS;
  protected readonly activeTabIndex = signal(0);
  protected readonly isLastTab = computed(() => this.activeTabIndex() === this.tabs.length - 1);

  constructor() {
    this.organizationService
      .listOrganizations()
      .pipe(takeUntilDestroyed())
      .subscribe((organizations) => {
        this.organizations.set(organizations);
        // A single available organization is the common case for most users - auto-select it
        // rather than forcing an extra click on a dropdown with only one option. Skipped in edit
        // mode so this never races with applyEditDetail's own patchValue for the saved record.
        if (!this.isEditMode() && organizations.length === 1 && !this.form.controls.organizationId.value) {
          this.form.controls.organizationId.setValue(organizations[0].id);
        }
      });

    this.platformService
      .getMasters('DEPARTMENT')
      .pipe(takeUntilDestroyed())
      .subscribe((departments) => this.departments.set(departments));

    this.platformService
      .getMasters('DESIGNATION')
      .pipe(takeUntilDestroyed())
      .subscribe((designations) => this.designations.set(designations));

    this.platformService
      .getMasters('EMPLOYMENT_TYPE')
      .pipe(takeUntilDestroyed())
      .subscribe((employmentTypes) => this.employmentTypes.set(employmentTypes));

    this.platformService
      .getCountries()
      .pipe(takeUntilDestroyed())
      .subscribe((countries) => this.countries.set(countries));

    this.form.controls.organizationId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((organizationId) => {
      this.onOrganizationChange(organizationId);
    });

    this.form.controls.address.controls.countryCode.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((countryCode) => {
      this.onAddressCountryChange(countryCode);
    });

    const routeEmployeeId = this.route.snapshot.paramMap.get('employeeId');
    if (routeEmployeeId) {
      this.isEditMode.set(true);
      this.editEmployeeId.set(routeEmployeeId);
      this.loadingEditDetail.set(true);
      this.initializeEditMode(routeEmployeeId);
    }
  }

  private onOrganizationChange(organizationId: string, preserveBranchId?: string): void {
    this.branches.set([]);
    this.reportingManagerOptions.set([]);
    if (!preserveBranchId) {
      this.form.controls.branchId.setValue('', { emitEvent: false });
    }
    this.form.controls.reportingManagerId.setValue('', { emitEvent: false });

    if (!organizationId) return;

    this.branchService
      .listParentBranchOptions(organizationId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((branches) => this.branches.set(branches));

    this.employeeService
      .listEmployeeOptions(organizationId, this.editEmployeeId() ?? undefined)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((options) => this.reportingManagerOptions.set(options));
  }

  private onAddressCountryChange(countryCode: string, preserveStateId?: string): void {
    this.states.set([]);
    if (!preserveStateId) {
      this.form.controls.address.controls.stateId.setValue('', { emitEvent: false });
    }

    if (!countryCode) return;

    this.platformService
      .getMasters('STATE', undefined, countryCode)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((states) => this.states.set(states));
  }

  private async initializeEditMode(employeeId: string): Promise<void> {
    try {
      const detail = await firstValueFrom(this.employeeService.getEmployeeForEdit(employeeId));
      if (!detail) {
        this.serverError.set('No employee was found to edit.');
        return;
      }
      this.applyEditDetail(detail);
    } catch (error) {
      this.serverError.set(extractApiError(error as HttpErrorResponse).message);
    } finally {
      this.loadingEditDetail.set(false);
    }
  }

  private applyEditDetail(detail: EmployeeEditDetail): void {
    this.form.patchValue(
      {
        organizationId: detail.organizationId,
        branchId: detail.branchId,
        employeeCode: detail.employeeCode,
        fullName: detail.fullName,
        dateOfBirth: detail.dateOfBirth ?? '',
        gender: detail.gender ?? '',
        mobileNumber: detail.mobileNumber,
        alternateMobileNumber: detail.alternateMobileNumber ?? '',
        personalEmail: detail.personalEmail ?? '',
        departmentId: detail.departmentId,
        designationId: detail.designationId,
        employmentTypeId: detail.employmentTypeId,
        dateOfJoining: detail.dateOfJoining,
        dateOfLeaving: detail.dateOfLeaving ?? '',
        reportingManagerId: detail.reportingManagerId ?? '',
        remarks: detail.remarks ?? '',
        employeeStatus: detail.employeeStatus,
      },
      { emitEvent: false },
    );

    this.onOrganizationChange(detail.organizationId, detail.branchId);
    this.form.controls.reportingManagerId.setValue(detail.reportingManagerId ?? '', { emitEvent: false });

    if (detail.address) {
      this.form.controls.address.patchValue(
        {
          addressLine1: detail.address.addressLine1,
          addressLine2: detail.address.addressLine2 ?? '',
          countryCode: detail.address.countryCode,
          stateId: detail.address.stateId,
          district: detail.address.district ?? '',
          city: detail.address.city,
          postalCode: detail.address.postalCode ?? '',
        },
        { emitEvent: false },
      );
      this.onAddressCountryChange(detail.address.countryCode, detail.address.stateId);
    }

    if (detail.emergencyContact) {
      this.form.controls.emergencyContact.patchValue(
        {
          contactName: detail.emergencyContact.contactName,
          relationship: detail.emergencyContact.relationship ?? '',
          mobileNumber: detail.emergencyContact.mobileNumber,
          alternateMobileNumber: detail.emergencyContact.alternateMobileNumber ?? '',
          email: detail.emergencyContact.email ?? '',
        },
        { emitEvent: false },
      );
    }
  }

  protected organizationIdError(): string | null {
    return this.fieldError(this.form.controls.organizationId, { required: 'Please select an organization' });
  }

  protected branchIdError(): string | null {
    return this.fieldError(this.form.controls.branchId, { required: 'Please select a branch' });
  }

  protected employeeCodeError(): string | null {
    return this.fieldError(this.form.controls.employeeCode, {
      required: 'Employee Code is required',
      minlength: 'Employee Code must be at least 2 characters long',
      pattern: 'Only uppercase letters, numbers, hyphens and underscores are allowed',
    });
  }

  protected fullNameError(): string | null {
    return this.fieldError(this.form.controls.fullName, {
      required: 'Full Name is required',
      minlength: 'Full Name must be at least 2 characters long',
      pattern: 'Only letters, spaces, periods, apostrophes and hyphens are allowed',
    });
  }

  protected mobileNumberError(): string | null {
    return this.fieldError(this.form.controls.mobileNumber, {
      required: 'Mobile Number is required',
      pattern: 'Enter a valid mobile number, e.g. +919876543210',
    });
  }

  protected alternateMobileNumberError(): string | null {
    return this.fieldError(this.form.controls.alternateMobileNumber, { pattern: 'Enter a valid mobile number, e.g. +919876543210' });
  }

  protected personalEmailError(): string | null {
    return this.fieldError(this.form.controls.personalEmail);
  }

  protected departmentIdError(): string | null {
    return this.fieldError(this.form.controls.departmentId, { required: 'Please select a department' });
  }

  protected designationIdError(): string | null {
    return this.fieldError(this.form.controls.designationId, { required: 'Please select a designation' });
  }

  protected employmentTypeIdError(): string | null {
    return this.fieldError(this.form.controls.employmentTypeId, { required: 'Please select an employment type' });
  }

  protected dateOfJoiningError(): string | null {
    return this.fieldError(this.form.controls.dateOfJoining, { required: 'Date of Joining is required' });
  }

  protected emergencyContactMobileNumberError(): string | null {
    return this.fieldError(this.form.controls.emergencyContact.controls.mobileNumber, { pattern: 'Enter a valid mobile number, e.g. +919876543210' });
  }

  protected emergencyContactEmailError(): string | null {
    return this.fieldError(this.form.controls.emergencyContact.controls.email);
  }

  protected async goToEmployeeList(): Promise<void> {
    await this.router.navigate(['/dashboard/employees']);
  }

  private buildRequest(): UpdateEmployeeRequest {
    const value = this.form.getRawValue();

    const address = value.address.addressLine1.trim()
      ? {
          addressLine1: value.address.addressLine1.trim(),
          addressLine2: value.address.addressLine2.trim() || undefined,
          countryCode: value.address.countryCode,
          stateId: value.address.stateId,
          district: value.address.district.trim() || undefined,
          city: value.address.city.trim(),
          postalCode: value.address.postalCode.trim() || undefined,
        }
      : undefined;

    const emergencyContact = value.emergencyContact.contactName.trim()
      ? {
          contactName: value.emergencyContact.contactName.trim(),
          relationship: value.emergencyContact.relationship.trim() || undefined,
          mobileNumber: value.emergencyContact.mobileNumber.trim(),
          alternateMobileNumber: value.emergencyContact.alternateMobileNumber.trim() || undefined,
          email: value.emergencyContact.email.trim() || undefined,
        }
      : undefined;

    return {
      organizationId: value.organizationId,
      branchId: value.branchId,
      employeeCode: value.employeeCode,
      fullName: value.fullName,
      dateOfBirth: value.dateOfBirth || undefined,
      gender: (value.gender || undefined) as UpdateEmployeeRequest['gender'],
      mobileNumber: value.mobileNumber,
      alternateMobileNumber: value.alternateMobileNumber || undefined,
      personalEmail: value.personalEmail || undefined,
      departmentId: value.departmentId,
      designationId: value.designationId,
      employmentTypeId: value.employmentTypeId,
      dateOfJoining: value.dateOfJoining,
      dateOfLeaving: value.dateOfLeaving || undefined,
      reportingManagerId: value.reportingManagerId || undefined,
      remarks: value.remarks || undefined,
      address,
      emergencyContact,
      employeeStatus: this.isEditMode() ? value.employeeStatus : undefined,
    };
  }

  private resolveControl(field: string) {
    return this.form.get(field);
  }

  protected goToTab(index: number): void {
    this.activeTabIndex.set(index);
  }

  protected goBack(): void {
    this.activeTabIndex.update((index) => Math.max(0, index - 1));
  }

  protected goNext(): void {
    const index = this.activeTabIndex();
    let valid = true;

    for (const name of TAB_FIELD_NAMES[index]) {
      const control = this.form.get(name);
      control?.markAsTouched();
      if (control?.invalid) valid = false;
    }

    if (!valid) {
      this.focusFirstInvalidField();
      return;
    }

    if (index < this.tabs.length - 1) {
      this.activeTabIndex.set(index + 1);
    }
  }

  private formIsInvalid(): boolean {
    return this.form.invalid;
  }

  private firstInvalidTabIndex(): number {
    for (let index = 0; index < TAB_FIELD_NAMES.length; index += 1) {
      if (TAB_FIELD_NAMES[index].some((name) => this.form.get(name)?.invalid)) return index;
    }
    return 0;
  }

  private tabIndexForServerField(field: string): number {
    const topLevel = field.split('.')[0];
    const index = TAB_FIELD_NAMES.findIndex((names) => names.includes(topLevel));
    return index === -1 ? 0 : index;
  }

  private focusFirstInvalidField(): void {
    setTimeout(() => {
      const firstInvalid = document.querySelector('.is-invalid') as HTMLElement | null;
      firstInvalid?.focus();
    });
  }

  private markEverythingTouched(): void {
    this.form.markAllAsTouched();
  }

  protected openConfirmation(): void {
    this.serverError.set(null);

    if (this.formIsInvalid()) {
      this.serverError.set('Please fill in all required fields before continuing.');
      this.markEverythingTouched();
      this.activeTabIndex.set(this.firstInvalidTabIndex());
      this.focusFirstInvalidField();
      return;
    }

    this.confirmationOpen.set(true);
  }

  protected closeConfirmation(): void {
    this.confirmationOpen.set(false);
  }

  protected async confirmAndSubmit(): Promise<void> {
    await this.onSubmit();
  }

  protected confirmationSummary() {
    const value = this.form.getRawValue();
    const findLabel = (options: SelectOption[], optionValue: string) => options.find((option) => option.value === optionValue)?.label ?? optionValue;

    return {
      organization: findLabel(this.organizationOptions(), value.organizationId),
      branch: findLabel(this.branchOptions(), value.branchId),
      employeeCode: value.employeeCode,
      fullName: value.fullName,
      department: findLabel(this.departmentOptions(), value.departmentId),
      designation: findLabel(this.designationOptions(), value.designationId),
      employmentType: findLabel(this.employmentTypeOptions(), value.employmentTypeId),
      dateOfJoining: value.dateOfJoining,
      reportingManager: value.reportingManagerId ? findLabel(this.reportingManagerSelectOptions(), value.reportingManagerId) : null,
      hasAddress: !!value.address.addressLine1.trim(),
      hasEmergencyContact: !!value.emergencyContact.contactName.trim(),
      status: this.isEditMode() ? findLabel(this.statusOptions, value.employeeStatus) : null,
    };
  }

  protected async onSubmit(): Promise<void> {
    this.serverError.set(null);

    if (this.formIsInvalid()) {
      this.confirmationOpen.set(false);
      this.markEverythingTouched();
      this.activeTabIndex.set(this.firstInvalidTabIndex());
      this.focusFirstInvalidField();
      return;
    }

    this.isSubmitting.set(true);

    try {
      const request = this.buildRequest();
      const employeeId = this.editEmployeeId();
      const saved =
        this.isEditMode() && employeeId
          ? await this.employeeService.updateEmployee(employeeId, request)
          : await this.employeeService.createEmployee(request);

      this.savedEmployeeName.set(saved.fullName);
      this.savedSuccessfully.set(true);
    } catch (error) {
      this.confirmationOpen.set(false);
      const details = extractApiError(error as HttpErrorResponse);
      this.serverError.set(details.message);

      let firstErrorField: string | null = null;
      for (const fieldErrorEntry of details.fieldErrors) {
        const control = this.resolveControl(fieldErrorEntry.field);
        if (control) {
          control.setErrors({ server: fieldErrorEntry.message });
          control.markAsTouched();
        }
        firstErrorField ??= fieldErrorEntry.field;
      }

      if (firstErrorField) {
        this.activeTabIndex.set(this.tabIndexForServerField(firstErrorField));
        this.focusFirstInvalidField();
      }
    } finally {
      this.isSubmitting.set(false);
    }
  }

  protected async goToDashboardAfterSave(): Promise<void> {
    await this.router.navigate(['/dashboard']);
  }

  protected async goToListAfterSave(): Promise<void> {
    await this.router.navigate(['/dashboard/employees']);
  }
}
