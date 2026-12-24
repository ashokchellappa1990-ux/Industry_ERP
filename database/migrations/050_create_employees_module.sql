-- Employee Master module: an organization's staff records (distinct from the global `users`
-- login-identity table - an employee may or may not ever get a login account; that linkage is a
-- future User Master feature, not this one). Reuses common_masters for the new DEPARTMENT,
-- DESIGNATION and EMPLOYMENT_TYPE dropdown categories, per the "no duplicate master tables" rule.
--
-- branch_id is required (NOT NULL) - unlike Discount/Supplier's "whole organization or one
-- specific branch" scoping, an employee always has exactly one home branch/workplace; there is no
-- "available org-wide" concept here.
--
-- reporting_manager_id is a nullable self-reference, mirroring branches.parent_branch_id exactly
-- (ON DELETE RESTRICT, its own "options" endpoint for the picker).
--
-- tenant_id is denormalized onto employees (not derivable without a join) and trigger-maintained
-- from the selected organization, exactly like branches.tenant_id/suppliers.tenant_id.
--
-- No tax_registrations/bank_accounts extension here - no payroll milestone exists yet, so there is
-- nothing for an employee to register there (AGENTS.md rule #8).

INSERT INTO common_masters (master_type, master_code, master_name, display_order) VALUES
    ('DEPARTMENT', 'ADMINISTRATION', 'Administration', 1),
    ('DEPARTMENT', 'OPERATIONS', 'Operations', 2),
    ('DEPARTMENT', 'PRODUCTION', 'Production', 3),
    ('DEPARTMENT', 'PURCHASE', 'Purchase', 4),
    ('DEPARTMENT', 'SALES', 'Sales', 5),
    ('DEPARTMENT', 'ACCOUNTS_FINANCE', 'Accounts & Finance', 6),
    ('DEPARTMENT', 'HR', 'Human Resources', 7),
    ('DEPARTMENT', 'MAINTENANCE', 'Maintenance', 8),
    ('DEPARTMENT', 'SECURITY', 'Security', 9),
    ('DEPARTMENT', 'OTHER', 'Other', 10)
ON CONFLICT (master_type, master_code) DO NOTHING;

INSERT INTO common_masters (master_type, master_code, master_name, display_order) VALUES
    ('DESIGNATION', 'MANAGING_DIRECTOR', 'Managing Director', 1),
    ('DESIGNATION', 'GENERAL_MANAGER', 'General Manager', 2),
    ('DESIGNATION', 'MANAGER', 'Manager', 3),
    ('DESIGNATION', 'SUPERVISOR', 'Supervisor', 4),
    ('DESIGNATION', 'OPERATOR', 'Operator', 5),
    ('DESIGNATION', 'ACCOUNTANT', 'Accountant', 6),
    ('DESIGNATION', 'STORE_KEEPER', 'Store Keeper', 7),
    ('DESIGNATION', 'DRIVER', 'Driver', 8),
    ('DESIGNATION', 'HELPER', 'Helper', 9),
    ('DESIGNATION', 'OTHER', 'Other', 10)
ON CONFLICT (master_type, master_code) DO NOTHING;

INSERT INTO common_masters (master_type, master_code, master_name, display_order) VALUES
    ('EMPLOYMENT_TYPE', 'FULL_TIME', 'Full Time', 1),
    ('EMPLOYMENT_TYPE', 'PART_TIME', 'Part Time', 2),
    ('EMPLOYMENT_TYPE', 'CONTRACT', 'Contract', 3),
    ('EMPLOYMENT_TYPE', 'INTERN', 'Intern', 4)
ON CONFLICT (master_type, master_code) DO NOTHING;

CREATE TABLE employees (
  id BIGSERIAL,
  organization_id BIGINT NOT NULL,
  tenant_id BIGINT NOT NULL,
  branch_id BIGINT NOT NULL,
  employee_code VARCHAR(30) NOT NULL,
  full_name VARCHAR(150) NOT NULL,
  date_of_birth DATE,
  gender VARCHAR(10),
  mobile_number VARCHAR(16) NOT NULL,
  alternate_mobile_number VARCHAR(16),
  personal_email VARCHAR(254),
  department_id BIGINT NOT NULL,
  designation_id BIGINT NOT NULL,
  employment_type_id BIGINT NOT NULL,
  date_of_joining DATE NOT NULL,
  date_of_leaving DATE,
  reporting_manager_id BIGINT,
  employee_status VARCHAR(20) NOT NULL DEFAULT 'active',
  remarks VARCHAR(500),
  created_by BIGINT,
  updated_by BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_employees PRIMARY KEY (id),
  CONSTRAINT uq_employees_org_code UNIQUE (organization_id, employee_code),
  CONSTRAINT ck_employees_status CHECK (employee_status IN ('active', 'inactive')),
  CONSTRAINT ck_employees_gender CHECK (gender IS NULL OR gender IN ('male', 'female', 'other')),
  CONSTRAINT ck_employees_employment_dates CHECK (date_of_leaving IS NULL OR date_of_leaving > date_of_joining),
  CONSTRAINT fk_employees_organization FOREIGN KEY (organization_id) REFERENCES organizations (id) ON DELETE RESTRICT,
  CONSTRAINT fk_employees_tenant FOREIGN KEY (tenant_id) REFERENCES tenants (id) ON DELETE RESTRICT,
  CONSTRAINT fk_employees_branch FOREIGN KEY (branch_id) REFERENCES branches (id) ON DELETE RESTRICT,
  CONSTRAINT fk_employees_department FOREIGN KEY (department_id) REFERENCES common_masters (id) ON DELETE RESTRICT,
  CONSTRAINT fk_employees_designation FOREIGN KEY (designation_id) REFERENCES common_masters (id) ON DELETE RESTRICT,
  CONSTRAINT fk_employees_employment_type FOREIGN KEY (employment_type_id) REFERENCES common_masters (id) ON DELETE RESTRICT,
  CONSTRAINT fk_employees_reporting_manager FOREIGN KEY (reporting_manager_id) REFERENCES employees (id) ON DELETE RESTRICT,
  CONSTRAINT fk_employees_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_employees_updated_by FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL
);

COMMENT ON TABLE employees IS 'An organization''s staff records. Distinct from `users` (global login identity) - an employee may or may not ever have a login account; that link is added by a future User Master feature. tenant_id is denormalized and trigger-maintained from organization_id, exactly like branches.tenant_id.';
COMMENT ON COLUMN employees.branch_id IS 'Required - an employee always has exactly one home branch/workplace, unlike Discount/Supplier''s nullable "whole organization" scoping.';
COMMENT ON COLUMN employees.reporting_manager_id IS 'Self-reference to another employee in the same organization. Nullable - top-level employees (e.g. the Managing Director) report to no one. Mirrors branches.parent_branch_id.';

CREATE INDEX idx_employees_organization_id ON employees (organization_id);
CREATE INDEX idx_employees_tenant_id ON employees (tenant_id);
CREATE INDEX idx_employees_branch_id ON employees (branch_id);
CREATE INDEX idx_employees_department_id ON employees (department_id);
CREATE INDEX idx_employees_designation_id ON employees (designation_id);
CREATE INDEX idx_employees_employment_type_id ON employees (employment_type_id);
CREATE INDEX idx_employees_reporting_manager_id ON employees (reporting_manager_id);
CREATE INDEX idx_employees_employee_status ON employees (employee_status);

CREATE OR REPLACE FUNCTION sync_employee_tenant_id()
RETURNS TRIGGER AS $$
BEGIN
  SELECT tenant_id INTO NEW.tenant_id FROM organizations WHERE id = NEW.organization_id;

  IF NEW.tenant_id IS NULL THEN
    RAISE EXCEPTION 'organization % does not exist', NEW.organization_id;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_employees_sync_tenant
  BEFORE INSERT OR UPDATE OF organization_id ON employees
  FOR EACH ROW
  EXECUTE FUNCTION sync_employee_tenant_id();

-- Extend the shared addresses/contacts tables (migrations 036/037/039) with a sixth owner column,
-- so an employee can carry (at most, for this milestone) one address and one emergency contact
-- via the same mechanism every other party/location master uses. No tax_registrations/
-- bank_accounts arm is added - employees have no tax/payroll concept yet.
--
-- The `contacts` row for an employee represents their emergency contact; its `designation` column
-- is repurposed to mean "relationship to employee" (e.g. Spouse, Parent) for this owner type only
-- - a UI label difference, not a schema change.

ALTER TABLE addresses ADD COLUMN employee_id BIGINT REFERENCES employees(id) ON DELETE CASCADE;
ALTER TABLE contacts ADD COLUMN employee_id BIGINT REFERENCES employees(id) ON DELETE CASCADE;

ALTER TABLE addresses DROP CONSTRAINT ck_addresses_owner;
ALTER TABLE addresses ADD CONSTRAINT ck_addresses_owner CHECK (
  (CASE WHEN organization_id IS NOT NULL THEN 1 ELSE 0 END) +
  (CASE WHEN branch_id IS NOT NULL THEN 1 ELSE 0 END) +
  (CASE WHEN supplier_id IS NOT NULL THEN 1 ELSE 0 END) +
  (CASE WHEN warehouse_id IS NOT NULL THEN 1 ELSE 0 END) +
  (CASE WHEN customer_id IS NOT NULL THEN 1 ELSE 0 END) +
  (CASE WHEN employee_id IS NOT NULL THEN 1 ELSE 0 END) = 1
);

ALTER TABLE contacts DROP CONSTRAINT ck_contacts_owner;
ALTER TABLE contacts ADD CONSTRAINT ck_contacts_owner CHECK (
  (CASE WHEN organization_id IS NOT NULL THEN 1 ELSE 0 END) +
  (CASE WHEN branch_id IS NOT NULL THEN 1 ELSE 0 END) +
  (CASE WHEN supplier_id IS NOT NULL THEN 1 ELSE 0 END) +
  (CASE WHEN warehouse_id IS NOT NULL THEN 1 ELSE 0 END) +
  (CASE WHEN customer_id IS NOT NULL THEN 1 ELSE 0 END) +
  (CASE WHEN employee_id IS NOT NULL THEN 1 ELSE 0 END) = 1
);

CREATE INDEX idx_addresses_employee_id ON addresses(employee_id);
CREATE INDEX idx_contacts_employee_id ON contacts(employee_id);

CREATE UNIQUE INDEX uq_addresses_employee_primary ON addresses(employee_id) WHERE is_primary AND employee_id IS NOT NULL;
CREATE UNIQUE INDEX uq_contacts_employee_primary ON contacts(employee_id) WHERE is_primary AND employee_id IS NOT NULL;

CREATE OR REPLACE FUNCTION sync_owner_tenant_id()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.organization_id IS NOT NULL THEN
    SELECT tenant_id INTO NEW.tenant_id FROM organizations WHERE id = NEW.organization_id;
  ELSIF NEW.branch_id IS NOT NULL THEN
    SELECT tenant_id INTO NEW.tenant_id FROM branches WHERE id = NEW.branch_id;
  ELSIF NEW.supplier_id IS NOT NULL THEN
    SELECT tenant_id INTO NEW.tenant_id FROM suppliers WHERE id = NEW.supplier_id;
  ELSIF NEW.warehouse_id IS NOT NULL THEN
    SELECT tenant_id INTO NEW.tenant_id FROM warehouses WHERE id = NEW.warehouse_id;
  ELSIF NEW.customer_id IS NOT NULL THEN
    SELECT tenant_id INTO NEW.tenant_id FROM customers WHERE id = NEW.customer_id;
  ELSIF NEW.employee_id IS NOT NULL THEN
    SELECT tenant_id INTO NEW.tenant_id FROM employees WHERE id = NEW.employee_id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER trg_addresses_sync_tenant ON addresses;
CREATE TRIGGER trg_addresses_sync_tenant
  BEFORE INSERT OR UPDATE OF organization_id, branch_id, supplier_id, warehouse_id, customer_id, employee_id ON addresses
  FOR EACH ROW EXECUTE FUNCTION sync_owner_tenant_id();

DROP TRIGGER trg_contacts_sync_tenant ON contacts;
CREATE TRIGGER trg_contacts_sync_tenant
  BEFORE INSERT OR UPDATE OF organization_id, branch_id, supplier_id, warehouse_id, customer_id, employee_id ON contacts
  FOR EACH ROW EXECUTE FUNCTION sync_owner_tenant_id();
