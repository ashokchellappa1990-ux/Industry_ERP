import { HttpClient } from '@angular/common/http';
import { Injectable, computed, signal } from '@angular/core';
import type { Observable } from 'rxjs';
import { firstValueFrom, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import type {
  LoginRequest,
  LoginResponseData,
  RegisterRequest,
  RegisterResponseData,
  UsernameAvailabilityResponseData,
} from '../../features/authentication/models/auth.models';
import type { ApiSuccessResponse } from '../../shared/models/api-response.model';
import type { PublicUser } from '../../shared/models/user.model';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly currentUserSignal = signal<PublicUser | null>(null);

  readonly currentUser = computed(() => this.currentUserSignal());
  readonly isAuthenticated = computed(() => this.currentUserSignal() !== null);

  constructor(private readonly http: HttpClient) {}

  async login(request: LoginRequest): Promise<PublicUser> {
    const response = await firstValueFrom(
      this.http.post<ApiSuccessResponse<LoginResponseData>>(`${environment.apiBaseUrl}/auth/login`, request),
    );

    this.currentUserSignal.set(response.data.user);
    return response.data.user;
  }

  async register(request: RegisterRequest): Promise<PublicUser> {
    const response = await firstValueFrom(
      this.http.post<ApiSuccessResponse<RegisterResponseData>>(`${environment.apiBaseUrl}/auth/register`, request),
    );

    return response.data.user;
  }

  checkUsernameAvailability(username: string): Observable<boolean> {
    return this.http
      .get<ApiSuccessResponse<UsernameAvailabilityResponseData>>(`${environment.apiBaseUrl}/auth/username-availability`, {
        params: { username },
      })
      .pipe(map((response) => response.data.available));
  }

  async logout(): Promise<void> {
    await firstValueFrom(this.http.post<ApiSuccessResponse<null>>(`${environment.apiBaseUrl}/auth/logout`, {}));
    this.currentUserSignal.set(null);
  }

  async restoreSession(): Promise<PublicUser | null> {
    try {
      const response = await firstValueFrom(
        this.http.get<ApiSuccessResponse<LoginResponseData>>(`${environment.apiBaseUrl}/auth/session`),
      );
      this.currentUserSignal.set(response.data.user);
      return response.data.user;
    } catch {
      this.currentUserSignal.set(null);
      return null;
    }
  }

  async changePassword(currentPassword: string, newPassword: string, confirmNewPassword: string): Promise<void> {
    await firstValueFrom(
      this.http.post<ApiSuccessResponse<null>>(`${environment.apiBaseUrl}/auth/change-password`, {
        currentPassword,
        newPassword,
        confirmNewPassword,
      }),
    );

    const current = this.currentUserSignal();
    if (current) {
      this.currentUserSignal.set({ ...current, mustChangePassword: false });
    }
  }
}
