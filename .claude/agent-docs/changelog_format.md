# CHANGELOG Format Specification

The `CHANGELOG_<slug>.md` file is the audit trail of the ralph loop's work. It must serve two audiences:

1. **Humans auditing the work** — clear language, scannable structure
2. **AI agents picking up context later** — parseable structure, complete information

## File header

The file starts with:

```markdown
# Changelog: <PRD goal in one line>

PRD slug: <slug>
Iteration: v<N>
Started: <YYYY-MM-DD>
```

## Entry format

Each feature attempt produces one entry, appended in chronological order:

```markdown
### [F<id>] <description> — <YYYY-MM-DD>
**Status:** passed | blocked | partial
**Files changed:** path/one.ext, path/two.ext
**Summary:** 2-3 sentences in plain language describing what was done and why.
**Verification:** what you ran (command, manual steps) and what it returned.
**Notes:** assumptions, deferred work, surprising behavior, suggestions for future PRDs.
```

## Field rules

- **Status** — exactly one of three values:
  - `passed` — feature works end-to-end, `how_to_test` succeeded
  - `partial` — some steps done, but verification didn't fully pass (explain in Notes)
  - `blocked` — couldn't proceed (explain blocker in Notes)
- **Files changed** — comma-separated paths relative to repo root. If empty (e.g. blocked before any edit), write `none`.
- **Summary** — plain prose, 2-3 sentences. Avoid jargon when possible. Should answer "what did you actually do?"
- **Verification** — concrete. Bad: "ran tests, they passed". Good: "ran `npm test src/auth/`, 12 tests passed, 0 failed".
- **Notes** — optional but encouraged. This is where the next iteration's PRD gets its raw material. Surface assumptions, edge cases not covered, hacks, anything an outside auditor would want to know.

## Examples

### Good entry

```markdown
### [F2] Sidebar shows conversation list with active highlight — 2025-03-14
**Status:** passed
**Files changed:** src/components/Sidebar.tsx, src/components/Sidebar.module.css, src/selectors/conversations.ts
**Summary:** Implemented ConversationList component rendering conversations sorted by updatedAt desc. Active conversation receives `.active` class with background highlight and bold text.
**Verification:** Manually created 3 conversations, verified ordering after sending message in oldest. Ran `npm test src/components/Sidebar.test.tsx` — 8 tests passed.
**Notes:** Used CSS modules for styling to match existing pattern in /components. Did NOT add keyboard navigation (arrow keys) since not in PRD — flagging for future iteration.
```

### Good blocked entry

```markdown
### [F3] Conversations persist across page reloads — 2025-03-14
**Status:** blocked
**Files changed:** none
**Summary:** Could not implement localStorage middleware because the project uses Redux Toolkit and existing middleware setup conflicts with the persistence library suggested by the steps.
**Verification:** N/A — blocked before implementation.
**Notes:** Two reasonable paths forward: (a) use redux-persist with custom transforms, (b) write a thin custom middleware. PRD doesn't specify. Need clarification from product owner before unblocking.
```

### Bad entry (anti-pattern)

```markdown
### F1 Done
Status: ok
Did the thing.
```

This is bad because: no date, no files listed, no verification evidence, no status from the allowed values, no notes. An AI reading this gets nothing useful.
