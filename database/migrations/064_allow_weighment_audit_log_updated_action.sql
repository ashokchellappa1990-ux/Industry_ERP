-- First/Second Weighment records can now be edited after being recorded (user-requested View/Edit
-- flow) - the audit log's action CHECK constraint only allowed 'CREATED' until now; widen it to
-- also allow 'UPDATED' so an edit can be logged the same way a create already is.

ALTER TABLE first_weighment_audit_log DROP CONSTRAINT ck_first_weighment_audit_log_action;
ALTER TABLE first_weighment_audit_log ADD CONSTRAINT ck_first_weighment_audit_log_action CHECK (action IN ('CREATED', 'UPDATED'));

ALTER TABLE second_weighment_audit_log DROP CONSTRAINT ck_second_weighment_audit_log_action;
ALTER TABLE second_weighment_audit_log ADD CONSTRAINT ck_second_weighment_audit_log_action CHECK (action IN ('CREATED', 'UPDATED'));
