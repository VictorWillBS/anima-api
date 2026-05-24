# Database & Row Level Security

## RLS Design

Every table with patient data has a `professional_id NOT NULL` column. RLS policies
filter rows at the PostgreSQL level based on the session variable:

```sql
-- Example policy (applied to all sensitive tables)
CREATE POLICY tenant_isolation ON patients
  USING (professional_id = current_setting('app.current_professional_id')::uuid);
```

The application role (`anima_app`) never has `BYPASSRLS`. The migration role
(`anima_migrate`) does, but it is only used by Prisma migrate, never at runtime.

## Index Convention

All composite indexes start with `professional_id` to work with RLS efficiently:

```sql
CREATE INDEX ON appointments (professional_id, scheduled_at);
CREATE INDEX ON patients (professional_id, is_active);
```

## Prisma RLS Middleware

Since Prisma uses a connection pool, `SET LOCAL` context must be set inside the
**same database transaction** as the query. The `RlsContextMiddleware` wraps each
authenticated request in a `$transaction` and sets the context before any query runs.

Never call `prisma.patient.findMany()` outside a transaction with proper RLS context.

## Connection Strings

- `DATABASE_URL`: points to `anima_app` role (RLS enforced, used by the app at runtime)
- `DATABASE_MIGRATION_URL`: points to `anima_migrate` role (BYPASSRLS, migrations only)

## Environments

| Environment | Instance | Notes |
|---|---|---|
| Dev | Docker (local) | Single instance, synthetic data only |
| Staging | RDS Single-AZ | Separate AWS account, separate KEK |
| Production | RDS Multi-AZ | Separate AWS account, Multi-AZ for HA |

Real patient data never touches dev or staging — no prod dumps, even encrypted.
