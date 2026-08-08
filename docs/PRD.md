# Product Requirements Document — Anima API

**Version:** 1.0  
**Date:** 2026-05-20  
**Product:** Anima API (NestJS backend)  
**Audience:** Claude AI agent executing implementation sessions

---

## 1. Product Overview

Anima is a SaaS platform for Brazilian mental-health professionals (psychologists and psychiatrists). The API is the single source of truth for business logic, authorization, and data persistence. It is consumed by a Nuxt SSR frontend and, in future, mobile clients.

**Core value propositions:**
- Streamlined patient and appointment management under LGPD-compliant data isolation
- Encrypted clinical notes (prontuário eletrônico) with audit trail
- Subscription-gated feature access with a referral growth loop

**Technical north stars:**
- Every tenant's data is isolated at PostgreSQL RLS level — application filters are defense-in-depth only
- Clinical note content is encrypted at rest via envelope encryption (AWS KMS)
- Auth is fail-closed; cross-tenant access returns 404, not 403

---

## 2. Non-Negotiable Constraints

These apply to every line of code written and every test authored. Claude must treat them as hard blockers — a feature is not done if any constraint is violated.

| # | Rule |
|---|---|
| C1 | `professional_id` always comes from the JWT. Never from request body or query string. |
| C2 | Every query on a sensitive table runs inside an RLS transaction (`SET LOCAL app.current_professional_id`). |
| C3 | `clinical_notes.content` is always encrypted through `EncryptionProvider`. Never stored or logged as plaintext. |
| C4 | Cross-tenant access returns 404 (not 403) to prevent ID enumeration. |
| C5 | Auth ambiguity fails closed — deny. |
| C6 | Authorization (feature/tier checks) decided in backend middleware, not frontend. |
| C7 | All code, identifiers, comments, and commit messages in English. |
| C8 | No generic names: `data`, `info`, `helper`, `manager` are forbidden. |
| C9 | Errors use `AppException` hierarchy — never `new Error()`. |
| C10 | Prisma accessed only in Repository layer. |
| C11 | Audit log written on every RLS policy violation attempt. |

---

## 3. Stack Reference

| Concern | Technology |
|---|---|
| Runtime | Node.js 22, TypeScript strict |
| Framework | NestJS |
| ORM | Prisma |
| Database | PostgreSQL 16 with RLS |
| Queue | BullMQ + Redis |
| Encryption | AWS KMS (LocalStack in dev) |
| Payments | Asaas (disabled stub in MVP) |
| Calendar | Google Calendar OAuth2 |
| Validation | Zod (`ZodValidationPipe`) — schemas in `packages/shared/` |
| Auth | JWT in httpOnly cookie (SameSite=Strict, Secure in prod) |
| Logger | Pino (JSON structured, never log bodies for sensitive routes) |

---

## 4. Data Model Summary

From `prisma/schema.prisma`. All tables with patient data carry `professional_id NOT NULL` and have an RLS policy.

| Model | Key relations | RLS-sensitive |
|---|---|---|
| `Professional` | root entity | no |
| `ProfessionalPreference` | 1-1 Professional | no |
| `Tier` | has many Plans | no |
| `Plan` | belongs to Tier | no |
| `Subscription` | 1-1 Professional → Plan | no |
| `Patient` | belongs to Professional | **yes** |
| `Appointment` | belongs to Professional + Patient | **yes** |
| `ClinicalNote` | belongs to Professional + Patient; content encrypted | **yes** |
| `FinancialRecord` | belongs to Professional + Patient + Appointment | **yes** |
| `ReferralCode` | 1-1 Professional | no |
| `Referral` | referrer → referred via code | no |
| `SignupLog` | audit on registration | no |
| `AuditLog` | platform-wide audit trail | no |

---

## 5. MVP Definition and Phases

The implementation is broken into three MVPs. Each MVP must pass its mandatory test gates before the next begins. Timelines are calibrated for a Claude AI agent working in focused sessions (~2–4 hours each), with no ambiguity blockers.

### Timeline Key

| Notation | Meaning |
|---|---|
| D+0 | Session 1 start (baseline) |
| +Nh | Estimated AI session hours from D+0 |
| Gate | Blocking test suite that must pass before the next phase |

---

## MVP 0 — Foundation (D+0, ~6h total)

**Goal:** Runnable API skeleton with full infrastructure wiring. No business features. All subsequent MVPs build on this.

### M0-1: Project bootstrap (~1h)

- Initialize NestJS app in `src/`
- Configure `main.ts`: global `ZodValidationPipe`, `AppExceptionFilter`, `CookieParser`, Pino logger, Helmet, CORS
- Wire `ConfigModule` with env validation (`zod` schema for all vars in `.env.example`; fail hard on missing required vars — no silent production defaults)
- Add `HealthModule` with `GET /health` returning `{ status: "ok", timestamp }`

### M0-2: Database and RLS infrastructure (~2h)

- Configure `PrismaModule` with two connections: `DATABASE_URL` (app role, RLS enforced) and `DATABASE_MIGRATION_URL` (migrate role, BYPASSRLS — migrations only, never injected into business code)
- Implement `RlsContextMiddleware`: wraps every authenticated request in `prisma.$transaction`, executes `SET LOCAL app.current_professional_id = ?` before handing off to the route
- Write PostgreSQL init migration that creates RLS policies on `patients`, `appointments`, `clinical_notes`, `financial_records` using `current_setting('app.current_professional_id')::uuid`
- Composite indexes: every sensitive table must have `(professional_id, <primary_sort_column>)` index

### M0-3: Exception and audit infrastructure (~1h)

- Implement `AppException` base class and subclasses: `NotFoundAppException`, `UnauthorizedAppException`, `ForbiddenAppException`, `ValidationAppException`, `ConflictAppException`
- Implement `AuditLogRepository` with `record(action, resourceType, resourceId?, professionalId?, metadata?)` — writes to `audit_logs` table
- `AppExceptionFilter` must call `AuditLogRepository.record('RLS_VIOLATION', ...)` whenever a cross-tenant 404 is triggered

### M0-4: Common decorators and guards scaffold (~1h)

- `@CurrentProfessional()` decorator — extracts `professional_id` from JWT payload
- `JwtAuthGuard` — validates httpOnly cookie; throws `UnauthorizedAppException` on failure
- `FeatureGuard` — reads `@RequiresFeature(key)` metadata; throws `ForbiddenAppException` if tier lacks the feature key
- `@RequiresFeature(key: string)` decorator

### M0-5: Logging interceptor (~1h)

- `LoggingInterceptor`: logs method, path, status, duration, `X-Request-Id`
- Must **not** log request or response body for paths matching `/patients`, `/clinical-notes`, `/appointments`
- Sets `X-Request-Id` response header; propagates through Pino child logger

**M0 Gate — must pass before MVP 1:**
- `GET /health` returns 200
- `ConfigModule` throws on missing `DATABASE_URL`, `JWT_SECRET`, `KMS_KEY_ARN`
- RLS policy migration runs cleanly (`prisma migrate dev`)
- `AuditLog` is written when a cross-tenant 404 is triggered (integration test with two DB roles)

---

## MVP 1 — Core Platform (D+6h, ~14h total)

**Goal:** Professionals can register, log in, manage patients, and book appointments. This is the shippable beta baseline.

### M1-1: Auth module (~3h)

**Routes:**
```
POST   /api/auth/register      — create Professional + Subscription(beta) + ReferralCode
POST   /api/auth/login         — validate credentials, set JWT cookie
POST   /api/auth/refresh       — rotate access token using refresh token cookie
POST   /api/auth/logout        — clear cookies
GET    /api/auth/me            — return current professional profile
```

**Details:**
- `register`: hash password with bcrypt (12 rounds); create `Subscription` with `status=beta` and `planId` pointing to the seeded "Anima Beta" plan; create `ReferralCode` (6-char uppercase alphanumeric); write `SignupLog` with IP and user-agent; if `referralCode` query param is present, create `Referral` record with `status=pending`
- `login`: return access token (15m) in `JWT_COOKIE_NAME` httpOnly cookie + refresh token (7d) in `anima_refresh` httpOnly cookie
- `refresh`: validate refresh token; rotate both cookies; invalidate old refresh token (store in Redis blocklist)
- `logout`: clear both cookies; add refresh token to Redis blocklist
- JWT payload: `{ sub: professionalId, email, type: 'access' }`
- DTOs: `RegisterProfessionalDto`, `LoginDto` — defined in `packages/shared/`

### M1-2: Professionals module (~1h)

**Routes:**
```
GET    /api/professionals/me              — profile
PATCH  /api/professionals/me             — update fullName, registroProfissional
GET    /api/professionals/me/permissions — feature key list for current tier
```

**Details:**
- `GET /me/permissions`: reads subscription → plan → tier → `features` JSON array; returns `{ features: string[] }`
- PATCH validates only `fullName` and `registroProfissional` — never email, cpf, or professionalType (immutable after registration)

### M1-3: Patients module (~3h)

**Routes:**
```
POST   /api/patients           — create patient
GET    /api/patients           — list (paginated, filterable by isActive)
GET    /api/patients/:id       — get single
PATCH  /api/patients/:id       — update
DELETE /api/patients/:id       — soft-delete (set isActive=false)
```

**Details:**
- All routes: `JwtAuthGuard` + `RlsContextMiddleware`
- List: default page size 20, max 100; `?isActive=true|false` filter; `?search=` matches `fullName` (case-insensitive ILIKE)
- `restricted` tier: if `patients.unlimited` feature is absent, cap at 30 active patients; creating a 31st returns 403 with `PATIENT_LIMIT_REACHED` error code
- No patient identifiers in URLs — UUIDs only (already enforced by Prisma's `@default(uuid())`)
- Response must never include `professional_id` — strip before returning

### M1-4: Appointments module (~4h)

**Routes:**
```
POST   /api/appointments               — create appointment
GET    /api/appointments               — list (paginated, date-range filter)
GET    /api/appointments/:id           — get single
PATCH  /api/appointments/:id          — update (reschedule, change status)
DELETE /api/appointments/:id          — cancel (set status='canceled')
GET    /api/appointments/availability  — return booked slots for a date range
```

**Details:**
- `scheduledAt` must be in the future on creation
- `durationMinutes` defaults to 50; accepted range: 15–240
- Status machine: `scheduled → completed | canceled | no_show`
- Recurrence: if `isRecurring=true`, `recurrenceRule` (RRULE string) is required; the endpoint creates the first occurrence only — a BullMQ job (`AppointmentRecurrenceQueue`) fans out future occurrences up to 90 days in advance
- Google Calendar: if `googleCalendarConnected=true` in preferences, enqueue `GoogleCalendarSyncJob` (BullMQ) — do **not** call Google API inline; the job worker is implemented in MVP 2
- Conflict detection: reject overlapping appointments for the same `professional_id` (query existing appointments in the time window before insert)
- `GET /availability`: accepts `?from=ISO&to=ISO`; returns array of occupied time slots (no patient data in response)
- `restricted` tier (`consultations.unlimited` absent): cap at 10 appointments per calendar month; 11th returns 403

### M1-5: Subscriptions module (~2h)

**Routes:**
```
GET    /api/subscriptions/me       — current plan + tier + status
POST   /api/subscriptions/upgrade  — initiate plan change (stub in MVP 1)
```

**Details:**
- `GET /me`: return `{ plan, tier, status, trialEndsAt, currentPeriodEnd, features }`
- `POST /upgrade`: in MVP 1 returns 503 with `PAYMENT_PROVIDER_DISABLED` — mandatory billing is wired in post-beta
- `PATCH /me/contribution`: update `voluntary_monthly_amount_cents` and/or `voluntary_mediation_fee_percent`; validate that values are non-negative; if `voluntary_monthly_amount_cents > 0`, trigger Asaas subscription via `AsaasPaymentProvider`; if 0, cancel any active Asaas recurring charge without error
- Seed data migration: insert Tiers (`full`, `restricted`, `blocked`) and Plans (`Anima Beta`, `Anima Pro Mensal`, `Anima Pro Early Adopter`, `Anima Free`) — `Anima Beta` tier=full, price=0, `transaction_fee_percent=null` (voluntary, not fixed)

**M1 Gate — must pass before MVP 2:**
1. **Tenant isolation test**: professional A cannot read, update, or delete professional B's patients/appointments via any route, even with a valid JWT and a known UUID.
2. **RLS test**: direct DB query with `SET LOCAL app.current_professional_id = 'A-uuid'` returns zero rows owned by B.
3. **Audit log test**: every cross-tenant 404 writes an `AuditLog` record with `action='RLS_VIOLATION'`.
4. **Tier limit test**: creating a 31st patient under `restricted` tier returns 403.
5. **Auth flow test**: register → login → refresh → logout cycle; after logout, refresh token is rejected.

---

## MVP 2 — Clinical & Integrations (D+20h, ~16h total)

**Goal:** Encrypted clinical notes, Google Calendar sync, referral rewards, and payment stub.

### M2-1: Encryption module (~3h)

- Implement `EncryptionProvider` interface (see `docs/encryption.md`)
- `LocalStackKmsProvider`: calls LocalStack KMS at `KMS_ENDPOINT`; generates DEK per note (AES-256-GCM); encrypts DEK with KEK via KMS `Encrypt` API; stores `{ ciphertext, encryptedDek, iv, algorithm }`
- `AwsKmsProvider`: same logic but targets real AWS KMS (`sa-east-1`)
- `EncryptionModule` exports the correct provider based on `KMS_PROVIDER` env var
- Decryption must never surface plaintext outside the repository layer — the service layer receives plaintext strings only as return values from repository methods, never stores them

### M2-2: Clinical notes module (~3h)

**Routes (all require `JwtAuthGuard` + `FeatureGuard` + `@RequiresFeature('prontuario.access')`):**
```
POST   /api/clinical-notes             — create note for a patient
GET    /api/clinical-notes             — list notes (by patientId, paginated)
GET    /api/clinical-notes/:id         — get single note (decrypted)
PATCH  /api/clinical-notes/:id         — update note content (re-encrypt)
DELETE /api/clinical-notes/:id         — delete note
```

**Details:**
- `POST`/`PATCH`: `ClinicalNoteRepository.save()` calls `EncryptionProvider.encrypt(content)` before writing; stores `content=ciphertext` and `encryptedDek`
- `GET /:id`: `ClinicalNoteRepository.findById()` calls `EncryptionProvider.decrypt()` and returns plaintext to service — plaintext must not appear in any log, trace, or error message
- List endpoint: returns metadata only (`id`, `patientId`, `createdAt`, `updatedAt`) — no content field
- Feature flag `FEATURE_CLINICAL_NOTES=false` disables all routes at startup (NestJS conditional module registration)

### M2-3: Google Calendar integration (~4h)

**Routes:**
```
GET    /api/auth/google                  — initiate OAuth2 flow
GET    /api/auth/google/callback         — exchange code, store refresh token
DELETE /api/professionals/me/google-calendar — disconnect
```

**BullMQ workers:**
- `GoogleCalendarSyncWorker`: processes `GoogleCalendarSyncJob`; creates/updates/deletes event in professional's Google Calendar; event title must never include patient name — use opaque label (e.g., "Consulta"); stores `googleEventId` on appointment
- `AppointmentRecurrenceWorker`: processes `AppointmentRecurrenceQueue`; expands RRULE up to 90 days; creates child appointment records; enqueues `GoogleCalendarSyncJob` for each if calendar is connected
- Retry policy: exponential back-off, 3 retries, then dead-letter queue
- `blockOnExternalEvents`: if `ProfessionalPreference.blockOnExternalEvents=true`, the `GoogleCalendarSyncWorker` also reads the professional's calendar for the day and blocks conflicting slots in `GET /appointments/availability`

### M2-4: Referrals module (~2h)

**Routes:**
```
GET    /api/referrals/my-code          — return own referral code + stats
GET    /api/referrals                  — list referrals made (paginated)
POST   /api/referrals/qualify/:id      — admin-only, mark referral as qualified
```

**Details:**
- When a new professional registers with a valid referral code, a `Referral` record is created with `status=pending`
- `qualify`: transitions to `qualified`; in MVP 2 this triggers a stub reward (log only); full Asaas credit in MVP 3
- `expired`: BullMQ cron job marks referrals `pending` for more than 30 days as `expired`

### M2-5: Payments module — stub (~2h)

**Routes:**
```
POST   /api/payments/checkout          — initiate subscription payment
GET    /api/payments/status            — current payment status
POST   /api/webhooks/asaas             — Asaas webhook handler (HMAC-verified)
```

**Details:**
- `AsaasPaymentProvider` is active in MVP for voluntary contributions (when `ASAAS_MODE=sandbox|production`). Called only when `voluntary_monthly_amount_cents > 0` or `voluntary_mediation_fee_percent > 0`.
- `DisabledPaymentProvider` is used only for local dev without Asaas configured (`ASAAS_MODE=disabled`); all methods return `{ status: 'disabled' }` and log a warning.
- Webhook handler must verify `asaas-access-token` header in all modes.
- Feature flag `FEATURE_ASAAS_BILLING=false` prevents any real charge even if `ASAAS_MODE=sandbox`.
- Provider selection is via `ASAAS_MODE` env; the interface is `PaymentProvider` — never call Asaas SDK directly from the service.

### M2-6: Financial records module (~2h)

**Routes:**
```
POST   /api/financial-records          — create record (linked to appointment)
GET    /api/financial-records          — list (by patientId or status, paginated)
PATCH  /api/financial-records/:id      — mark paid / no-show
GET    /api/financial-records/summary  — aggregate by status and month (full tier only: reports.full_history)
```

**Details:**
- On appointment `status → completed`, auto-create `FinancialRecord` with `status=pending` if one does not already exist (triggered by the appointment PATCH handler)
- `is_no_show=true`: status stays `pending` but a flag is set; no automatic charge
- `reports.full_history` feature gate: `GET /summary` requires this feature key; `restricted` tier gets 403

**M2 Gate — must pass before MVP 3:**
1. **Encryption test**: `clinical_notes.content` column in DB contains ciphertext (no readable text); `EncryptionProvider.decrypt()` recovers the original string.
2. **Encryption boundary test**: decrypted content does not appear in any Pino log output during create/read operations.
3. **Feature flag test**: `FEATURE_CLINICAL_NOTES=false` causes all `/clinical-notes` routes to return 404.
4. **Tier feature test**: `GET /clinical-notes/:id` with a `restricted` tier JWT returns 403.
5. **Google Calendar isolation test**: `googleEventId` stored on appointment never contains patient name or PHI.
6. **BullMQ retry test**: a failing `GoogleCalendarSyncJob` is retried 3 times then moved to DLQ.

---

## MVP 3 — Growth & Hardening (D+36h, ~12h total)

**Goal:** Production-ready: live payments, full referral rewards, observability, and all blocking test gates green.

### M3-1: Asaas payment integration (~4h)

- Replace `DisabledPaymentProvider` with `AsaasPaymentProvider` (active when `ASAAS_MODE=sandbox|production`)
- `POST /payments/checkout`: create Asaas customer + subscription; store `asaas_subscription_id` on `Subscription`
- Webhook handler: verify HMAC; on `PAYMENT_CONFIRMED` → set `Subscription.status=active`, `currentPeriodEnd`; on `PAYMENT_OVERDUE` → set `status=past_due`; on `SUBSCRIPTION_CANCELED` → set `status=canceled`
- Delinquency flow: BullMQ cron checks `past_due` subscriptions; after 7 days transitions tier to `blocked`; after 30 days transitions to `expired`
- `blocked` tier: all routes except `GET /subscriptions/me` and `POST /payments/checkout` return 403 with `ACCOUNT_BLOCKED` error

### M3-2: Referral reward fulfillment (~2h)

- On `Referral.status → qualified`: call `PaymentProvider.applyCreditNote(referrerId, amount)` — in sandbox credits 1 month free; in production triggers Asaas credit note
- Admin endpoint `POST /referrals/qualify/:id` requires a separate `ADMIN_API_KEY` header (not tied to a professional JWT); validate in a dedicated `AdminGuard`

### M3-3: Observability and hardening (~3h)

- Sentry integration: `@sentry/nestjs`; capture unhandled exceptions; attach `professionalId` as user context (never patient data)
- `GET /metrics`: Prometheus-compatible endpoint (guarded by `METRICS_API_KEY`) — expose: request rate, error rate, RLS violation count, BullMQ queue depth, DB pool usage
- Rate limiting: `@nestjs/throttler` on auth routes — 10 requests/minute per IP on `POST /auth/login` and `POST /auth/register`
- Request size limit: 100 KB on all routes; 10 KB on `/clinical-notes`

### M3-4: Full test suite completion (~3h)

All five blocking test categories from `CLAUDE.md §6` must have integration tests:

| Test | Scope | Tool |
|---|---|---|
| Tenant isolation | API layer — PSI A JWT cannot return PSI B data | Supertest + real DB |
| RLS | DB layer — direct Prisma query with PSI A context returns zero PSI B rows | Prisma + real DB |
| Audit log | `AuditLog` row written on each cross-tenant 404 | Supertest + DB assertion |
| Encryption | `clinical_notes.content` is ciphertext in DB; `EncryptionProvider.decrypt` recovers value | Prisma + LocalStack KMS |
| Tier authorization | Feature-gated endpoints return 403 for `restricted` JWT | Supertest |

Test environment requirements:
- Use the devcontainer (Docker Compose) — real PostgreSQL and real LocalStack; no mocks for DB or KMS
- Seed helper: `createTestProfessional(tier)` — creates professional, subscription, and JWT in one call
- Each test cleans its own data with `afterEach` (delete by `professional_id`)

---

## 6. Endpoint Inventory

Complete list of all routes across all MVPs.

```
# Auth
POST   /api/auth/register
POST   /api/auth/login
POST   /api/auth/refresh
POST   /api/auth/logout
GET    /api/auth/me
GET    /api/auth/google
GET    /api/auth/google/callback

# Professionals
GET    /api/professionals/me
PATCH  /api/professionals/me
GET    /api/professionals/me/permissions
DELETE /api/professionals/me/google-calendar

# Patients
POST   /api/patients
GET    /api/patients
GET    /api/patients/:id
PATCH  /api/patients/:id
DELETE /api/patients/:id

# Appointments
POST   /api/appointments
GET    /api/appointments
GET    /api/appointments/:id
PATCH  /api/appointments/:id
DELETE /api/appointments/:id
GET    /api/appointments/availability

# Clinical Notes (feature-gated)
POST   /api/clinical-notes
GET    /api/clinical-notes
GET    /api/clinical-notes/:id
PATCH  /api/clinical-notes/:id
DELETE /api/clinical-notes/:id

# Financial Records
POST   /api/financial-records
GET    /api/financial-records
PATCH  /api/financial-records/:id
GET    /api/financial-records/summary

# Subscriptions
GET    /api/subscriptions/me
POST   /api/subscriptions/upgrade

# Referrals
GET    /api/referrals/my-code
GET    /api/referrals
POST   /api/referrals/qualify/:id

# Payments
POST   /api/payments/checkout
GET    /api/payments/status
POST   /api/webhooks/asaas

# Ops
GET    /health
GET    /metrics
```

---

## 7. Module Implementation Checklist

For each module, an implementation is complete when all of the following are true:

- [ ] Controller exists, delegates to service, has no business logic
- [ ] Service holds all logic, uses only repositories (no direct Prisma)
- [ ] Repository sets RLS context before every sensitive query
- [ ] DTOs are Zod schemas in `packages/shared/` — no inline type definitions
- [ ] All errors thrown as `AppException` subclasses
- [ ] No `professional_id` accepted from body or query params
- [ ] Response body never includes `professional_id`
- [ ] Routes that return cross-tenant 404 trigger an `AuditLog` write
- [ ] Unit tests for service logic (mock repositories)
- [ ] Integration test for the blocking gate conditions of that MVP

---

## 8. AI Session Execution Guidelines

These rules help Claude work effectively without blocking on ambiguity.

### Before starting any session
1. Read `CLAUDE.md` (project root) and this PRD to load current constraints
2. Check `prisma/schema.prisma` — the schema is authoritative for field names; do not rename columns
3. Check `packages/shared/src/schemas/` for existing Zod DTOs before creating new ones

### Decision rules (no need to ask the user)
- When a route is not in this PRD, do not create it
- When a field name is ambiguous, use the Prisma schema spelling (`camelCase` in TypeScript, `snake_case` in DB via `@map`)
- When a business rule conflicts with a constraint (C1–C11), the constraint wins
- When an external service (Asaas, Google) is unavailable in dev, return a stub response — never block the test suite on external connectivity
- When uncertain about tier/feature behavior, read `docs/subscriptions-tiers.md` before guessing

### Scope discipline
- Implement exactly what the current MVP specifies — do not add future-MVP features speculatively
- Do not refactor code outside the module being implemented unless a constraint (C1–C11) requires it
- Do not add OpenAPI decorators, Swagger setup, or API docs unless explicitly listed

### Test discipline
- Use the real Docker Compose DB — never mock `PrismaClient` for integration tests
- Each test must set up its own data and tear it down; never depend on seed state
- RLS tests must issue queries as the `anima_app` role, not `anima_migrate`

---

## 9. Definition of Done

A phase is **done** when:
1. All routes in the phase are implemented and return correct HTTP status codes
2. All Gate tests for the phase pass (`pnpm test:integration`)
3. `pnpm build` produces no TypeScript errors
4. ESLint reports no errors
5. No constraint C1–C11 is violated (manual review checklist in §7)

The API is **production-ready** when:
1. MVP 0, 1, 2, and 3 are all Done
2. All five blocking test categories from `CLAUDE.md §6` have passing integration tests
3. `ASAAS_MODE=production` and `KMS_PROVIDER=aws` configs are validated in staging
4. Sentry captures at least one test error in staging before prod deploy
5. Rate limiting on auth routes verified with a load test

---

## 10. Out of Scope (for this PRD)

- Mobile app / native clients
- Admin dashboard UI
- Patient-facing portal or patient accounts
- Multi-professional practices / clinic accounts
- WhatsApp / telehealth integrations
- Document/file attachments on clinical notes
- Full-text search on clinical notes (architecturally impossible — see `docs/encryption.md`)
- FHIR / HL7 compliance
