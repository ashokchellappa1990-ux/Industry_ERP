import type { AccountStatus } from '../models/user.model';

export interface CreateUserInput {
  username: string;
  email: string | null;
  mobileNumber: string;
  fullName: string;
  accountStatus: AccountStatus;
}

export interface LoginCredentials {
  email: string;
  password: string;
  rememberMe?: boolean;
}

export interface RegisterInput {
  username: string;
  email: string;
  mobileNumber: string;
  fullName: string;
  password: string;
}

/** Admin-initiated user creation (User Master) - distinct from self-service `RegisterInput`:
 * no confirmPassword (the admin sets one temporary password directly), and the created account
 * always requires a password change on first login. */
export interface CreateUserAccountInput {
  username: string;
  email: string;
  mobileNumber: string;
  fullName: string;
  temporaryPassword: string;
}

export interface UpdateUserProfileInput {
  fullName: string;
  email: string;
  mobileNumber: string;
}

export interface AuthAuditEvent {
  userId: string | null;
  eventType: AuthAuditEventType;
  ipAddress: string | null;
  userAgent: string | null;
  metadata?: Record<string, unknown>;
}

export type AuthAuditEventType =
  | 'LOGIN_SUCCESS'
  | 'LOGIN_FAILURE'
  | 'ACCOUNT_LOCKED'
  | 'LOGOUT'
  | 'REGISTER_SUCCESS'
  | 'REGISTER_FAILURE';
