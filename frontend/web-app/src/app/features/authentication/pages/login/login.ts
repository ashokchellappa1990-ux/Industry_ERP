import type { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../../core/authentication/auth.service';
import { PlatformService } from '../../../../core/services/platform.service';
import { AlertComponent } from '../../../../shared/components/alerts/alert/alert';
import { ButtonComponent } from '../../../../shared/components/buttons/button/button';
import { PasswordInputComponent } from '../../../../shared/components/inputs/password-input/password-input';
import { TextInputComponent } from '../../../../shared/components/inputs/text-input/text-input';
import { DEFAULT_APP_CONFIG } from '../../../../shared/models/app-config.model';
import { extractApiError } from '../../../../shared/utilities/api-error.util';
import { PASSWORD_MAX_LENGTH } from '../../../../shared/utilities/password-policy.util';

// Mirrors the backend's authoritative limits (also used by the Create Account page) - no account
// could ever have been created with values longer than these, so capping the login fields here is
// only ever a UX nicety, never a correctness risk.
const EMAIL_MAX_LENGTH = 255;

@Component({
  selector: 'app-login-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    AlertComponent,
    ButtonComponent,
    PasswordInputComponent,
    TextInputComponent,
  ],
  templateUrl: './login.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LoginPage {
  private readonly formBuilder = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly platformService = inject(PlatformService);
  private readonly router = inject(Router);

  protected readonly appConfig = toSignal(this.platformService.getAppConfig(), { initialValue: DEFAULT_APP_CONFIG });
  protected readonly emailMaxLength = EMAIL_MAX_LENGTH;
  protected readonly passwordMaxLength = PASSWORD_MAX_LENGTH;

  protected readonly form = this.formBuilder.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]],
    rememberMe: [false],
  });

  protected readonly isSubmitting = signal(false);
  protected readonly serverError = signal<string | null>(null);

  protected get emailControl() {
    return this.form.controls.email;
  }

  protected get passwordControl() {
    return this.form.controls.password;
  }

  protected emailError(): string | null {
    const control = this.emailControl;
    if (!control.touched || !control.invalid) return null;
    if (control.hasError('required')) return 'Username is required';
    if (control.hasError('email')) return 'Enter a valid email address';
    if (control.hasError('server')) return control.getError('server') as string;
    return null;
  }

  protected passwordError(): string | null {
    const control = this.passwordControl;
    if (!control.touched || !control.invalid) return null;
    if (control.hasError('required')) return 'Password is required';
    if (control.hasError('server')) return control.getError('server') as string;
    return null;
  }

  protected async onSubmit(): Promise<void> {
    this.serverError.set(null);

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.isSubmitting.set(true);

    try {
      const { email, password, rememberMe } = this.form.getRawValue();
      await this.authService.login({ email, password, rememberMe });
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
