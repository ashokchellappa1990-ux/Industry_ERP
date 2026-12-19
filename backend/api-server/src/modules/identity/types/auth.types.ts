export interface CreateUserInput {
  email: string;
  passwordHash: string;
  fullName: string;
}

export interface LoginCredentials {
  email: string;
  password: string;
  rememberMe?: boolean;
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
  | 'LOGOUT';
