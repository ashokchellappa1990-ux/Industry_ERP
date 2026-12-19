export const AuthAuditQueries = {
  insert: `
    INSERT INTO auth_audit_log (user_id, event_type, ip_address, user_agent, metadata)
    VALUES ($1, $2, $3, $4, $5)
  `,
} as const;
