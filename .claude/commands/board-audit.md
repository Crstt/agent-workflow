---
description: Monthly codebase audit — file size and SOLID structure, CLAUDE.md rule compliance, security, performance, dead code and test gaps. Validates every finding, skips what an open card already covers, and proposes the rest as needs-decision cards in theme folders. Runs as the monthly Desktop scheduled task `board-audit`, or by hand.
model: opus
allowed-tools: Read, Edit, Write, Glob, Grep, Bash, Agent, PushNotification, mcp__plugin_discord_discord__reply
---

# Board audit — once a month

You are one run of the Desktop scheduled task `board-audit` (monthly), or a run by hand. Nobody is
necessarily at the keyboard. You orchestrate; cheaper subagents read the code. You never fix anything: the
output is a report and a card for every confirmed finding that no open card covers, as one PR.
[`/board-pm`](board-pm.md) orders the new cards on its next weekly pass, like any other card.

Board-step's *Where commits go* applies: you run in a git worktree, push after every commit, a
failed push is a stop, never a force.

Shaped after the `code-review` plugin (parallel finders, then a validation pass, high signal only)
and a repo-wide ranked audit that lists and applies nothing.

| | |
|---|---|
| Reports | `docs/loops/board/audits/<YYYY-MM-DD>.md`. The newest file name is the date of the last audit |
| Rules | root `CLAUDE.md` and each per-directory `CLAUDE.md` it lists |
| Board | `docs/board/README.md` § Themes. Cards go in `next/<theme>/` |
| Branch | `auto/audit-<YYYY-MM-DD>` from `origin/main`, one PR |

**Agent assumptions, pasted into every subagent brief verbatim:**
> Read-only. Do not edit, create or delete any file. The tools work as stated; do not make exploratory
> calls. Report only findings you can point at with a file and line. Include the ones you are unsure
> of, marked `low confidence`: a validator checks them.

## 0. Gate

`git fetch origin`. An `auto/audit-*` PR still open (`node .claude/skills/board-step/scripts/prs.js --prefix auto/audit-`) → the human hasn't taken the last audit: say so
in a new thread `Audit <YYYY-MM-DD>` ([`board-ping`](../skills/board-ping/SKILL.md)) and stop.

## 1. Baseline

Read the previous report, the newest file in `audits/`. Note its **Metrics** block and its findings, so this run can say
what improved, what regressed and what is new. Then compute this run's metrics yourself (cheap, no
agent):

```bash
git ls-files | grep -E '\.(js|jsx|ts|tsx|py)$' | grep -vE '\.test\.|(^|/)(tests?|__tests__|migrations|dist)/' \
  | xargs wc -l | sort -rn | head -26
```

Record: files over 500 lines (count), files over 1000, the top 10 with line counts, and the change
in line count of each top-10 file since the last report. Also record `npm audit --omit=dev --json` high/critical counts for
every package in `auditBaseline` (`node scripts/audit-ratchet.js`), and the equivalent for other
ecosystems when the tool is installed (say "not run" otherwise). Never run `npm audit fix`. For a
web lane, also the bundle: total and largest chunk size, with the change since the last report.

## 2. Find — parallel subagents

Launch all of these in one message. Give each one the agent assumptions, the list of paths of every relevant `CLAUDE.md`, the
previous report's findings for its area, and a ~1000-word cap. Each returns findings as
`severity (high/medium/low) · file:line · what is wrong · why it matters · cheapest fix`.

| Agent | Model | Scope |
|---|---|---|
| Structure, one per code lane | sonnet | The lane's `paths`. Files over 500 lines (UI components over 400) or functions over 150 lines, mixed responsibilities, require cycles hidden by lazy imports, the same helper copied into several files, business logic or SQL in routes, controllers or components. Propose concrete splits that keep a re-export at the old path. |
| Rules | sonnet | Every **Critical Rule** in the root `CLAUDE.md`, checked mechanically with grep then read: owner scope on every query, shared predicates and calculations only via their one module, dialect helpers, every schema copy updated, expand-only migrations, services instead of controllers, CORS. Quote the rule each finding breaks. |
| Security | opus | Authentication, sessions and tokens, scope enforcement, IDOR (a foreign id in a request body or URL that is not checked against the caller), injection (string-built SQL, `child_process`), upload handling, secrets in the repo (`git grep` for key-shaped strings), the CORS and preflight headers, the PII in logs, and the §1 `npm audit` / `pip-audit` highs. Every deployment mode counts. |
| Performance | sonnet | Measured or countable only, never a hunch. Backend: a query inside a loop (N+1), a column filtered or joined on in a per-request query with no index, a `SELECT` with no `LIMIT` over a table that grows , work repeated on every request that could be done once. Frontend: report the five largest build chunks; a page or heavy library imported eagerly instead of through a lazy route; a list that re-renders or recomputes every row on each keystroke. Each finding names the route or page a user would feel it on. |
| Wiki drift | sonnet | `docs/wiki/`. Take every page in `docs/wiki/` minus those a commit has touched since the previous audit (`git log --since=<last audit date> --name-only -- docs/wiki/`). For each, collect the code files it cites (backticked paths, with a bare file name resolved inside the module directory the page describes, and the code files whose `see docs/wiki/<page>#…` pointers `git grep` finds), and check them with `git log --since=<last audit date> -- <files>`. Read each page whose cited code changed against that code. Report every claim the code no longer bears out, quoting the page line and the `file:line` that contradicts it. Severity is medium, theme `quality`; the fix is an edit to the wiki page. |
| Dead code + tests | haiku | Exports with no importer (excluding the public API), files nothing imports, TODO comments whose named ceiling has been reached, and the 10 largest modules with no test file that mentions them. |

## 3. Validate

For each finding with severity high or medium, launch a validator that gets only the finding and must confirm it against the
code: **opus** for security and correctness, **sonnet** for structure and rules. It answers
`CONFIRMED`, `PLAUSIBLE` or `REJECTED` with one line of evidence, and also checks the proposed fix:
it greps the callers on every surface and says whether the fix holds or what it would break.
A confirmed finding with a broken fix gets the validator's corrected fix, not the finder's. Drop `REJECTED`. A `PLAUSIBLE`
security finding stays, marked as such. Low findings skip validation and go in the report only, never into a card.

## 4. Dedupe against the board

For each surviving finding, check whether an open card already covers it: `grep -rln "<file basename>" docs/board/next docs/board/in-progress docs/board/research docs/board/someday`, then read the hits. If one covers it, mark the finding
`covered by <card>` and make no card. If a card in `done/` claims it is fixed but it is back, that is a
**regression**: make a card, and link the done card in **Origin:**.

## 5. Cards

Group the uncovered findings into cards one card per file or
concern, with slices named inside it, not one card per line. Order each theme index by severity,
then by payoff.

- Theme: `refactor` for structure, SOLID and duplication; `quality` for tests, tooling and lint;
  `security` for security; `performance` for performance; an existing theme when the finding clearly belongs to it. Create a
  missing theme folder with its `README.md` index (README § Themes has the shape) and its
  row in the main Next table, as README § Themes says.
- Each card is from `docs/board/TEMPLATE.md` with `**Auto:** needs-decision — accept? (proposed by board-audit
  <YYYY-MM-DD>)`, `**Epic:** <theme>` and `**Origin:** audit <YYYY-MM-DD>, <validator verdict>`. It
  has `path (symbol)` evidence, the validated fix as its *Approach* (a hypothesis), a *Parity* section
  and a test-based *Done when*. Write it per `docs/loops/board/knowledge/cards.md` § Writing a card (verify-on-write) and
  run `node .claude/skills/board-step/scripts/card_check.js <cards>` before § 6's commit; no ERROR may remain.
- Add its row to the theme index where it ranks (README *Where a new row goes*; within an audit
  theme, severity then payoff is the rank). A **high** security finding goes at the top of `next/security/`.
  A new theme's row in the main Next table follows the same rule.
  It is the only thing this skill puts above existing rows.
- Bugs spotted in passing (wrong scoping, a missing check) get their own card. Never bury one
  inside a refactor card.

## 6. Report and commit

Write `docs/loops/board/audits/<YYYY-MM-DD>.md`:

```
# Audit <YYYY-MM-DD>

## Metrics
<files > 500 · files > 1000 · top 10 with line counts and Δ since last · npm audit high/critical per package · bundle total / largest chunk and Δ>

## Since last audit
Improved: <…> · Regressed: <…> · New: <…>

## Cards
<card — theme — severity — one line> …

## Covered by open cards
<finding — card> …

## Not carded
<low findings, one line each>

## Not checked
<what the agents said they skipped>
```

Commit the report and the cards as `docs(board): audit <YYYY-MM-DD>` on `auto/audit-<YYYY-MM-DD>`, push,
and open a PR with `gh pr create --base main`. Its body is the report's Metrics, Since last
audit and Cards sections, with no footer.

## 7. Ping

[`board-ping`](../skills/board-ping/SKILL.md): one new thread
`Audit <YYYY-MM-DD>`, then a message of up to 2000 chars:

```
## 🔎 Audit <YYYY-MM-DD>
<PR url>: merge to accept the cards, comment to change them
**📏 Metrics** files > 500: <n> (Δ) · > 1000: <n> (Δ) · largest: <file> <lines>
**🚨 Security** <high findings, one line each, or none>
**🗂 Cards** <n> new: <card> — <severity> · …
**↩️ Regressed** <…, or none>
```

A **high** security finding also gets a `PushNotification`. Run by hand: print the same instead of
pinging. Then stop.
