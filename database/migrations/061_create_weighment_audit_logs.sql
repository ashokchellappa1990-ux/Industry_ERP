-- Activity history for First/Second Weighment, mirroring gate_entry_audit_log's pattern (migration
-- 056). Weighments are append-only capture events (no EDIT permission, one row per gate entry via
-- uq_first_weighments_gate_entry/uq_second_weighments_gate_entry), so only 'CREATED' is possible
-- today - the action CHECK constraint can be widened later (e.g. for a future tolerance-approval
-- workflow) without any other schema change.

CREATE TABLE first_weighment_audit_log (
  id BIGSERIAL,
  first_weighment_id BIGINT NOT NULL,
  action VARCHAR(30) NOT NULL,
  performed_by BIGINT,
  performed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  remarks VARCHAR(500),
  application_type VARCHAR(10) NOT NULL DEFAULT 'WEB',
  CONSTRAINT pk_first_weighment_audit_log PRIMARY KEY (id),
  CONSTRAINT ck_first_weighment_audit_log_action CHECK (action IN ('CREATED')),
  CONSTRAINT ck_first_weighment_audit_log_application_type CHECK (application_type IN ('WEB', 'MOBILE')),
  CONSTRAINT fk_first_weighment_audit_log_first_weighment FOREIGN KEY (first_weighment_id) REFERENCES first_weighments (id) ON DELETE CASCADE,
  CONSTRAINT fk_first_weighment_audit_log_performed_by FOREIGN KEY (performed_by) REFERENCES users (id) ON DELETE SET NULL
);

COMMENT ON TABLE first_weighment_audit_log IS 'Activity history for a first weighment - who did what and when. Written in the same transaction as the change itself.';

CREATE INDEX idx_first_weighment_audit_log_first_weighment_id ON first_weighment_audit_log (first_weighment_id);
CREATE INDEX idx_first_weighment_audit_log_performed_at ON first_weighment_audit_log (performed_at);

CREATE TABLE second_weighment_audit_log (
  id BIGSERIAL,
  second_weighment_id BIGINT NOT NULL,
  action VARCHAR(30) NOT NULL,
  performed_by BIGINT,
  performed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  remarks VARCHAR(500),
  application_type VARCHAR(10) NOT NULL DEFAULT 'WEB',
  CONSTRAINT pk_second_weighment_audit_log PRIMARY KEY (id),
  CONSTRAINT ck_second_weighment_audit_log_action CHECK (action IN ('CREATED')),
  CONSTRAINT ck_second_weighment_audit_log_application_type CHECK (application_type IN ('WEB', 'MOBILE')),
  CONSTRAINT fk_second_weighment_audit_log_second_weighment FOREIGN KEY (second_weighment_id) REFERENCES second_weighments (id) ON DELETE CASCADE,
  CONSTRAINT fk_second_weighment_audit_log_performed_by FOREIGN KEY (performed_by) REFERENCES users (id) ON DELETE SET NULL
);

COMMENT ON TABLE second_weighment_audit_log IS 'Activity history for a second weighment - who did what and when. Written in the same transaction as the change itself.';

CREATE INDEX idx_second_weighment_audit_log_second_weighment_id ON second_weighment_audit_log (second_weighment_id);
CREATE INDEX idx_second_weighment_audit_log_performed_at ON second_weighment_audit_log (performed_at);
