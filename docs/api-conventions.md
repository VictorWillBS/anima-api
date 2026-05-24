# API Conventions

## URL structure

```
/api/{resource}           # collection
/api/{resource}/:id       # item
/api/{resource}/:id/{sub} # sub-resource
```

- All paths in `kebab-case` English.
- Plural nouns: `/api/patients`, `/api/clinical-notes`, `/api/appointments`.
- No patient identifiers in URLs (use opaque UUIDs, never names).

## Auth

- JWT in `httpOnly` cookie. Name: `JWT_COOKIE_NAME` env var.
- `professional_id` always extracted from JWT, **never** from body or query params.
- Routes requiring auth use `JwtAuthGuard`.
- Routes requiring a tier feature additionally use `FeatureGuard` + `@RequiresFeature`.

## Response Codes

| Situation | Code |
|---|---|
| Success (read) | 200 |
| Created | 201 |
| No content | 204 |
| Zod validation error | 422 |
| Unauthenticated | 401 |
| Missing feature / tier | 403 |
| Not found **or** belongs to another tenant | **404** |
| Server error | 500 |

Using 404 for cross-tenant resources prevents ID enumeration (ADR 003).

## DTOs

DTOs are Zod schemas defined in `packages/shared/src/schemas/`. The API uses
`ZodValidationPipe` to validate incoming bodies. Never define types inline in a
controller or service file — add to `shared/` and import.

## Error Response Shape

```json
{
  "statusCode": 422,
  "error": "VALIDATION_ERROR",
  "message": "Human-readable summary",
  "details": [...]
}
```

Sensitive error details (stack traces, SQL errors, decryption failures) are logged
internally but never included in the response body.

## Logging

- Logger: Pino (JSON structured).
- Log levels: `error`, `warn`, `info`, `debug` (only `info+` in production).
- **Never** log full request/response bodies for `/patients`, `/clinical-notes`, `/appointments`.
- Correlation ID header: `X-Request-Id`, propagated through all log entries.
