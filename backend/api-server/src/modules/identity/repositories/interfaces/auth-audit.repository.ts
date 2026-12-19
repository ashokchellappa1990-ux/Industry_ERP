import type { AuthAuditEvent } from '../../types/auth.types';

export interface AuthAuditRepository {
  record(event: AuthAuditEvent): Promise<void>;
}
