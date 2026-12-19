import type { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../../core/authentication/auth.service';
import { AlertComponent } from '../../../../shared/components/alerts/alert/alert';
import { ButtonComponent } from '../../../../shared/components/buttons/button/button';
import { PasswordInputComponent } from '../../../../shared/components/inputs/password-input/password-input';
import { TextInputComponent } from '../../../../shared/components/inputs/text-input/text-input';
import type { PublicUser } from '../../../../shared/models/user.model';
import { extractApiError } from '../../../../shared/utilities/api-error.util';

@Component({
  selector: 'app-login-page',
  imports: [ReactiveFormsModule, RouterLink, AlertComponent, ButtonComponent, PasswordInputComponent, TextInputComponent],
  templateUrl: './login.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LoginPage {
  private readonly formBuilder = inject(FormBuilder);
  private readonly authService = inject(AuthService);

  protected readonly form = this.formBuilder.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]],
    rememberMe: [false],
  });

  protected readonly isSubmitting = signal(false);
  protected readonly serverError = signal<string | null>(null);
  protected readonly authenticatedUser = signal<PublicUser | null>(null);

  protected get emailControl() {
    return this.form.controls.email;
  }

  protected get passwordControl() {
    return this.form.controls.password;
  }

  protected emailError(): string | null {
    const control = this.emailControl;
    if (!control.touched || !control.invalid) return null;
    if (control.hasError('required')) return 'Email is required';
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
      const user = await this.authService.login({ email, password, rememberMe });
      this.authenticatedUser.set(user);
      this.form.reset({ email: '', password: '', rememberMe: false });
    } catch (error) {
      const details = extractApiError(error as HttpErrorResponse);
      this.serverError.set(details.message);

      for (const fieldError of details.fieldErrors) {
        this.form.get(fieldError.field)?.setErrors({ server: fieldError.message });
      }
    } finally {
      this.isSubmitting.set(false);
    }
  }
}
