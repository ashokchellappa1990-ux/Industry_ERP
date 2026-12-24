import type { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import type { ValidatorFn } from '@angular/forms';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { toSignal } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { AuthService } from '../../../../core/authentication/auth.service';
import { AlertComponent } from '../../../../shared/components/alerts/alert/alert';
import { BrandNameComponent } from '../../../../shared/components/brand/brand-name';
import { ButtonComponent } from '../../../../shared/components/buttons/button/button';
import { PasswordInputComponent } from '../../../../shared/components/inputs/password-input/password-input';
import { PasswordStrengthComponent } from '../../../../shared/components/password-strength/password-strength';
import { evaluatePasswordStrength, PASSWORD_MAX_LENGTH } from '../../../../shared/utilities/password-policy.util';
import { extractApiError } from '../../../../shared/utilities/api-error.util';

// UX-only mirror of the backend's authoritative password policy (see password-policy.util.ts);
// the backend independently re-validates and is the sole source of truth on submit.
const passwordPolicyValidator: ValidatorFn = (control) => {
  const value = (control.value as string) ?? '';
  if (!value) return null;
  return evaluatePasswordStrength(value).allRulesMet ? null : { policy: true };
};

const passwordsMatchValidator: ValidatorFn = (group) => {
  const newPassword = group.get('newPassword')?.value;
  const confirmNewPassword = group.get('confirmNewPassword')?.value;
  return newPassword === confirmNewPassword ? null : { mismatch: true };
};

@Component({
  selector: 'app-change-password-page',
  imports: [ReactiveFormsModule, AlertComponent, BrandNameComponent, ButtonComponent, PasswordInputComponent, PasswordStrengthComponent],
  templateUrl: './change-password.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChangePasswordPage {
  private readonly formBuilder = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly form = this.formBuilder.nonNullable.group(
    {
      currentPassword: ['', [Validators.required]],
      newPassword: ['', [Validators.required, Validators.maxLength(PASSWORD_MAX_LENGTH), passwordPolicyValidator]],
      confirmNewPassword: ['', [Validators.required]],
    },
    { validators: passwordsMatchValidator },
  );

  protected readonly newPasswordValue = toSignal(this.form.controls.newPassword.valueChanges, { initialValue: '' });
  protected readonly isNewPasswordFocused = signal(false);

  protected readonly isSubmitting = signal(false);
  protected readonly serverError = signal<string | null>(null);

  protected readonly passwordMaxLength = PASSWORD_MAX_LENGTH;

  protected get currentPasswordControl() {
    return this.form.controls.currentPassword;
  }

  protected get newPasswordControl() {
    return this.form.controls.newPassword;
  }

  protected get confirmNewPasswordControl() {
    return this.form.controls.confirmNewPassword;
  }

  protected currentPasswordError(): string | null {
    const control = this.currentPasswordControl;
    if (!control.touched || !control.invalid) return null;
    if (control.hasError('required')) return 'Current password is required';
    if (control.hasError('server')) return control.getError('server') as string;
    return null;
  }

  protected newPasswordError(): string | null {
    const control = this.newPasswordControl;
    if (!control.touched || !control.invalid) return null;
    if (control.hasError('required')) return 'New password is required';
    if (control.hasError('maxlength')) return `Password must be at most ${PASSWORD_MAX_LENGTH} characters long`;
    if (control.hasError('policy')) return 'Password does not meet the requirements below';
    if (control.hasError('server')) return control.getError('server') as string;
    return null;
  }

  protected confirmNewPasswordError(): string | null {
    const control = this.confirmNewPasswordControl;
    if (!control.touched) return null;
    if (control.hasError('required')) return 'Please confirm your new password';
    if (control.hasError('server')) return control.getError('server') as string;
    if (control.touched && this.form.hasError('mismatch')) return 'Passwords do not match';
    return null;
  }

  protected onNewPasswordFocusChange(focused: boolean): void {
    this.isNewPasswordFocused.set(focused);
  }

  protected async onSubmit(): Promise<void> {
    this.serverError.set(null);

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.isSubmitting.set(true);

    try {
      const { currentPassword, newPassword, confirmNewPassword } = this.form.getRawValue();
      await this.authService.changePassword(currentPassword, newPassword, confirmNewPassword);
      await this.router.navigateByUrl('/dashboard');
    } catch (error) {
      const details = extractApiError(error as HttpErrorResponse);
      this.serverError.set(details.message);

      for (const fieldError of details.fieldErrors) {
        const control = this.form.get(fieldError.field);
        control?.setErrors({ server: fieldError.message });
        control?.markAsTouched();
      }
    } finally {
      this.isSubmitting.set(false);
    }
  }
}
