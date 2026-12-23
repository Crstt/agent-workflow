# Change safety — blast radius, migrations and rollout

_Parent: [docs](README.md)_

Every change that reaches production answers one question before it merges: **if this is wrong,
who breaks, and how do we get back?** It applies to people, implementer agents and reviewers alike.

**Where this comes from.** A feature added a column, and the login query read it. Migrations were run by hand
after the merge, so from the deploy until someone ran the migration, every sign-in failed. All tests
passed, because the test database always has the full schema. Nobody had stated the deploy order in
the brief, the PR or the review.

## How a deploy should run

1. A merge to `main` starts a production build.
2. The build runs the migrations against the production database. A failed migration fails the
   build, and the previous version keeps serving.
3. The host promotes the new build. **Until then the previous code is live on the new schema.**
4. A rollback puts old code back **without** undoing migrations.
5. Installed clients (mobile, desktop, scripts) keep calling the API as they were built. You can't
   roll them back.

So at any moment the database must work with **both** the new code and the previous code, and the API
must keep answering old clients.

## Rule 1 — migrations expand, then contract

| Safe in one release (expand) | Needs two releases (contract) |
|---|---|
| New table | Drop a table or column |
| New nullable column, or NOT NULL **with a default** | Rename a table or column |
| New index (keep it cheap on large tables) | Change a column's type or nullability |
| Backfilling a new column | Rewriting or deleting existing rows |

A contract change ships in two steps. Release 1 stops the code from using the old shape, writing both
shapes if needed. Release 2, once release 1 is live and no client depends on it, drops or renames it.

`scripts/migration-check.js` enforces this. A migration that drops, renames or alters columns, or adds
NOT NULL with no default, needs a `contract-migration: <reason>` comment. One that rewrites rows needs
`data-migration: <reason>` and a backup first. The marker records a decision; it is never a way to
silence the check. It reads text, so it can miss a statement built at run time.

## Rule 2 — code tolerates the schema it may meet

- New code can rely on its own migration only because the build migrates before promotion.
- If you can't be sure of that (a script run by hand, a second service), read the new column
  defensively, or ship the migration first in its own PR.
- The API stays backward compatible with every client in use.

## Rule 3 — size the blast radius before merging

| Level | Examples | Before merge | After merge |
|---|---|---|---|
| **High**: everyone, or data | Sign-in, middleware on every request, a migration on a shared table, who can see what, figures people rely on, data rewrites, environment variables | Check the exact flow on staging; back up if data changes; say the rollback in the PR | Smoke-test production within minutes |
| **Medium**: one feature | A screen, an endpoint, a new service | Tests and a check of that feature | Check the feature on production |
| **Low**: nothing at runtime | Docs, tests, copy, isolated styles | Tests | — |

The level goes up for code on the sign-in path, anything every request touches, a migration, a change
an installed client depends on, or anything you can't roll back (data, sent email, deleted files).

List your project's High paths here: the reviewer uses this list to ask the harder questions.

- _(your paths)_

## Rule 4 — every PR says it

```markdown
## Blast radius
- Level: high | medium | low — <who breaks if it's wrong>
- Migration: none | expand (<what>) | contract/data (<what>, backup taken?)
- Order: <anything that must happen before or after the merge>
- Rollback: <how, and anything it doesn't undo>
- Verify on prod: <the exact check after deploy>
```

Briefs to implementers ask for this section. Reviewers check it against the diff, and one question
above all: does any query on a hot path read a column this PR adds?

## Rollback

- **Code:** redeploy the previous version. Safe only because migrations are expand-only.
- **Schema:** don't roll migrations back on production; ship a forward fix.
- **Data:** restore the backup taken before the data migration.
