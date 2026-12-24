import { provideHttpClient } from '@angular/common/http';
import { HttpErrorResponse } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../../../core/authentication/auth.service';
import { LoginPage } from './login';

describe('LoginPage', () => {
  async function setup(authServiceOverrides: Partial<AuthService> = {}) {
    await TestBed.configureTestingModule({
      imports: [LoginPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: AuthService, useValue: authServiceOverrides },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(LoginPage);
    fixture.detectChanges();
    return fixture;
  }

  it('does not call the API and marks fields touched when the form is invalid', async () => {
    const login = vi.fn();
    const fixture = await setup({ login });

    await fixture.componentInstance['onSubmit']();

    expect(login).not.toHaveBeenCalled();
    expect(fixture.componentInstance['emailControl'].touched).toBe(true);
    expect(fixture.componentInstance['passwordError']()).toBe('Password is required');
  });

  it('logs in and navigates to the dashboard on success', async () => {
    const user = {
      id: '1',
      username: 'admin',
      email: 'admin@erp-platform.local',
      fullName: 'Platform Administrator',
      accountStatus: 'active' as const,
      emailVerifiedAt: null,
      lastLoginAt: null,
    };
    const login = vi.fn().mockResolvedValue(user);
    const fixture = await setup({ login });
    const page = fixture.componentInstance;
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    page['form'].setValue({ email: 'admin@erp-platform.local', password: 'DevPassword123!', rememberMe: false });
    await page['onSubmit']();

    expect(login).toHaveBeenCalledWith({
      email: 'admin@erp-platform.local',
      password: 'DevPassword123!',
      rememberMe: false,
    });
    expect(navigateSpy).toHaveBeenCalledWith('/dashboard');
  });

  it('surfaces the API error message without ever showing the password', async () => {
    const login = vi.fn().mockRejectedValue(
      new HttpErrorResponse({
        status: 401,
        error: { success: false, message: 'Invalid email or password', errors: [] },
      }),
    );
    const fixture = await setup({ login });
    const page = fixture.componentInstance;

    page['form'].setValue({ email: 'admin@erp-platform.local', password: 'wrong-password', rememberMe: false });
    await page['onSubmit']();

    expect(page['serverError']()).toBe('Invalid email or password');
  });
});
