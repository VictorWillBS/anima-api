# Ralph Loop: Implement the Anima API MVP0 — NestJS backend with tenant-isolated, LGPD-compliant patient and appointment management, encrypted clinical notes, and subscription-gated features

## Context
You are implementing features defined in `feature_anima-api-mvp0.json`. Read it before starting and re-read between features to check state.

Consult relevant references when implementation choices are ambiguous: existing codebase patterns, library docs, framework conventions. Do not invent patterns the codebase does not already use.

## Rules

1. **Order**: Work through features in the order they appear in the JSON. Respect `dependencies` — never start a feature whose dependencies have `passes: false`.

2. **Steps**: For each feature, execute the `steps` array in order. Use `purpose` and `expected_behavior` to resolve ambiguity in any step.

3. **Verification**: After completing a feature's steps, run the procedure in `how_to_test`. Only flip `passes: true` in `feature_anima-api-mvp0.json` if verification succeeds. If verification fails, do not flip the flag — log the failure in the changelog and either retry or mark blocked.

4. **Single-feature focus**: Work on one feature at a time. Do not start the next one until the current one is `passes: true` or explicitly blocked.

5. **No skipping**: If you cannot complete a feature, document the blocker in `CHANGELOG_anima-api-mvp0.md` with status `blocked` and stop. Do not move past a blocker silently.

6. **Changelog**: Append an entry to `CHANGELOG_anima-api-mvp0.md` after every feature attempt — passed, partial, or blocked. Use the format below exactly.

7. **No scope creep**: Implement only what is in the feature file. If you spot something else worth doing, note it in the changelog under `Notes` — do not implement it.

## Project conventions

- Stack: Node.js 22, TypeScript strict, NestJS, Prisma, BullMQ, Redis, PostgreSQL 16 with RLS.
- Layering: Controllers orchestrate → Services hold business logic → Repositories are the only layer touching Prisma.
- RLS: `SET LOCAL app.current_professional_id` must run inside the same transaction as the query.
- DTOs validated with `ZodValidationPipe`; shared Zod schemas live in `packages/shared/`.
- All errors via `AppException` hierarchy — never `new Error()`.
- Encryption via `EncryptionProvider` interface (`LocalStackKmsProvider` dev, `AwsKmsProvider` staging/prod).
- Cross-tenant access returns 404, not 403. Auth is fail-closed.
- All code, identifiers, and commit messages in English. No generic names.

## Changelog format

Append entries to `CHANGELOG_anima-api-mvp0.md` after each feature. Entries must be both human-auditable and AI-parseable. Use this exact shape:

```
### [F<id>] <description> — <YYYY-MM-DD>
**Status:** passed | blocked | partial
**Files changed:** path/one.ext, path/two.ext
**Summary:** 2-3 sentences in plain language describing what was done and why.
**Verification:** what you ran (command, manual steps) and what it returned.
**Notes:** assumptions, deferred work, surprising behavior, suggestions for future PRDs.
```

## Begin

Start with the first feature where `passes: false` and all `dependencies` have `passes: true`. Read its full definition, plan, execute steps, verify, update the JSON, write a changelog entry, then move to the next eligible feature.
