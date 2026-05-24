# API Architecture

## Layer Responsibilities

| Layer | Files | Rule |
|---|---|---|
| Controller | `*.controller.ts` | Orchestrate only: receive request → validate input → call service → return response. No business logic. |
| Service | `*.service.ts` | All business logic. No direct Prisma access — use repositories. |
| Repository | `*.repository.ts` | Only layer that touches Prisma. Must set RLS context before any sensitive query. |
| DTO | `packages/shared/src/schemas/` | Zod schemas shared with frontend. Validated by `ZodValidationPipe`. |

## RLS Context Flow

Every authenticated request goes through this sequence:

1. `JwtAuthGuard` validates the cookie-based JWT.
2. `RlsContextMiddleware` opens a transaction and executes:
   ```sql
   SET LOCAL app.current_professional_id = '<id-from-jwt>';
   ```
3. Repository queries run inside that same transaction.
4. Transaction closes; connection returns to pool with no RLS context.

**Never** run a query that touches tenant-sensitive tables outside this flow.

## Encryption Flow

```
Service calls repository
  → Repository calls EncryptionProvider.encrypt(plaintext)
  → EncryptionProvider generates DEK, encrypts data
  → DEK encrypted with KEK via KMS
  → Repository stores { content: ciphertext, encrypted_dek: encryptedDek }
```

Decryption is the reverse. The plaintext value **never** leaves the repository layer.

## Auth Cookie

- Name: `JWT_COOKIE_NAME` env var.
- Flags: `httpOnly`, `SameSite=Strict`, `Secure` in production.
- Reason: Nuxt SSR needs credentials server-side; httpOnly prevents XSS exfiltration.

## Error Codes

| Scenario | HTTP Code | Reason |
|---|---|---|
| Resource belongs to another PSI | **404** | Prevents ID enumeration (ADR 003) |
| Authenticated but tier lacks feature | 403 | Known access denial |
| Invalid input | 422 | Zod validation failure |
| Auth missing or invalid | 401 | Standard unauthenticated |
