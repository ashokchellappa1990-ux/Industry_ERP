import type { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import type { ValidatorFn } from '@angular/forms';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, firstValueFrom, map, of } from 'rxjs';
import { AuthService } from '../../../../core/authentication/auth.service';
import { EmployeeService } from '../../../../core/services/employee.service';
import { OrganizationService } from '../../../../core/services/organization.service';
import { RoleService } from '../../../../core/services/role.service';
import { UserManagementService } from '../../../../core/services/user-management.service';
import { AlertComponent } from '../../../../shared/components/alerts/alert/alert';
import { ButtonComponent } from '../../../../shared/components/buttons/button/button';
import type { SelectOption } from '../../../../shared/components/dropdowns/select/select';
import { SelectComponent } from '../../../../shared/components/dropdowns/select/select';
import { PasswordInputComponent } from '../../../../shared/components/inputs/password-input/password-input';
import { TextInputComponent } from '../../../../shared/components/inputs/text-input/text-input';
import { AppLoaderComponent } from '../../../../shared/components/loader/app-loader';
import { ModalComponent } from '../../../../shared/components/modals/modal/modal';
import { PasswordStrengthComponent } from '../../../../shared/components/password-strength/password-strength';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header';
import type { EmployeeOption } from '../../../../shared/models/employee.model';
import type { OrganizationListItem } from '../../../../shared/models/organization.model';
import type { RoleOption } from '../../../../shared/models/role.model';
import type { CreateUserRequest, UpdateUserRequest, UserEditDetail, UserStatus } from '../../../../shared/models/user-management.model';
import { evaluatePasswordStrength, PASSWORD_MAX_LENGTH } from '../../../../shared/utilities/password-policy.util';
import { extractApiError } from '../../../../shared/utilities/api-error.util';
import { fieldError } from '../../../../shared/utilities/form-error.util';

// Field length/character rules mirror the backend's authoritative validators (see
// user-management.validators.ts and identity/validators/auth.validators.ts). Checked here only
// for immediate UX feedback - the backend independently re-validates every one of these on submit.
const USERNAME_PATTERN = /^[a-zA-Z0-9._-]+$/;
const USERNAME_CHAR_PATTERN = /[a-zA-Z0-9._-]/;
const USERNAME_MAX_LENGTH = 50;
const FULL_NAME_MAX_LENGTH = 150;
const EMAIL_MAX_LENGTH = 254;
const MOBILE_NUMBER_PATTERN = /^\+?[1-9]\d{7,14}$/;

export interface UserSetupTab {
  label: string;
}

const TABS: UserSetupTab[] = [{ label: 'User Details' }, { label: 'Role & Access' }];

// Which flattened form controls belong to each tab, so "Next" can validate just that tab.
const TAB_FIELD_NAMES: string[][] = [['organizationId', 'username', 'fullName', 'email', 'mobileNumber'], ['roleId', 'employeeId', 'temporaryPassword']];

const STATUS_OPTIONS: SelectOption[] = [
  { value: 'active', label: 'Active' },
  { value: 'suspended', label: 'Suspended' },
];

// UX-only mirror of the backend's authoritative password policy (see password-policy.util.ts);
// the backend independently re-validates and is the sole source of truth on submit.
const passwordPolicyValidator: ValidatorFn = (control) => {
  const value = (control.value as string) ?? '';
  if (!value) return null;
  return evaluatePasswordStrength(value).allRulesMet ? null : { policy: true };
};

@Component({
  selector: 'app-user-setup-page',
  imports: [
    ReactiveFormsModule,
    AlertComponent,
    ButtonComponent,
    SelectComponent,
    TextInputComponent,
    PasswordInputComponent,
    PasswordStrengthComponent,
    PageHeaderComponent,
    ModalComponent,
    AppLoaderComponent,
  ],
  templateUrl: './user-setup.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UserSetupPage {
  private readonly formBuilder = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly organizationService = inject(OrganizationService);
  private readonly roleService = inject(RoleService);
  private readonly employeeService = inject(EmployeeService);
  private readonly userManagementService = inject(UserManagementService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly fieldError = fieldError;
  protected readonly usernameCharPattern = USERNAME_CHAR_PATTERN;
  protected readonly usernameMaxLength = USERNAME_MAX_LENGTH;
  protected readonly fullNameMaxLength = FULL_NAME_MAX_LENGTH;
  protected readonly emailMaxLength = EMAIL_MAX_LENGTH;
  protected readonly passwordMaxLength = PASSWORD_MAX_LENGTH;
  protected readonly statusOptions = STATUS_OPTIONS;

  protected readonly isEditMode = signal(false);

  // The temporary password is a one-time, create-only concept - not required (or even shown) when
  // editing an existing user. Declared as a closure over `isEditMode` rather than a static
  // `Validators.required` because requiredness depends on which mode the page is in.
  private readonly temporaryPasswordRequiredValidator: ValidatorFn = (control) => {
    if (this.isEditMode()) return null;
    return (control.value as string) ? null : { required: true };
  };

  protected readonly form = this.formBuilder.nonNullable.group({
    organizationId: ['', [Validators.required]],
    username: [
      '',
      [Validators.required, Validators.minLength(3), Validators.maxLength(USERNAME_MAX_LENGTH), Validators.pattern(USERNAME_PATTERN)],
    ],
    fullName: ['', [Validators.required, Validators.maxLength(FULL_NAME_MAX_LENGTH)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(EMAIL_MAX_LENGTH)]],
    mobileNumber: ['', [Validators.required, Validators.pattern(MOBILE_NUMBER_PATTERN)]],
    roleId: ['', [Validators.required]],
    // Optional link to an existing employee record - no Validators.required, as of now this link
    // is never mandatory (see user-management.validators.ts's own idField('employee').optional()).
    employeeId: [''],
    temporaryPassword: ['', [this.temporaryPasswordRequiredValidator, Validators.maxLength(PASSWORD_MAX_LENGTH), passwordPolicyValidator]],
    // Edit-only (hidden on create - a brand new user is always active).
    userStatus: ['active' as UserStatus],
  });

  protected readonly passwordValue = toSignal(this.form.controls.temporaryPassword.valueChanges, { initialValue: '' });
  protected readonly isPasswordFocused = signal(false);

  protected readonly organizations = signal<OrganizationListItem[]>([]);
  protected readonly roles = signal<RoleOption[]>([]);
  protected readonly employees = signal<EmployeeOption[]>([]);

  protected readonly organizationOptions = computed<SelectOption[]>(() =>
    this.organizations()
      .filter((organization) => organization.organizationStatus === 'active')
      .map((organization) => ({ value: organization.id, label: `${organization.organizationName} (${organization.organizationCode})` })),
  );
  protected readonly roleOptions = computed<SelectOption[]>(() =>
    this.roles().map((role) => ({ value: role.id, label: `${role.roleName} (${role.roleCode})` })),
  );
  protected readonly employeeOptions = computed<SelectOption[]>(() =>
    this.employees().map((employee) => ({ value: employee.id, label: `${employee.fullName} (${employee.employeeCode})` })),
  );

  protected selectedOrganizationCode(): string | null {
    const id = this.form.controls.organizationId.value;
    return this.organizations().find((organization) => organization.id === id)?.organizationCode ?? null;
  }

  protected readonly usernameAvailability = signal<'idle' | 'checking' | 'available' | 'taken' | 'error'>('idle');

  protected readonly isSubmitting = signal(false);
  protected readonly serverError = signal<string | null>(null);
  protected readonly confirmationOpen = signal(false);
  protected readonly savedSuccessfully = signal(false);
  protected readonly savedFullName = signal<string | null>(null);

  protected readonly loadingEditDetail = signal(false);
  protected readonly editUserId = signal<string | null>(null);

  protected readonly submitButtonLabel = computed(() => (this.isEditMode() ? 'Review & Save Changes' : 'Review & Create User'));
  protected readonly confirmModalTitle = computed(() => {
    if (this.savedSuccessfully()) return this.isEditMode() ? 'User Updated' : 'User Created';
    return this.isEditMode() ? 'Confirm User Changes' : 'Confirm User Details';
  });
  protected readonly confirmModalIntro = computed(() =>
    this.isEditMode() ? 'Please review the details below before the changes are saved.' : 'Please review the details below before the user is created.',
  );
  protected readonly confirmSubmitLabel = computed(() => (this.isEditMode() ? 'Confirm & Save' : 'Confirm & Create'));

  protected readonly tabs = TABS;
  protected readonly activeTabIndex = signal(0);
  protected readonly isLastTab = computed(() => this.activeTabIndex() === this.tabs.length - 1);
  protected readonly stepperProgressPercent = computed(() => (this.activeTabIndex() / (this.tabs.length - 1)) * 100);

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

    this.form.controls.organizationId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((organizationId) => {
      this.onOrganizationChange(organizationId);
    });

    this.form.controls.username.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((value) => this.checkUsernameAvailability(value));

    const routeUserId = this.route.snapshot.paramMap.get('userId');
    if (routeUserId) {
      this.isEditMode.set(true);
      this.editUserId.set(routeUserId);
      this.loadingEditDetail.set(true);
      void this.initializeEditMode(routeUserId);
    }
  }

  private onOrganizationChange(organizationId: string, preserveRoleId?: string, preserveEmployeeId?: string | null): void {
    this.roles.set([]);
    this.employees.set([]);
    if (!this.isEditMode()) {
      this.form.controls.roleId.setValue('');
      this.form.controls.employeeId.setValue('');
    }

    if (!organizationId) return;

    this.roleService
      .getRoleOptions(organizationId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((roles) => {
        this.roles.set(roles);
        if (preserveRoleId) this.form.controls.roleId.setValue(preserveRoleId, { emitEvent: false });
      });

    this.employeeService
      .listEmployeeOptions(organizationId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((employees) => {
        this.employees.set(employees);
        if (preserveEmployeeId) this.form.controls.employeeId.setValue(preserveEmployeeId, { emitEvent: false });
      });
  }

  private checkUsernameAvailability(value: string): void {
    if (this.isEditMode()) return;

    const control = this.form.controls.username;
    if (!value || control.hasError('required') || control.hasError('minlength') || control.hasError('maxlength') || control.hasError('pattern')) {
      this.usernameAvailability.set('idle');
      return;
    }

    this.usernameAvailability.set('checking');

    this.authService
      .checkUsernameAvailability(value)
      .pipe(
        map((available: boolean): 'available' | 'taken' => (available ? 'available' : 'taken')),
        catchError(() => of<'error'>('error')),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((status) => this.usernameAvailability.set(status));
  }

  private async initializeEditMode(userId: string): Promise<void> {
    try {
      const detail = await firstValueFrom(this.userManagementService.getUserForEdit(userId));
      if (!detail) {
        this.serverError.set('No user was found to edit.');
        return;
      }
      this.applyEditDetail(detail);
    } catch (error) {
      this.serverError.set(extractApiError(error as HttpErrorResponse).message);
    } finally {
      this.loadingEditDetail.set(false);
    }
  }

  private applyEditDetail(detail: UserEditDetail): void {
    this.form.patchValue(
      {
        organizationId: detail.organizationId,
        username: detail.username,
        fullName: detail.fullName,
        email: detail.email,
        mobileNumber: detail.mobileNumber,
        roleId: detail.roleId,
        employeeId: detail.employeeId ?? '',
        userStatus: detail.userStatus,
      },
      { emitEvent: false },
    );

    this.onOrganizationChange(detail.organizationId, detail.roleId, detail.employeeId);
  }

  protected organizationIdError(): string | null {
    return this.fieldError(this.form.controls.organizationId, { required: 'Please select an organization' });
  }

  protected usernameError(): string | null {
    const control = this.form.controls.username;
    const message = this.fieldError(control, {
      required: 'Username is required',
      minlength: 'Username must be at least 3 characters long',
      maxlength: `Username must be at most ${USERNAME_MAX_LENGTH} characters long`,
      pattern: 'Username may only contain letters, numbers, dots, underscores and hyphens',
    });
    if (message) return message;
    if (!this.isEditMode() && this.usernameAvailability() === 'taken') return 'This username is already taken';
    return null;
  }

  protected usernameStatusMessage(): string | null {
    if (this.isEditMode() || this.usernameError()) return null;
    switch (this.usernameAvailability()) {
      case 'checking':
        return 'Checking availability…';
      case 'available':
        return 'Username is available';
      case 'error':
        return 'Could not check availability right now';
      default:
        return null;
    }
  }

  protected fullNameError(): string | null {
    return this.fieldError(this.form.controls.fullName, { required: 'Full name is required' });
  }

  protected emailError(): string | null {
    return this.fieldError(this.form.controls.email, { required: 'Email is required' });
  }

  protected mobileNumberError(): string | null {
    return this.fieldError(this.form.controls.mobileNumber, {
      required: 'Mobile number is required',
      pattern: 'Enter a valid mobile number, e.g. +919876543210',
    });
  }

  protected roleIdError(): string | null {
    return this.fieldError(this.form.controls.roleId, { required: 'Please select a role' });
  }

  protected temporaryPasswordError(): string | null {
    const control = this.form.controls.temporaryPassword;
    if (!control.touched || !control.invalid) return null;
    if (control.hasError('required')) return 'A temporary password is required';
    if (control.hasError('maxlength')) return `Password must be at most ${PASSWORD_MAX_LENGTH} characters long`;
    if (control.hasError('policy')) return 'Password does not meet the requirements below';
    if (control.hasError('server')) return control.getError('server') as string;
    return null;
  }

  protected onPasswordFocusChange(focused: boolean): void {
    this.isPasswordFocused.set(focused);
  }

  protected async goToUserList(): Promise<void> {
    await this.router.navigate(['/dashboard/users']);
  }

  private buildCreateRequest(): CreateUserRequest {
    const value = this.form.getRawValue();
    return {
      organizationId: value.organizationId,
      username: value.username,
      fullName: value.fullName,
      email: value.email,
      mobileNumber: value.mobileNumber,
      temporaryPassword: value.temporaryPassword,
      roleId: value.roleId,
      employeeId: value.employeeId || undefined,
    };
  }

  private buildUpdateRequest(): UpdateUserRequest {
    const value = this.form.getRawValue();
    return {
      organizationId: value.organizationId,
      fullName: value.fullName,
      email: value.email,
      mobileNumber: value.mobileNumber,
      roleId: value.roleId,
      userStatus: value.userStatus,
      employeeId: value.employeeId || undefined,
    };
  }

  private static readonly SERVER_FIELD_MAP: Record<string, string> = {};

  private resolveControl(field: string) {
    const mapped = UserSetupPage.SERVER_FIELD_MAP[field] ?? field;
    return this.form.get(mapped);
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
    const mapped = UserSetupPage.SERVER_FIELD_MAP[field] ?? field;
    const index = TAB_FIELD_NAMES.findIndex((names) => names.includes(mapped));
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

    if (this.formIsInvalid() || (!this.isEditMode() && this.usernameAvailability() === 'taken')) {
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
      username: value.username,
      fullName: value.fullName,
      email: value.email,
      mobileNumber: value.mobileNumber,
      role: findLabel(this.roleOptions(), value.roleId),
      linkedEmployee: value.employeeId ? findLabel(this.employeeOptions(), value.employeeId) : 'None',
      status: this.isEditMode() ? findLabel(this.statusOptions, value.userStatus) : null,
      hasTemporaryPassword: !this.isEditMode(),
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
      const userId = this.editUserId();
      const saved =
        this.isEditMode() && userId
          ? await this.userManagementService.updateUser(userId, this.buildUpdateRequest())
          : await this.userManagementService.createUser(this.buildCreateRequest());

      this.savedFullName.set(saved.fullName);
      this.savedSuccessfully.set(true);
    } catch (error) {
      this.confirmationOpen.set(false);
      const details = extractApiError(error as HttpErrorResponse);
      this.serverError.set(details.message);

      let firstErrorField: string | null = null;
      for (const fieldError of details.fieldErrors) {
        const control = this.resolveControl(fieldError.field);
        if (control) {
          control.setErrors({ server: fieldError.message });
          control.markAsTouched();
        }
        firstErrorField ??= fieldError.field;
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
    await this.router.navigate(['/dashboard/users']);
  }
}
