-- ============================================================
-- Migration: init_rls
-- Enables RLS on tenant-scoped tables and creates composite indexes.
-- Roles (anima_app, anima_migrate) are created by the devcontainer init script.
-- This migration runs as anima_migrate (BYPASSRLS) via DATABASE_MIGRATION_URL.
-- ============================================================

-- ---- 1. Grant table privileges to anima_app ----------------
-- These GRANTs must run after tables are created by Prisma schema migrations.
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE patients TO anima_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE appointments TO anima_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE clinical_notes TO anima_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE financial_records TO anima_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE professionals TO anima_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE subscriptions TO anima_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE audit_logs TO anima_app;
GRANT SELECT ON TABLE tiers TO anima_app;
GRANT SELECT ON TABLE plans TO anima_app;

-- Grant all to anima_migrate for future migrations
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO anima_migrate;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO anima_migrate;

-- ---- 2. Enable RLS on tenant tables ------------------------
ALTER TABLE patients ENABLE ROW LEVEL SECURITY;
ALTER TABLE appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE clinical_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE financial_records ENABLE ROW LEVEL SECURITY;

-- Force RLS even for table owners (defense in depth per CLAUDE.md §2)
ALTER TABLE patients FORCE ROW LEVEL SECURITY;
ALTER TABLE appointments FORCE ROW LEVEL SECURITY;
ALTER TABLE clinical_notes FORCE ROW LEVEL SECURITY;
ALTER TABLE financial_records FORCE ROW LEVEL SECURITY;

-- ---- 3. RLS policies ---------------------------------------
-- Each policy restricts rows to the current tenant.
-- The GUC app.current_professional_id is SET LOCAL by RlsContextMiddleware
-- inside the same transaction as every query (see src/common/middleware/rls-context.middleware.ts).
-- current_setting(..., true) returns NULL instead of raising an error when the GUC is unset.

CREATE POLICY tenant_isolation ON patients
  USING (
    professional_id::text = current_setting('app.current_professional_id', true)
  )
  WITH CHECK (
    professional_id::text = current_setting('app.current_professional_id', true)
  );

CREATE POLICY tenant_isolation ON appointments
  USING (
    professional_id::text = current_setting('app.current_professional_id', true)
  )
  WITH CHECK (
    professional_id::text = current_setting('app.current_professional_id', true)
  );

CREATE POLICY tenant_isolation ON clinical_notes
  USING (
    professional_id::text = current_setting('app.current_professional_id', true)
  )
  WITH CHECK (
    professional_id::text = current_setting('app.current_professional_id', true)
  );

CREATE POLICY tenant_isolation ON financial_records
  USING (
    professional_id::text = current_setting('app.current_professional_id', true)
  )
  WITH CHECK (
    professional_id::text = current_setting('app.current_professional_id', true)
  );

-- ---- 4. Composite indexes ----------------------------------
-- Speeds up per-tenant queries that are filtered by RLS policies.

CREATE INDEX IF NOT EXISTS idx_patients_professional_created
  ON patients (professional_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_appointments_professional_scheduled
  ON appointments (professional_id, scheduled_at DESC);

CREATE INDEX IF NOT EXISTS idx_clinical_notes_professional_patient
  ON clinical_notes (professional_id, patient_id);

CREATE INDEX IF NOT EXISTS idx_financial_records_professional_patient
  ON financial_records (professional_id, patient_id);
