import type { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import type { ValidatorFn } from '@angular/forms';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import type { Observable } from 'rxjs';
import { catchError, debounceTime, distinctUntilChanged, map, of, switchMap } from 'rxjs';
import { AuthService } from '../../../../core/authentication/auth.service';
import { PlatformService } from '../../../../core/services/platform.service';
import { AlertComponent } from '../../../../shared/components/alerts/alert/alert';
import { BrandNameComponent } from '../../../../shared/components/brand/brand-name';
import { ButtonComponent } from '../../../../shared/components/buttons/button/button';
import type { SelectOption } from '../../../../shared/components/dropdowns/select/select';
import { SelectComponent } from '../../../../shared/components/dropdowns/select/select';
import { PasswordInputComponent } from '../../../../shared/components/inputs/password-input/password-input';
import { PasswordStrengthComponent } from '../../../../shared/components/password-strength/password-strength';
import { TextInputComponent } from '../../../../shared/components/inputs/text-input/text-input';
import type { Country } from '../../../../shared/models/country.model';
import { evaluatePasswordStrength, PASSWORD_MAX_LENGTH } from '../../../../shared/utilities/password-policy.util';
import { extractApiError } from '../../../../shared/utilities/api-error.util';

// Field length/character rules mirror the backend's authoritative `registerSchema`
// (backend/api-server/src/modules/identity/validators/auth.validators.ts). Checked here only for
// immediate UX feedback - the backend independently re-validates every one of these on submit.
const USERNAME_PATTERN = /^[a-zA-Z0-9._-]+$/;
// Single-character version of USERNAME_PATTERN, for live-filtering each keystroke via
// <app-text-input [charPattern]> so a disallowed character can never be typed in the first place.
const USERNAME_CHAR_PATTERN = /[a-zA-Z0-9._-]/;
const USERNAME_MAX_LENGTH = 50;
const EMAIL_MAX_LENGTH = 255;
// Local number only (no country code, no "+") - the country dial code is selected separately and
// the two are combined into the full number before submitting.
const MOBILE_NUMBER_LOCAL_PATTERN = /^\d{4,14}$/;
const MOBILE_NUMBER_LOCAL_MAX_LENGTH = 14;
const FULL_NAME_MAX_LENGTH = 150;

type UsernameAvailabilityStatus = 'idle' | 'checking' | 'available' | 'taken' | 'error';

const passwordsMatchValidator: ValidatorFn = (group) => {
  const password = group.get('password')?.value;
  const confirmPassword = group.get('confirmPassword')?.value;
  return password === confirmPassword ? null : { mismatch: true };
};

// UX-only mirror of the backend's authoritative password policy (see password-policy.util.ts);
// the backend independently re-validates and is the sole source of truth on submit.
const passwordPolicyValidator: ValidatorFn = (control) => {
  const value = (control.value as string) ?? '';
  if (!value) return null;
  return evaluatePasswordStrength(value).allRulesMet ? null : { policy: true };
};

@Component({
  selector: 'app-register-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    AlertComponent,
    BrandNameComponent,
    ButtonComponent,
    PasswordInputComponent,
    PasswordStrengthComponent,
    SelectComponent,
    TextInputComponent,
  ],
  templateUrl: './register.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RegisterPage {
  private readonly formBuilder = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly platformService = inject(PlatformService);
  private readonly router = inject(Router);

  protected readonly form = this.formBuilder.nonNullable.group(
    {
      fullName: ['', [Validators.required, Validators.maxLength(FULL_NAME_MAX_LENGTH)]],
      username: [
        '',
        [Validators.required, Validators.minLength(3), Validators.maxLength(USERNAME_MAX_LENGTH), Validators.pattern(USERNAME_PATTERN)],
      ],
      email: ['', [Validators.required, Validators.email, Validators.maxLength(EMAIL_MAX_LENGTH)]],
      countryId: ['', [Validators.required]],
      mobileNumber: [
        '',
        [
          Validators.required,
          Validators.pattern(MOBILE_NUMBER_LOCAL_PATTERN),
          Validators.maxLength(MOBILE_NUMBER_LOCAL_MAX_LENGTH),
        ],
      ],
      password: ['', [Validators.required, Validators.maxLength(PASSWORD_MAX_LENGTH), passwordPolicyValidator]],
      confirmPassword: ['', [Validators.required]],
    },
    { validators: passwordsMatchValidator },
  );

  protected readonly passwordValue = toSignal(this.form.controls.password.valueChanges, { initialValue: '' });
  protected readonly isPasswordFocused = signal(false);

  protected readonly countries = signal<Country[]>([]);
  protected readonly countriesLoadError = signal(false);
  protected readonly countryOptions = computed<SelectOption[]>(() =>
    this.countries().map((country) => ({ value: country.id, label: `${country.name} (${country.dialCode})` })),
  );

  private readonly countriesSubscription = this.platformService
    .getCountries()
    .pipe(takeUntilDestroyed())
    .subscribe({
      next: (countries) => this.countries.set(countries),
      error: () => this.countriesLoadError.set(true),
    });

  protected readonly usernameAvailability = signal<UsernameAvailabilityStatus>('idle');
  private readonly usernameAvailabilitySubscription = this.form.controls.username.valueChanges
    .pipe(
      debounceTime(400),
      distinctUntilChanged(),
      switchMap((value) => this.checkUsernameAvailability(value)),
      takeUntilDestroyed(),
    )
    .subscribe((status) => this.usernameAvailability.set(status));

  protected readonly isSubmitting = signal(false);
  protected readonly serverError = signal<string | null>(null);
  protected readonly registrationComplete = signal(false);

  protected readonly fullNameMaxLength = FULL_NAME_MAX_LENGTH;
  protected readonly usernameMaxLength = USERNAME_MAX_LENGTH;
  protected readonly usernameCharPattern = USERNAME_CHAR_PATTERN;
  protected readonly emailMaxLength = EMAIL_MAX_LENGTH;
  protected readonly mobileNumberMaxLength = MOBILE_NUMBER_LOCAL_MAX_LENGTH;
  protected readonly passwordMaxLength = PASSWORD_MAX_LENGTH;

  protected get fullNameControl() {
    return this.form.controls.fullName;
  }

  protected get usernameControl() {
    return this.form.controls.username;
  }

  protected get emailControl() {
    return this.form.controls.email;
  }

  protected get countryIdControl() {
    return this.form.controls.countryId;
  }

  protected get mobileNumberControl() {
    return this.form.controls.mobileNumber;
  }

  protected get passwordControl() {
    return this.form.controls.password;
  }

  protected get confirmPasswordControl() {
    return this.form.controls.confirmPassword;
  }

  protected fullNameError(): string | null {
    const control = this.fullNameControl;
    if (!control.touched || !control.invalid) return null;
    if (control.hasError('required')) return 'Full name is required';
    if (control.hasError('server')) return control.getError('server') as string;
    return null;
  }

  protected usernameError(): string | null {
    const control = this.usernameControl;
    if (!control.touched) return null;
    if (control.invalid) {
      if (control.hasError('required')) return 'Username is required';
      if (control.hasError('minlength')) return 'Username must be at least 3 characters long';
      if (control.hasError('maxlength')) return `Username must be at most ${USERNAME_MAX_LENGTH} characters long`;
      if (control.hasError('pattern')) return 'Username may only contain letters, numbers, dots, underscores and hyphens';
      if (control.hasError('server')) return control.getError('server') as string;
      return null;
    }
    if (this.usernameAvailability() === 'taken') return 'This username is already taken';
    return null;
  }

  protected usernameStatusMessage(): string | null {
    if (!this.usernameControl.touched || this.usernameControl.invalid) return null;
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

  protected emailError(): string | null {
    const control = this.emailControl;
    if (!control.touched || !control.invalid) return null;
    if (control.hasError('required')) return 'Email is required';
    if (control.hasError('email')) return 'Enter a valid email address';
    if (control.hasError('maxlength')) return `Email must be at most ${EMAIL_MAX_LENGTH} characters long`;
    if (control.hasError('server')) return control.getError('server') as string;
    return null;
  }

  protected countryError(): string | null {
    const control = this.countryIdControl;
    if (!control.touched || !control.invalid) return null;
    if (control.hasError('required')) return 'Select a country code';
    return null;
  }

  protected mobileNumberError(): string | null {
    const control = this.mobileNumberControl;
    if (!control.touched || !control.invalid) return null;
    if (control.hasError('required')) return 'Mobile number is required';
    if (control.hasError('pattern')) return 'Enter digits only, e.g. 4155551234';
    if (control.hasError('maxlength')) {
      return `Mobile number must be at most ${MOBILE_NUMBER_LOCAL_MAX_LENGTH} digits long`;
    }
    if (control.hasError('server')) return control.getError('server') as string;
    return null;
  }

  protected passwordError(): string | null {
    const control = this.passwordControl;
    if (!control.touched || !control.invalid) return null;
    if (control.hasError('required')) return 'Password is required';
    if (control.hasError('maxlength')) return `Password must be at most ${PASSWORD_MAX_LENGTH} characters long`;
    if (control.hasError('policy')) return 'Password does not meet the requirements below';
    if (control.hasError('server')) return control.getError('server') as string;
    return null;
  }

  protected confirmPasswordError(): string | null {
    const control = this.confirmPasswordControl;
    if (!control.touched) return null;
    if (control.hasError('required')) return 'Please confirm your password';
    if (control.hasError('server')) return control.getError('server') as string;
    if (control.touched && this.form.hasError('mismatch')) return 'Passwords do not match';
    return null;
  }

  protected onPasswordFocusChange(focused: boolean): void {
    this.isPasswordFocused.set(focused);
  }

  private checkUsernameAvailability(value: string): Observable<UsernameAvailabilityStatus> {
    const control = this.usernameControl;
    if (!value || control.hasError('required') || control.hasError('minlength') || control.hasError('maxlength') || control.hasError('pattern')) {
      return of<UsernameAvailabilityStatus>('idle');
    }

    this.usernameAvailability.set('checking');

    return this.authService.checkUsernameAvailability(value).pipe(
      map((available): UsernameAvailabilityStatus => (available ? 'available' : 'taken')),
      catchError(() => of<UsernameAvailabilityStatus>('error')),
    );
  }

  protected async onSubmit(): Promise<void> {
    this.serverError.set(null);

    if (this.form.invalid || this.usernameAvailability() === 'taken') {
      this.form.markAllAsTouched();
      return;
    }

    this.isSubmitting.set(true);

    try {
      const { fullName, username, email, countryId, mobileNumber, password, confirmPassword } = this.form.getRawValue();
      const dialCode = this.countries().find((country) => country.id === countryId)?.dialCode ?? '';

      await this.authService.register({
        fullName,
        username,
        email,
        mobileNumber: `${dialCode}${mobileNumber}`,
        password,
        confirmPassword,
      });
      this.registrationComplete.set(true);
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

  protected goToLogin(): void {
    void this.router.navigateByUrl('/login');
  }
}
