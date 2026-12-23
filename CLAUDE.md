# CLAUDE.md

This repo describes how work gets done. Replace this paragraph with what your project is, its
components, and the commands to run them. Keep the file short: every agent loads it every time.

**Docs:** `docs/README.md` | **Board (all open work, bugs included):** `docs/board/README.md` |
**Loops:** `docs/how-work-gets-done.md` | **Change safety:** `docs/change-safety.md` |
**Lanes and gates:** `loop.config.json`

## Commands

```bash
node scripts/test.js            # harness tests
node scripts/gate.js <lane>     # one lane's gate; --changed for the lanes this branch touches
node scripts/comment-check.js   # the comment rule over this branch
```

## Critical rules

The reasons and the enforcement are in `docs/guardrails.md`; the detail is in `docs/coding-rules.md`.

- **Owner scope on every query.** The user or tenant id comes from the request context, never a literal.
- **One module per shared truth.** Who may see a row, who owns it, and any figure shown in two places
  are each computed in one module. Never rebuild the predicate or the sum elsewhere. When that module
  reports it can't answer, show no figure.
- **Services, not controllers.** Business logic and database access live in services.
- **Migrations are expand-only per release.** Drops, renames, type changes and row rewrites go in a
  later release with a `// contract-migration:` or `// data-migration:` marker.
- **Schema copies change together.** Every hand-kept copy of the schema has a test that compares it.
- **Every runtime PR states its blast radius:** level, migration, order, rollback, production check.
- **Small, single-purpose files.** A component past ~400 lines or a service past ~500 gets split.
  Don't grow a file that is already over: extract what you touch.
- **Comments: delete by default.** Keep license headers, behaviour forced by something outside the
  repo, directives a tool or test reads, public API docs, issue or RFC links, and one-line
  `docs/wiki/` pointers. Everything else becomes a better name, a test, a wiki page or a line in the PR.
- **Failing-first tests.** A new test fails before the change. Never delete or skip a failing test.
- **Use the established library** for parsing dates, amounts, Markdown and file formats.
- **The wiki changes in the same PR** as the behaviour it describes.
- **Ratchets only go down.** Lint warnings, audit findings and bundle size. Raising one is the human's
  call, in its own commit.
- **Secrets never enter the repo**, docs and cards included.
- **Commits follow Conventional Commits.** No AI attribution in commits or PRs.

A new rule goes here only if a mistake proved it necessary, and gets a check that enforces it if one
can be written.
