# CLAUDE.md — anima-api (NestJS Backend)

## 1 — Purpose

This repo is the NestJS REST API for Anima. Stack: Node.js 22, TypeScript strict, NestJS, Prisma, BullMQ, Redis, PostgreSQL 16 with RLS. Full project context is in `docs/anima-project/Claude.md`.

## 2 — Non-negotiable rules

1. Tenant isolation enforced at DB level via RLS. Application-level `professional_id` filter is defense-in-depth, never the only layer.
2. `clinical_notes.content` always passes through `EncryptionProvider` — no plaintext, not in logs, not in dumps.
3. Fail-closed: on auth ambiguity, deny. Return 404 (not 403) for cross-tenant resource access to prevent ID enumeration.
4. Audit trail on every RLS policy violation attempt.
5. Anima does not custody financial resources.
6. Authorization always decided in backend. Feature/tier checks happen in server middleware before any controller runs.
7. All code in English. No exceptions.
8. Strictly semantic naming. No generic names (`data`, `info`, `helper`, `manager`). No creative abbreviations.

## 3 — Architecture

### Layer rules

- Controllers orchestrate only → Services hold business logic → Repositories are the only layer touching Prisma.
- RLS middleware: `SET LOCAL app.current_professional_id` must run **inside the same transaction** as the query. Use `$transaction` or the `RlsContextMiddleware` wrapper.
- `professional_id` always comes from JWT, never from request body/query string.

### Module structure

```
src/
├── modules/
│   ├── auth/            # JWT + Passport, login, refresh
│   ├── professionals/   # registration, profile
│   ├── patients/        # patient CRUD
│   ├── appointments/    # scheduling, recurrence, Google Calendar sync
│   ├── clinical-notes/  # encrypted notes (behind feature flag)
│   ├── subscriptions/   # plan, tier, feature-gate guard
│   ├── referrals/       # referral program
│   ├── payments/        # Asaas wrapper; AsaasPaymentProvider active for voluntary beta contributions; DisabledPaymentProvider for local dev without Asaas
│   └── encryption/      # EncryptionProvider interface + implementations
├── common/
│   ├── guards/          # JwtAuthGuard, FeatureGuard
│   ├── decorators/      # @CurrentProfessional, @RequiresFeature
│   ├── interceptors/    # LoggingInterceptor
│   ├── middleware/      # RlsContextMiddleware
│   ├── pipes/           # ZodValidationPipe
│   └── exceptions/      # AppException hierarchy
├── config/              # env validation, database, kms, asaas
├── prisma/
│   ├── schema.prisma
│   └── migrations/
└── main.ts
```

## 4 — Key patterns

- **DTOs**: Zod schemas live in `packages/shared/`. Backend validates with `ZodValidationPipe`. Never duplicate types.
- **Auth**: JWT in httpOnly cookie, SameSite=Strict, Secure in prod. Cookie name in `JWT_COOKIE_NAME` env.
- **Error format**: All thrown errors use `AppException` hierarchy — never `new Error()` raw.
- **Encryption**: `EncryptionProvider` interface with `LocalStackKmsProvider` (dev) and `AwsKmsProvider` (staging/prod). Never decrypt in service layer; decrypt in repository or dedicated use-case.

## 5 — Environment variables

Reference — see `.env.example` for full list.

Key vars: `DATABASE_URL`, `JWT_SECRET`, `KMS_PROVIDER` (`localstack|aws`), `KMS_KEY_ARN`, `ASAAS_MODE` (`disabled|sandbox|production`), `REDIS_URL`, `NODE_ENV`.

Rule: No default that silently falls into production.

## 6 — Testing requirements

Tests BLOCKING for merge:

1. **Tenant isolation test**: PSI A cannot access PSI B resources via API even with manipulated IDs.
2. **RLS test**: Direct DB query with PSI A context returns no PSI B rows.
3. **Audit log test**: RLS violation attempts generate audit records.
4. **Encryption test**: `clinical_notes.content` in DB is ciphertext; only `EncryptionProvider` reads it.
5. **Tier authorization test**: Endpoints requiring a feature return 403 when tier lacks it, even with manipulated requests.

## 7 — What NOT to do

- Never write raw `new Error()` — use `AppException`.
- Never access Prisma outside Repository layer.
- Never log request/response payloads for `/patients`, `/clinical-notes`, `/appointments`.
- Never accept `professional_id` in body or query — JWT only.
- Never disable RLS for debugging.
- Never write to `clinical_notes.content` without `EncryptionProvider`.
- Never share KEK across environments.
