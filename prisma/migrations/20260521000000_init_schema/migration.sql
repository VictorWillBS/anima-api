-- ============================================================
-- Migration: init_schema
-- Creates all base tables from the Prisma schema.
-- ============================================================

-- Enums
CREATE TYPE "ProfessionalType" AS ENUM ('psicologo', 'psiquiatra', 'outro');
CREATE TYPE "SubscriptionStatus" AS ENUM ('beta', 'trial', 'active', 'past_due', 'canceled', 'expired');
CREATE TYPE "ReferralStatus" AS ENUM ('pending', 'qualified', 'expired');

-- professionals
CREATE TABLE "professionals" (
  "id"                     UUID NOT NULL DEFAULT gen_random_uuid(),
  "full_name"              TEXT NOT NULL,
  "email"                  TEXT NOT NULL,
  "cpf"                    TEXT NOT NULL,
  "password_hash"          TEXT NOT NULL,
  "professional_type"      "ProfessionalType" NOT NULL,
  "registro_profissional"  TEXT,
  "created_at"             TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updated_at"             TIMESTAMPTZ NOT NULL,
  CONSTRAINT "professionals_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "professionals_email_key" ON "professionals"("email");
CREATE UNIQUE INDEX "professionals_cpf_key" ON "professionals"("cpf");
CREATE UNIQUE INDEX "professionals_registro_profissional_key" ON "professionals"("registro_profissional");

-- professional_preferences
CREATE TABLE "professional_preferences" (
  "id"                         UUID NOT NULL DEFAULT gen_random_uuid(),
  "professional_id"            UUID NOT NULL,
  "block_on_external_events"   BOOLEAN NOT NULL DEFAULT false,
  "google_calendar_connected"  BOOLEAN NOT NULL DEFAULT false,
  "google_calendar_refresh_token" TEXT,
  "updated_at"                 TIMESTAMPTZ NOT NULL,
  CONSTRAINT "professional_preferences_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "professional_preferences_professional_id_key" ON "professional_preferences"("professional_id");
ALTER TABLE "professional_preferences" ADD CONSTRAINT "professional_preferences_professional_id_fkey"
  FOREIGN KEY ("professional_id") REFERENCES "professionals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- tiers
CREATE TABLE "tiers" (
  "id"       UUID NOT NULL DEFAULT gen_random_uuid(),
  "name"     TEXT NOT NULL,
  "features" JSONB NOT NULL,
  CONSTRAINT "tiers_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "tiers_name_key" ON "tiers"("name");

-- plans
CREATE TABLE "plans" (
  "id"             UUID NOT NULL DEFAULT gen_random_uuid(),
  "name"           TEXT NOT NULL,
  "tier_id"        UUID NOT NULL,
  "price_cents"    INTEGER NOT NULL,
  "billing_period" TEXT NOT NULL,
  "is_active"      BOOLEAN NOT NULL DEFAULT true,
  "limits"         JSONB NOT NULL,
  "metadata"       JSONB NOT NULL DEFAULT '{}',
  CONSTRAINT "plans_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "plans_name_key" ON "plans"("name");
ALTER TABLE "plans" ADD CONSTRAINT "plans_tier_id_fkey"
  FOREIGN KEY ("tier_id") REFERENCES "tiers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- subscriptions
CREATE TABLE "subscriptions" (
  "id"                    UUID NOT NULL DEFAULT gen_random_uuid(),
  "professional_id"       UUID NOT NULL,
  "plan_id"               UUID NOT NULL,
  "status"                "SubscriptionStatus" NOT NULL,
  "started_at"            TIMESTAMPTZ NOT NULL DEFAULT now(),
  "trial_ends_at"         TIMESTAMPTZ,
  "current_period_end"    TIMESTAMPTZ,
  "canceled_at"           TIMESTAMPTZ,
  "asaas_subscription_id" TEXT,
  "updated_at"            TIMESTAMPTZ NOT NULL,
  CONSTRAINT "subscriptions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "subscriptions_professional_id_key" ON "subscriptions"("professional_id");
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_professional_id_fkey"
  FOREIGN KEY ("professional_id") REFERENCES "professionals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_plan_id_fkey"
  FOREIGN KEY ("plan_id") REFERENCES "plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- patients
CREATE TABLE "patients" (
  "id"              UUID NOT NULL DEFAULT gen_random_uuid(),
  "professional_id" UUID NOT NULL,
  "full_name"       TEXT NOT NULL,
  "email"           TEXT,
  "phone"           TEXT,
  "date_of_birth"   TIMESTAMPTZ,
  "notes"           TEXT,
  "is_active"       BOOLEAN NOT NULL DEFAULT true,
  "created_at"      TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updated_at"      TIMESTAMPTZ NOT NULL,
  CONSTRAINT "patients_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "patients_professionalId_idx" ON "patients"("professional_id");
CREATE INDEX "patients_professionalId_isActive_idx" ON "patients"("professional_id", "is_active");
ALTER TABLE "patients" ADD CONSTRAINT "patients_professional_id_fkey"
  FOREIGN KEY ("professional_id") REFERENCES "professionals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- appointments
CREATE TABLE "appointments" (
  "id"               UUID NOT NULL DEFAULT gen_random_uuid(),
  "professional_id"  UUID NOT NULL,
  "patient_id"       UUID NOT NULL,
  "scheduled_at"     TIMESTAMPTZ NOT NULL,
  "duration_minutes" INTEGER NOT NULL DEFAULT 50,
  "status"           TEXT NOT NULL DEFAULT 'scheduled',
  "google_event_id"  TEXT,
  "is_recurring"     BOOLEAN NOT NULL DEFAULT false,
  "recurrence_rule"  TEXT,
  "created_at"       TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updated_at"       TIMESTAMPTZ NOT NULL,
  CONSTRAINT "appointments_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "appointments_professionalId_idx" ON "appointments"("professional_id");
CREATE INDEX "appointments_professionalId_scheduledAt_idx" ON "appointments"("professional_id", "scheduled_at");
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_professional_id_fkey"
  FOREIGN KEY ("professional_id") REFERENCES "professionals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_patient_id_fkey"
  FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- clinical_notes
CREATE TABLE "clinical_notes" (
  "id"              UUID NOT NULL DEFAULT gen_random_uuid(),
  "professional_id" UUID NOT NULL,
  "patient_id"      UUID NOT NULL,
  "content"         TEXT NOT NULL,
  "encrypted_dek"   TEXT NOT NULL,
  "created_at"      TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updated_at"      TIMESTAMPTZ NOT NULL,
  CONSTRAINT "clinical_notes_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "clinical_notes_professionalId_idx" ON "clinical_notes"("professional_id");
CREATE INDEX "clinical_notes_professionalId_patientId_idx" ON "clinical_notes"("professional_id", "patient_id");
ALTER TABLE "clinical_notes" ADD CONSTRAINT "clinical_notes_professional_id_fkey"
  FOREIGN KEY ("professional_id") REFERENCES "professionals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "clinical_notes" ADD CONSTRAINT "clinical_notes_patient_id_fkey"
  FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- financial_records
CREATE TABLE "financial_records" (
  "id"               UUID NOT NULL DEFAULT gen_random_uuid(),
  "professional_id"  UUID NOT NULL,
  "patient_id"       UUID NOT NULL,
  "appointment_id"   UUID,
  "amount_cents"     INTEGER NOT NULL,
  "status"           TEXT NOT NULL DEFAULT 'pending',
  "paid_at"          TIMESTAMPTZ,
  "is_no_show"       BOOLEAN NOT NULL DEFAULT false,
  "asaas_charge_id"  TEXT,
  "created_at"       TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updated_at"       TIMESTAMPTZ NOT NULL,
  CONSTRAINT "financial_records_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "financial_records_appointment_id_key" ON "financial_records"("appointment_id");
CREATE INDEX "financial_records_professionalId_idx" ON "financial_records"("professional_id");
CREATE INDEX "financial_records_professionalId_status_idx" ON "financial_records"("professional_id", "status");
ALTER TABLE "financial_records" ADD CONSTRAINT "financial_records_professional_id_fkey"
  FOREIGN KEY ("professional_id") REFERENCES "professionals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "financial_records" ADD CONSTRAINT "financial_records_patient_id_fkey"
  FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "financial_records" ADD CONSTRAINT "financial_records_appointment_id_fkey"
  FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- referral_codes
CREATE TABLE "referral_codes" (
  "id"              UUID NOT NULL DEFAULT gen_random_uuid(),
  "professional_id" UUID NOT NULL,
  "code"            TEXT NOT NULL,
  "is_active"       BOOLEAN NOT NULL DEFAULT true,
  "created_at"      TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "referral_codes_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "referral_codes_professional_id_key" ON "referral_codes"("professional_id");
CREATE UNIQUE INDEX "referral_codes_code_key" ON "referral_codes"("code");
ALTER TABLE "referral_codes" ADD CONSTRAINT "referral_codes_professional_id_fkey"
  FOREIGN KEY ("professional_id") REFERENCES "professionals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- referrals
CREATE TABLE "referrals" (
  "id"               UUID NOT NULL DEFAULT gen_random_uuid(),
  "referrer_id"      UUID NOT NULL,
  "referred_id"      UUID NOT NULL,
  "referral_code_id" UUID NOT NULL,
  "status"           "ReferralStatus" NOT NULL DEFAULT 'pending',
  "created_at"       TIMESTAMPTZ NOT NULL DEFAULT now(),
  "qualified_at"     TIMESTAMPTZ,
  CONSTRAINT "referrals_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_referrer_id_fkey"
  FOREIGN KEY ("referrer_id") REFERENCES "professionals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_referred_id_fkey"
  FOREIGN KEY ("referred_id") REFERENCES "professionals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_referral_code_id_fkey"
  FOREIGN KEY ("referral_code_id") REFERENCES "referral_codes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- signup_logs
CREATE TABLE "signup_logs" (
  "id"              UUID NOT NULL DEFAULT gen_random_uuid(),
  "professional_id" UUID NOT NULL,
  "ip_address"      TEXT NOT NULL,
  "user_agent"      TEXT NOT NULL,
  "referral_code"   TEXT,
  "created_at"      TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "signup_logs_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "signup_logs_professionalId_idx" ON "signup_logs"("professional_id");

-- audit_logs
CREATE TABLE "audit_logs" (
  "id"              UUID NOT NULL DEFAULT gen_random_uuid(),
  "professional_id" UUID,
  "action"          TEXT NOT NULL,
  "resource_type"   TEXT NOT NULL,
  "resource_id"     TEXT,
  "ip_address"      TEXT,
  "metadata"        JSONB NOT NULL DEFAULT '{}',
  "created_at"      TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "audit_logs_professionalId_idx" ON "audit_logs"("professional_id");
CREATE INDEX "audit_logs_createdAt_idx" ON "audit_logs"("created_at");
