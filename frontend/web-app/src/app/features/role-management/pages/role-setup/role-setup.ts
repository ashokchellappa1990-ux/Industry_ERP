import type { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { FormControl, FormGroup } from '@angular/forms';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { OrganizationService } from '../../../../core/services/organization.service';
import { RoleService } from '../../../../core/services/role.service';
import { AlertComponent } from '../../../../shared/components/alerts/alert/alert';
import { ButtonComponent } from '../../../../shared/components/buttons/button/button';
import type { SelectOption } from '../../../../shared/components/dropdowns/select/select';
import { SelectComponent } from '../../../../shared/components/dropdowns/select/select';
import { TextInputComponent } from '../../../../shared/components/inputs/text-input/text-input';
import { AppLoaderComponent } from '../../../../shared/components/loader/app-loader';
import { ModalComponent } from '../../../../shared/components/modals/modal/modal';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header';
import type { OrganizationListItem } from '../../../../shared/models/organization.model';
import type { PermissionActionCode, PermissionCatalogItem, PermissionModuleGroup, RoleEditDetail, UpdateRoleRequest } from '../../../../shared/models/role.model';
import { extractApiError } from '../../../../shared/utilities/api-error.util';
import { fieldError } from '../../../../shared/utilities/form-error.util';

const ROLE_CODE_PATTERN = /^[A-Z0-9_-]+$/;
const ROLE_CODE_CHAR_PATTERN = /[A-Z0-9_-]/;

export interface RoleSetupTab {
  label: string;
}

const TABS: RoleSetupTab[] = [{ label: 'Role Details' }, { label: 'Permissions' }];

// Which flattened form controls belong to each tab, so "Next" can validate just that tab. The
// Permissions tab has no required fields of its own - a role with zero permissions is valid.
const TAB_FIELD_NAMES: string[][] = [['organizationId', 'roleCode', 'roleName', 'description'], []];

// A fixed system status (a DB check constraint on roles.role_status), not a common_masters list -
// same two options every other module's status field already uses.
const STATUS_OPTIONS: SelectOption[] = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
];

// Fixed action vocabulary matching the permission registry (migration 049) - one column per
// action that actually exists in the app today.
const ACTION_COLUMNS: { code: PermissionActionCode; label: string }[] = [
  { code: 'VIEW', label: 'View' },
  { code: 'CREATE', label: 'Create' },
  { code: 'EDIT', label: 'Edit' },
  { code: 'STATUS_TOGGLE', label: 'Activate/Deactivate' },
];

@Component({
  selector: 'app-role-setup-page',
  imports: [ReactiveFormsModule, AlertComponent, ButtonComponent, SelectComponent, TextInputComponent, PageHeaderComponent, ModalComponent, AppLoaderComponent],
  templateUrl: './role-setup.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RoleSetupPage {
  private readonly formBuilder = inject(FormBuilder);
  private readonly organizationService = inject(OrganizationService);
  private readonly roleService = inject(RoleService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly fieldError = fieldError;
  protected readonly roleCodeCharPattern = ROLE_CODE_CHAR_PATTERN;
  protected readonly actionColumns = ACTION_COLUMNS;

  protected readonly form = this.formBuilder.nonNullable.group({
    organizationId: ['', [Validators.required]],
    roleCode: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(50), Validators.pattern(ROLE_CODE_PATTERN)]],
    roleName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
    description: ['', [Validators.maxLength(255)]],
    // Edit-only (hidden on create - a brand new custom role is always active).
    roleStatus: ['active' as 'active' | 'inactive'],
  });

  // A separate, dynamically-populated group (one boolean control per permission id) rather than
  // nesting into `form` - permission ids aren't known until the catalog loads, so controls are
  // added once that response arrives instead of being declared up front.
  protected readonly permissionsGroup = this.formBuilder.group({}) as FormGroup<Record<string, FormControl<boolean>>>;
  private pendingPermissionIds: string[] | null = null;

  protected readonly organizations = signal<OrganizationListItem[]>([]);
  protected readonly permissionCatalog = signal<PermissionModuleGroup[]>([]);

  protected readonly organizationOptions = computed<SelectOption[]>(() =>
    this.organizations()
      .filter((organization) => organization.organizationStatus === 'active')
      .map((organization) => ({ value: organization.id, label: `${organization.organizationName} (${organization.organizationCode})` })),
  );
  protected readonly statusOptions = STATUS_OPTIONS;

  protected selectedOrganizationCode(): string | null {
    const id = this.form.controls.organizationId.value;
    return this.organizations().find((organization) => organization.id === id)?.organizationCode ?? null;
  }

  protected readonly isSubmitting = signal(false);
  protected readonly serverError = signal<string | null>(null);
  protected readonly confirmationOpen = signal(false);
  protected readonly savedSuccessfully = signal(false);
  protected readonly savedRoleName = signal<string | null>(null);

  protected readonly isEditMode = signal(false);
  protected readonly loadingEditDetail = signal(false);
  protected readonly editRoleId = signal<string | null>(null);

  protected readonly submitButtonLabel = computed(() => (this.isEditMode() ? 'Review & Save Changes' : 'Review & Create Role'));
  protected readonly confirmModalTitle = computed(() => {
    if (this.savedSuccessfully()) return this.isEditMode() ? 'Role Updated' : 'Role Created';
    return this.isEditMode() ? 'Confirm Role Changes' : 'Confirm Role Details';
  });
  protected readonly confirmModalIntro = computed(() =>
    this.isEditMode() ? 'Please review the details below before the changes are saved.' : 'Please review the details below before the role is created.',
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

    this.roleService
      .getPermissionCatalog()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((catalog) => {
        this.permissionCatalog.set(catalog);
        this.buildPermissionControls(catalog);
      });

    const routeRoleId = this.route.snapshot.paramMap.get('roleId');
    if (routeRoleId) {
      this.isEditMode.set(true);
      this.editRoleId.set(routeRoleId);
      this.loadingEditDetail.set(true);
      this.editModeReady = this.initializeEditMode(routeRoleId);
    }
  }

  private editModeReady?: Promise<void>;

  private async initializeEditMode(roleId: string): Promise<void> {
    try {
      const detail = await firstValueFrom(this.roleService.getRoleForEdit(roleId));
      if (!detail) {
        this.serverError.set('No role was found to edit.');
        return;
      }
      this.applyEditDetail(detail);
    } catch (error) {
      this.serverError.set(extractApiError(error as HttpErrorResponse).message);
    } finally {
      this.loadingEditDetail.set(false);
    }
  }

  private applyEditDetail(detail: RoleEditDetail): void {
    this.form.patchValue(
      {
        organizationId: detail.organizationId,
        roleCode: detail.roleCode,
        roleName: detail.roleName,
        description: detail.description ?? '',
        roleStatus: detail.roleStatus,
      },
      { emitEvent: false },
    );

    if (Object.keys(this.permissionsGroup.controls).length > 0) {
      this.applyPermissionSelection(detail.permissionIds);
    } else {
      this.pendingPermissionIds = detail.permissionIds;
    }
  }

  private buildPermissionControls(catalog: PermissionModuleGroup[]): void {
    for (const group of catalog) {
      for (const action of group.actions) {
        if (!this.permissionsGroup.contains(action.id)) {
          this.permissionsGroup.addControl(action.id, this.formBuilder.nonNullable.control(false));
        }
      }
    }

    if (this.pendingPermissionIds) {
      this.applyPermissionSelection(this.pendingPermissionIds);
      this.pendingPermissionIds = null;
    }
  }

  private applyPermissionSelection(permissionIds: string[]): void {
    const selected = new Set(permissionIds);
    for (const key of Object.keys(this.permissionsGroup.controls)) {
      this.permissionsGroup.controls[key].setValue(selected.has(key), { emitEvent: false });
    }
  }

  protected findAction(group: PermissionModuleGroup, code: PermissionActionCode): PermissionCatalogItem | null {
    return group.actions.find((action) => action.actionCode === code) ?? null;
  }

  protected isModuleRowFullyChecked(group: PermissionModuleGroup): boolean {
    return group.actions.every((action) => this.permissionsGroup.controls[action.id]?.value === true);
  }

  protected toggleModuleRow(group: PermissionModuleGroup, checked: boolean): void {
    for (const action of group.actions) {
      this.permissionsGroup.controls[action.id]?.setValue(checked);
    }
  }

  protected selectedPermissionCount(): number {
    return Object.values(this.permissionsGroup.value).filter(Boolean).length;
  }

  protected totalPermissionCount(): number {
    return Object.keys(this.permissionsGroup.controls).length;
  }

  protected organizationIdError(): string | null {
    return this.fieldError(this.form.controls.organizationId, { required: 'Please select an organization' });
  }

  protected roleCodeError(): string | null {
    return this.fieldError(this.form.controls.roleCode, {
      required: 'Role Code is required',
      minlength: 'Role Code must be at least 2 characters long',
      pattern: 'Only uppercase letters, numbers, hyphens and underscores are allowed',
    });
  }

  protected roleNameError(): string | null {
    return this.fieldError(this.form.controls.roleName, {
      required: 'Role Name is required',
      minlength: 'Role Name must be at least 2 characters long',
    });
  }

  protected async goToRoleList(): Promise<void> {
    await this.router.navigate(['/dashboard/roles']);
  }

  private buildRequest(): UpdateRoleRequest {
    const value = this.form.getRawValue();
    const permissionIds = Object.entries(this.permissionsGroup.value)
      .filter(([, checked]) => checked)
      .map(([id]) => id);

    return {
      organizationId: value.organizationId,
      roleCode: value.roleCode,
      roleName: value.roleName,
      description: value.description || undefined,
      permissionIds,
      roleStatus: this.isEditMode() ? value.roleStatus : undefined,
    };
  }

  private static readonly SERVER_FIELD_MAP: Record<string, string> = {};

  private resolveControl(field: string) {
    const mapped = RoleSetupPage.SERVER_FIELD_MAP[field] ?? field;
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
    if (field === 'permissionIds') return 1;
    const mapped = RoleSetupPage.SERVER_FIELD_MAP[field] ?? field;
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
      roleCode: value.roleCode,
      roleName: value.roleName,
      description: value.description || null,
      permissionsSummary: `${this.selectedPermissionCount()} of ${this.totalPermissionCount()} permissions granted`,
      status: this.isEditMode() ? findLabel(this.statusOptions, value.roleStatus) : null,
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
      const roleId = this.editRoleId();
      const saved = this.isEditMode() && roleId ? await this.roleService.updateRole(roleId, request) : await this.roleService.createRole(request);

      this.savedRoleName.set(saved.roleName);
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
    await this.router.navigate(['/dashboard/roles']);
  }
}
