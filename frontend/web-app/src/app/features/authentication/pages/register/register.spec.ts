import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../../../core/authentication/auth.service';
import { RegisterPage } from './register';

describe('RegisterPage', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const TEST_COUNTRY = {
    id: 'country-us',
    iso2: 'US',
    name: 'United States',
    dialCode: '+1',
    defaultCurrencyCode: 'USD',
    defaultTimezone: 'America/New_York',
  };

  async function setup(authServiceOverrides: Partial<AuthService> = {}) {
    await TestBed.configureTestingModule({
      imports: [RegisterPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: AuthService, useValue: { checkUsernameAvailability: () => of(true), ...authServiceOverrides } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(RegisterPage);
    // The real country list comes over HTTP (unflushed here); seed it directly so tests don't
    // depend on PlatformService's network call.
    fixture.componentInstance['countries'].set([TEST_COUNTRY]);
    fixture.detectChanges();
    return fixture;
  }

  const validValue = {
    fullName: 'Jane Doe',
    username: 'jane.doe',
    email: 'jane.doe@erp-platform.local',
    countryId: TEST_COUNTRY.id,
    mobileNumber: '4155551234',
    password: 'CorrectHorseBattery1!',
    confirmPassword: 'CorrectHorseBattery1!',
  };

  it('does not call the API and marks fields touched when the form is invalid', async () => {
    const register = vi.fn();
    const fixture = await setup({ register });

    await fixture.componentInstance['onSubmit']();

    expect(register).not.toHaveBeenCalled();
    expect(fixture.componentInstance['usernameControl'].touched).toBe(true);
  });

  it('rejects mismatched passwords without calling the API', async () => {
    const register = vi.fn();
    const fixture = await setup({ register });
    const page = fixture.componentInstance;

    page['form'].setValue({ ...validValue, confirmPassword: 'SomethingElse1!' });
    await page['onSubmit']();

    expect(register).not.toHaveBeenCalled();
    expect(page['confirmPasswordError']()).toBe('Passwords do not match');
  });

  it('registers and shows the success panel with a proceed-to-login action', async () => {
    const register = vi.fn().mockResolvedValue({
      id: '1',
      username: validValue.username,
      email: validValue.email,
      fullName: validValue.fullName,
      accountStatus: 'active' as const,
      emailVerifiedAt: null,
      lastLoginAt: null,
    });
    const fixture = await setup({ register });
    const page = fixture.componentInstance;

    page['form'].setValue(validValue);
    await page['onSubmit']();

    expect(register).toHaveBeenCalledWith({
      fullName: validValue.fullName,
      username: validValue.username,
      email: validValue.email,
      mobileNumber: '+14155551234',
      password: validValue.password,
      confirmPassword: validValue.confirmPassword,
    });
    expect(page['registrationComplete']()).toBe(true);
  });

  it('surfaces a duplicate-field API error on the relevant control', async () => {
    const register = vi.fn().mockRejectedValue(
      new HttpErrorResponse({
        status: 409,
        error: {
          success: false,
          message: 'An account with this email already exists',
          errors: [{ field: 'email', message: 'An account with this email already exists' }],
        },
      }),
    );
    const fixture = await setup({ register });
    const page = fixture.componentInstance;

    page['form'].setValue(validValue);
    await page['onSubmit']();

    expect(page['serverError']()).toBe('An account with this email already exists');
    expect(page['emailError']()).toBe('An account with this email already exists');
    expect(page['registrationComplete']()).toBe(false);
  });

  it('flags an already-taken username live and blocks submission', async () => {
    const register = vi.fn();
    const checkUsernameAvailability = vi.fn().mockReturnValue(of(false));
    const fixture = await setup({ register, checkUsernameAvailability });
    const page = fixture.componentInstance;

    page['form'].setValue(validValue);
    page['usernameControl'].markAsTouched();
    await vi.advanceTimersByTimeAsync(400);

    expect(checkUsernameAvailability).toHaveBeenCalledWith(validValue.username);
    expect(page['usernameAvailability']()).toBe('taken');
    expect(page['usernameError']()).toBe('This username is already taken');

    await page['onSubmit']();
    expect(register).not.toHaveBeenCalled();
  });

  it('requires a country to be selected for the mobile number', async () => {
    const register = vi.fn();
    const fixture = await setup({ register });
    const page = fixture.componentInstance;

    page['form'].setValue({ ...validValue, countryId: '' });
    await page['onSubmit']();

    expect(register).not.toHaveBeenCalled();
    expect(page['countryError']()).toBe('Select a country code');
  });

  it('shows the password requirements popover only while the password field has focus', async () => {
    const fixture = await setup();
    const page = fixture.componentInstance;

    expect(page['isPasswordFocused']()).toBe(false);

    page['onPasswordFocusChange'](true);
    expect(page['isPasswordFocused']()).toBe(true);

    page['onPasswordFocusChange'](false);
    expect(page['isPasswordFocused']()).toBe(false);
  });
});
