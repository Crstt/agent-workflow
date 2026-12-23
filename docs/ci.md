# CI

_Parent: [docs](README.md)_

CI repeats, on a clean machine, the checks a run already did locally. It has two jobs: catch what only
passed because of someone's setup, and stop a red change from being merged.

## What runs

| Check | When | Fails when |
|---|---|---|
| `harness` | every PR and push to `main` | a workflow script's test fails, the board and its cards disagree, a doc link is dead, a migration breaks live code, or a [new comment](#the-comment-check) breaks the rule |
| `secrets` | every PR and push to `main` | gitleaks finds a key in the new commits |
| `audit` | weekly, and by hand | a package has more high or critical advisories than its baseline |
| `app-ok` | once you [add your app](#adding-your-app) | any lane fails |

Two of these do nothing until configured in [`loop.config.json`](wiki/loop-config.md): the migration check
needs `migrations.dir`, and the audit needs `auditBaseline`.

## Adding your app

1. Copy [`examples/ci.web-app.yml`](../examples/ci.web-app.yml) to `.github/workflows/app.yml`.
2. Keep one job per lane in your `loop.config.json`. Delete the others, from `app-ok`'s `needs` too.
3. Each job installs its packages, then runs `node scripts/gate.js <lane>`: the command people and agents run.
4. Open a PR. Once `app-ok` has run, [make it required](#making-checks-required).

What the parts are for:

- **`changes`** lets a PR that only touches `docs/` or Markdown skip the app jobs. Don't use `paths-ignore`
  instead: a required check from a workflow that never starts stays pending, and blocks the PR.
- **`app-ok`** is one stable name to require. Shard names change; this doesn't. A skipped job counts as
  passed, and a failed or cancelled one doesn't.
- **Shards.** `backend` splits its tests into three because GitHub's small machines are slow. It is the one
  lane that doesn't call `gate.js`, so keep its steps equal to the lane's `gate`. On your own runner it is one job.
- **`test:tz`** runs the suite at UTC+14, where date bugs show. Add it to the backend's `package.json`:
  `"test:tz": "TZ=Pacific/Kiritimati jest"`. No dates in your app: remove it from the matrix.
- **`timeout-minutes`** on every job. A hang otherwise holds a runner for hours.
- **A second database.** If production uses another database than your tests, add a job that runs the
  migrations and the database tests on it, as a service container. Start it with `continue-on-error: true`
  and leave it out of `app-ok` until it has been green for a while.

The example assumes Jest or Vitest, which both accept `--shard` and `--maxWorkers`; `--testTimeout` too.

## The comment check

`node scripts/comment-check.js [<base>]` applies the [comment rule](coding-rules.md#comments) to every
JavaScript, TypeScript and Python comment that is new since the base. The editing hook only sees agents'
edits; this also sees comments typed by hand or written by another tool.

- It only reports **new** comments, so an old codebase starts green.
- A comment that moved to another file in the same change is not new.
- It matches patterns: dates, history, board links, justifications and long blocks. A pointless comment it
  can't recognise is still the reviewer's to catch.

## Making checks required

By default a red check only shows on the PR; the merge button still works. Making it block needs a GitHub
ruleset, which for a **private** repo needs GitHub Pro, Team or Enterprise. Don't make the repo public to
get it if you use a self-hosted runner: [that is unsafe](ci-self-hosted-runner.md).

### With rulesets

Check names must have run once before you require them. Add `{ "context": "app-ok" }` to the
first file if you added your app, then:

```bash
gh api -X POST repos/OWNER/REPO/rulesets --input examples/ruleset-required-checks.json
gh api -X POST repos/OWNER/REPO/rulesets --input examples/ruleset-no-force-push.json
```

- **The first** requires a PR and green checks. Repository admins can bypass it, because the loops push
  `docs/` straight to `main` as you. So for you it is a strong warning, not a wall: merging on red takes a
  deliberate override. For everyone else it blocks.
- **The second** stops force-pushes and deletion of `main`, for admins too.

To check them, open a PR with a failing test: the merge button should say the checks must pass.

If you'd rather have no bypass at all, remove `bypass_actors` from the first file. The loops can then no
longer claim cards on `main`, so run them only after changing `board.js` to use another branch.

### Without rulesets

Merge from the terminal, with a command that stops on a red or pending check:

```bash
gh pr checks <n> && gh pr merge <n> --merge
```

Nothing stops the web button, so this is a habit, not a guard. `gh pr checks` also fails when a PR has no checks yet.
