CREATE TABLE auth_audit_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID,
    event_type VARCHAR(50) NOT NULL,
    ip_address VARCHAR(64),
    user_agent TEXT,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE auth_audit_log
    ADD CONSTRAINT fk_auth_audit_log_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL;

CREATE INDEX idx_auth_audit_log_user_id ON auth_audit_log (user_id);
CREATE INDEX idx_auth_audit_log_event_type ON auth_audit_log (event_type);
CREATE INDEX idx_auth_audit_log_created_at ON auth_audit_log (created_at);

COMMENT ON TABLE auth_audit_log IS 'Authentication and security event history: login success/failure, lockouts, logout, session events.';
