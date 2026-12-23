---
name: board-step
description: Picks a series of 1–5 autonomous-ready cards off the board (the first eligible card plus the ones that share its component or follow it), verifies each card against main, implements them one by one on one branch, reviews the series with an Opus subagent, runs a scripted live check of the web UI, waits for CI, opens one PR and exits. The scheduler brings the next series. Use for the scheduled board loop or `/board-step <card> [card ...]`. Cards that need a human's machine belong to /board-attended.
argument-hint: "[card ...]  (omit for the scheduled pick)"
model: opus
effort: high
allowed-tools: Read, Edit, Write, Glob, Grep, Bash, PowerShell, Agent, SendMessage, AskUserQuestion, WebSearch, WebFetch, mcp__ccd_session_mgmt__get_usage, mcp__plugin_discord_discord__reply, mcp__plugin_discord_discord__fetch_messages, mcp__plugin_discord_discord__react
---

# Board step — one series per run

You are one unattended run of the Claude Code Desktop scheduled task `board-step`. Nobody is at
the keyboard, and the next run is a fresh session: everything it needs must be on disk and pushed
before you exit. Do **exactly one** series, then exit — no loop, no `ScheduleWakeup`. If a run
dies mid-series, the next fire resumes it (§ 2).

**Named cards:** `$ARGUMENTS` non-empty → the human typed `/board-step <card> [card ...]` and is
here. Read [`named.md`](named.md) before anything else; it overrides parts of this file.

**A series** is 1–5 cards one tester can try in one sitting (shared `**Component:**` and page or
flow, or an `**After:**` chain), implemented one after another on **one branch**, reviewed once,
shipped as **one PR**. "The card" below means each card of the series.

**The board is the ledger.** Column folder = status, `**Auto:**` = whether a run may take it, Next
table order = priority, a card in `in-progress/` with `**Claimed:**` = the lock. All bookkeeping
goes through `.claude/skills/board-step/scripts/board.js` — never hand-edit columns, README rows
or links.

## The division of labour

You — the Opus orchestrator — own the result: correct code for the right cards, in one PR the human
can merge. Who writes each card is your call: a subagent keeps a large diff out of your context, a
small change is quicker by hand. The reviewer never wrote the code it reviews. A subagent saying
"tests pass" is not evidence; you run them.

**Read `docs/loops/board/knowledge.md` first, every run**, then its `tools` and `cards` files.
Hand each subagent its own knowledge file by path; don't quote lines into briefs.

**Live state at launch:**

```!
git fetch origin --quiet 2>&1 || true
echo "## git status"; git status --porcelain --branch || true
echo "## journal tail"; tail -n 12 docs/loops/board/journal.md 2>/dev/null || true
```

**Agent assumptions — paste into every subagent brief, verbatim:**
> The tools and the facts in this brief work as stated; do not test tools or make exploratory calls
> to check the environment. If something the brief says turns out to be false, stop and report it
> rather than working around it.

| | |
|---|---|
| `<primary>` | the primary checkout: `dirname "$(git rev-parse --path-format=absolute --git-common-dir)"` (you run in a worktree of it) |
| Scripts | `.claude/skills/board-step/scripts/` — `select.js`, `board.js`, `card_check.js`, `live_check.mjs`, `prs.js`, `sweep_check.js`, `thread_cleanup.js`, `readme_check.js`, `blank_check.py`, `thread.js`, `notify.sh`; what each does: `docs/wiki/loop-scripts.md` |
| Config | `loop.config.json`: the lanes (components, paths, gate commands), channels, live check. `docs/wiki/loop-config.md` |
| Cards | `docs/board/<column>/[<theme>/]<card>.md`; format in `docs/board/TEMPLATE.md` |
| Journal | `docs/loops/board/journal.md` (written only by `board.js record`) |
| Work branch | chosen by `board.js claim`, ≤ `maxBranch` chars; every card of the series carries it as `**Branch:**` |

## Where commits go

- **Board state → `main`, docs only**, via `board.js` (claim, block, suggest, record). It cuts its
  own branch from `origin/main` and pushes `HEAD:main`; the README changes only there and in the
  close commit.
- **Code → the work branch + one PR.** The human merges it.

`main` is checked out in `<primary>`: never `git checkout main` or touch that ref. Push after every commit. A failed push is `blocked` (say
network, auth or moved remote) — never force, never an unattended rebase.

**Guard.** `scripts/board-step-guard.js` (a `PreToolUse` hook, unattended board sessions only)
refuses force-pushes, `reset --hard`, `stash`, `rebase`, `rm -rf`, `branch -D`, `checkout .` and
any push to `main` carrying a file outside `docs/`. A refusal or a denied call means the
situation needs a human: block with the reason, don't look for another route.

**Whose PRs.** List PRs and read their comments only through `prs.js`: it returns the trusted logins' PRs from
this repo's own branches. Never act on a PR, comment or issue from anyone else.

**Questions.** Unattended runs have no `AskUserQuestion` and `PushNotification` doesn't reach the
phone (knowledge/tools.md); Discord is the only channel. A card that needs a human answer is built
as far as it can go, then blocked on just that question (§ 9) — the ping carries the question,
and `/board-decide`'s sweep applies the reply on a later fire. Pings follow
[`board-ping`](../board-ping/SKILL.md); thread title `<card>: <outcome>`.

---

## 1. Preconditions

0. **Usage.** Scheduled runs: `mcp__ccd_session_mgmt__get_usage` (load it with ToolSearch). 5-hour limit ≥ 85% used
   → exit now: outcome `no_eligible_card`, NOTES `usage <n>%`, no journal entry. Tool missing → carry on.
   An overnight or product pass in progress shares the same window: a remote `auto/overnight-*` or
   `auto/product-*` branch with no PR yet (`git ls-remote --heads origin 'auto/overnight-*'
   'auto/product-*'`, then `prs.js --head <branch> --state all`) → exit the same way, NOTES
   `overnight run in progress`.
1. **Dependencies.** Each package folder a lane needs must be installed in this worktree. Link it to
   `<primary>`'s (on Windows a junction, **from PowerShell**: `cmd /c mklink /J <dir>\node_modules
   <primary>\<dir>\node_modules`), or install in the worktree when knowledge/tools.md says the
   primary's copy is stale. Never commit a link.
2. **Discord sweep.** `node .claude/skills/board-step/scripts/sweep_check.js`; unless it prints
   `SWEEP: nothing`, spawn the Haiku sweep subagent ([`/board-decide`](../../commands/board-decide.md)
   *Sweep subagent*; don't read that file yourself) and let it **finish** before § 2.
3. **Thread cleanup.** `node .claude/skills/board-step/scripts/thread_cleanup.js`. A failure is a
   NOTES line, never a stop.
4. **Restack.** `node .claude/skills/board-step/scripts/board.js restack` moves each open stacked PR whose
   parent merged to `main` and readies the draft, then merges its base in. Ping only on a line marked `conflict … (new)`
   (thread `<branch>: restack conflict`) or `orphaned`. Both are NOTES lines, never a stop.

## 2. Select — `select.js`

`node .claude/skills/board-step/scripts/select.js` (named run: `--names <card> ...`). It checks the
tree is clean and `HEAD` is an ancestor of `origin/main`, applies the open-PR fence, finds an
interrupted series, and picks the series. It prints one JSON line; act on `action`.

**The fence and stacks.** Open series PRs and claims under 90 minutes old that have no PR yet
(another run, or the human's `/board-step <card>`) each hold their cards' components. A run never
stops because of them. It first picks a series that touches no held component. When none exists,
or 3 stacks are already open, it **stacks**: it takes a series sharing components with an open
series PR whose branch is the tip of a stack under 2 PRs deep, and returns `stackOn: {pr, branch}`.
It goes idle only when it can neither pick nor stack. A fresh claim is never a stack parent.
`<base>` below is `origin/<stackOn.branch>` for a stacked series and `origin/main` otherwise.

- **`stop`** — a precondition failed (`reason`: dirty tree, main diverged, …). Journal it (§ 10)
  and exit. Never stash, reset or discard work you didn't create.
- **`resume`** — a previous run died on `series` (`stackOn` set when its cards carry
  `**Stacked on:**`). `git checkout <branch>` (the JSON's `branch`;
  `git checkout -b <branch> origin/<branch>` if remote-only);
  read the cards, `git log <base>..HEAD`, `git status`. A card with its `feat`/`fix` commit is
  implemented; the first without is where you are. Skip §§ 3–4 and resume at whichever of §§ 5–8
  the branch shows; brief new subagents with what is already on the branch.
- **`idle`** — nothing eligible. Read [`idle.md`](idle.md) and follow it instead of §§ 3–9. If idle
  finds nothing either: every open card `needs-decision`/`manual`/`blocked`/fenced →
  `no_eligible_card` with the list from `reason`; both tables empty → `all_done`.
- **`run`** — `series` is the series in order, stacked on `stackOn` when it is set. A research card always runs alone: brief it per
  [`research.md`](research.md) instead of § 5.

Read every card of the series in full, plus the last three journal entries. Size beats count:
if the series holds more than one large card (a migration, a high-risk path, > ~6 *Done when* items)
or two medium ones, drop the tail cards before verifying them.

## 3. Pre-claim verification — every card, before the claim

Cards drift; verification is the main accuracy gate. `git checkout --detach origin/main` (safe:
`select.js` just proved the tree clean and an ancestor) so the verifier reads current main. Spawn
one `Agent` per card in parallel, `model: "sonnet"` when the card's `stale` is true or it has no
`**Verified:**` line, else `model: "haiku"`. Brief: the card path, the *Agent assumptions*, and
"apply `docs/loops/board/knowledge/cards.md` § *Writing a card (verify-on-write)* to this card:
open every cited reference, grep callers on every surface `## Parity` names, check it isn't already shipped, check *Done when* is locally checkable; patch *Evidence* /
*Approach* / *Parity* in place, set `**Verified:**`, run `card_check.js` on it until no ERROR. Edit
only this card. Reply with one line: `ok | drift | wrong (<what>) | split (<seams>) | already-done
(<sha or done/card>) | unreachable (<why>)` and what you changed. `drift` = only paths, lines or
`**Verified:**` moved; `wrong` = a claim, a caller, the *Approach* or a *Done when* item was false."

- `ok` / `drift` / `wrong` → stays in the series (`board.js claim` commits the patch with the claim).
- `split` / `already-done` / `unreachable` → `board.js block <card> --reason "<verdict>: <why>"`,
  drop it and any card whose `**After:**` names it. No card left → outcome `blocked`, go to § 10.

## 4. Claim

`node .claude/skills/board-step/scripts/board.js claim <card> [<card> ...]` (add `--stack-on
<stackOn.branch>` for a stacked series) — moves the cards to `in-progress/`, sets
`**Claimed:**`/`**Branch:**` (and `**Stacked on:**`), moves README rows, pushes to `main` (**the
lock — before any implementer starts**), and creates and pushes the work branch from `<base>`. Check out the
branch it prints if you are not on it.

## 5. Implement — in series order, one writer at a time

Write a small card yourself; give the rest to an `Agent` (`general-purpose`; Sonnet, or Opus when the
card adds a page, route or user-visible component) and keep its id — fixes go back to it. After each
card, run its lane gate (§ 6.2), commit it as one `feat`/`fix` commit (Conventional Commits; no AI
attribution anywhere), push. A card that fails here is dropped (§ 9), not the whole run. An agent
loads the `CLAUDE.md` files by itself; the brief gives it the rest (and binds you when you write):

- **the card path, to read in full before writing anything** — *The problem* / *Approach* /
  *Done when* are the spec; *Approach* is a hypothesis it may deviate from with a reason. Don't paraphrase.
- the lane from `**Component:**` (`loop.config.json`), and its `## Parity` line for each other surface.
  A surface the card doesn't say it ports is not touched.
- the *Agent assumptions*; `docs/loops/board/knowledge/tests.md` (+ `frontend.md` for a UI lane).
- **UI lane:** `DESIGN.md`, `PRODUCT.md` and the card's `## UX`, in full, before UI code. Every data
  view ships empty/loading/error states, works at 375px and in both themes.
- **a lane that reads outside data** (files, exports, third-party payloads): test against a redacted
  real-layout fixture; none yet → say so in the report.
- **failing-first**: each *Done when* item becomes a test that fails before the change (§ 6.3 checks it).
- the scope fence: **this card only**, naming the other series cards; neighbouring problems go in
  a **Gaps** list (`path (symbol)`, why it matters), not the diff. Reuse what earlier cards
  added (paths from their reports).
- the branch is checked out: don't switch, commit or push. **No servers, no browser.**
- **size check first**: if the *Done when* list won't land in one run, stop and propose a split
  along a seam the card names; you then `board.js block <card> --reason "needs split: …"`.
- report: files changed, tests added and run, what it couldn't do, what the card got wrong, a
  **tester list** (≤ 4 clicks: route, action, expected), and a **Blast radius** block
  (`docs/change-safety.md` Rule 4).

## 6. Check — the gate is yours

Step 2 runs per card; the rest once over the series.

1. Read the whole diff: `git diff <base>...HEAD > <scratchpad>/<branch>.diff`. A stacked series
   is judged on its own diff only. The parent's changes belong to the parent's PR.
2. **Lane gates**, yourself: `node scripts/gate.js <lane> ...` for every lane of the series (or
   `--changed <base>`), then `node scripts/comment-check.js <base>`. Lint is 0 errors on main, so any
   error is this series'. Raising a bundle budget, a warning cap or an audit baseline is its own commit
   and the PR body's first line (`Bundle: +N kB`), for the human.

   A test failing identically on clean `origin/main` is not this card's (knowledge/tests.md has
   the baseline recipe): record it and suggest a card (§ 8.5).
3. **Failing-first proof.** In a scratch worktree of main —
   `git worktree add --detach <scratchpad>/ff-<branch> <base>`, then
   `git -C <that> checkout <branch> -- <the series' new/changed test files>`, junction its
   `node_modules` (PowerShell), run only those tests. Each should fail (assertions, not an import
   of a file the series added — that counts as unproven). Remove the junctions with
   `cmd //c rmdir`, then `git worktree remove <that>`. Record `Failing-first: <k>/<m>`; a test
   that passes on main proves nothing — send it back to its implementer.
4. Diff against the Critical Rules in `CLAUDE.md` (a broken rule fails the card however green the
   tests are) and every *Done when* item.
5. **Review and live check, in parallel** — start the reviewer with `run_in_background: true`,
   then run the live check while it works.
   - **Review** — skip only for a **mechanical** series: every card is a move/split and every test
     file in the diff is unchanged, a pure rename, or changes only import/require lines and quoted
     file paths (`git diff -M <base>...HEAD -- '*.test.*' 'tests/' '**/test_*.py'`). Otherwise
     `subagent_type: "feature-dev:code-reviewer"`, `model: "opus"`, with the diff file path (it has
     no shell), every card path, the Critical Rules and the *Agent assumptions*. Ask for correctness
     bugs, data shown to the wrong user, cross-card interactions, and the Blast radius checked against the
     diff. **High-risk diff** (it changes a figure
     people rely on, or who can see what: the paths `docs/change-safety.md` Rule 3 calls High) → add:
     "Is every sibling code path consistent? Is anything counted twice or dropped? Which shipped
     number moves, and did a card say it would? Give a seeded example, before and after." Routes, middleware,
     auth, uploads, CORS → add the attacker questions (IDOR, missing auth or owner scope,
     string-built SQL or shell, secrets/PII in logs).
   - **Comment review**: runs on every series, mechanical ones included, alongside the reviewer.
     Use `subagent_type: "comment-sicko"` on the same diff file. Its deletions are findings: send
     them through step 6 to the implementer that wrote the code. Each comment it marks for capture
     goes onto the `docs/wiki/` page it names before its line is deleted. Its `MUST KILL` flags go
     through § 8.5 like any other gap.
   - **Live check** — only when the diff touches interactive or stateful UI (frontend files other
     than tests, pure moves or styles-only). Write a spec from the cards' *Done when* and the
     tester lists (≤ 10 checks, riskiest first; `screenshot` steps for every page whose look
     changed, at 1440 and 390, `theme: both`) to `<scratchpad>/live-<branch>.json` and run
     `node .claude/skills/board-step/scripts/live_check.mjs <spec>`. It prints `LIVE pass|fail`
     and the failures. A lane marked `attended` gets no live
     check here — say "live check (<lane>) not run — needs /board-attended" in the PR.
   - **Design review** — screenshots taken and `LIVE pass` → one `Agent` (`general-purpose`,
     `opus`) with the screenshot paths, `DESIGN.md`, `PRODUCT.md`, each card's `## UX` and *Done
     when*, `knowledge/frontend.md`. It returns `SHIP` or ≤ 6 fixes (screenshot, what's wrong,
     rule broken, fix). One round; the rest goes in the PR under **Design notes**.
6. **Fixes.** Confirm each finding against the code yourself; `SendMessage` confirmed ones to the
   implementer that wrote that code; re-run step 2, and the live check if a fix touched frontend.
   Fixes made after the review go back to its reviewer (`SendMessage`, the fix diff) for one read.

All green and every *Done when* met → `completed`. A failure pinned on one card → drop it (§ 9),
ship the rest (`partial`). A failure you can't pin, or no card left → `blocked`: never delete or
skip a failing test. A wrong `completed` is the one failure this loop can't recover from.

## 7. Open the PR

`gh pr create --base <main, or stackOn.branch plus --draft when stacked> --title "<type>(<scope>): <card one-liner or shared theme>"`
   with a body. A stacked PR's body **and its ping** open with `Stacked on #<stackOn.pr>: restack readies this once that merges.` Then the body gives: per card, what shipped and its path; tests run and results; `Failing-first`; review
   findings and fixes; live check result and **Design notes**; dropped cards and why; a
   **Blast radius** section (`docs/change-safety.md` Rule 4); a
   **Test together** checklist (tester lists merged into one walk, each item naming its card).
   No footer, no AI attribution.

## 8. Close out and CI

1. **Close** each shipped card: write its Resolution (what shipped, what differed from *Approach*,
   what the card got wrong; a `## Parity` change this PR didn't make) to a scratch file, then
   `board.js close <card> --pr <n> --resolution-file <f>`.
2. **CI gate.** `node .claude/skills/board-step/scripts/board.js ci <n>` (waits ≤ 25 min).
   `CI red` → read the failing jobs (`gh run view --job <id> --log-failed`), `SendMessage` the
   implementer that owns the failure, re-run the lane, push, run `ci` again — at most 2 fix
   rounds. Still red → `gh pr edit <n>` so the body's first line is `CI red: <checks>`. If the same
   check is red on main (`gh run list --branch main --workflow ci.yml --limit 1`), say so and
   suggest or point to a card (§ 8.5) instead of fixing it here.
3. **Ping** `PR ready: <url>` (cards covered, CI result, screenshots if any).

## 8.5. Suggest — every run that read code

Follow [`suggest.md`](suggest.md) after § 8 or § 9, whatever the outcome.

## 9. Drop or block a card

Follow [`block.md`](block.md).

## 10. Record

Write the entry to `<scratchpad>/entry.md` and run `board.js record --entry-file <f>` — the last
commit, and the one the next run reads first; don't exit before it is pushed. Edit any
`docs/loops/board/knowledge/*.md` line this run proved wrong (replace or delete, don't append a
contradiction) before `record`, so it lands in the same commit. Card facts go in Resolutions.

```
### <card | series <branch>: <card>, …> — <UTC timestamp> — <completed|partial|blocked|groomed|no_eligible_card|all_done>
<one line per card: what changed, what the card got wrong, dropped and why>
PR: #<n> | none
CI: green | red(<checks>) | timeout | n/a
Verify: <card>=ok|drift|wrong|split|already-done|unreachable, …
Live: pass | fail(<kind>) | skipped(<why>)
Review: <n> bugs (<kinds>) | skipped(mechanical)
Failing-first: <k>/<m> | n/a(<why>)
Tokens: orch=<n> verify=<n> impl:<card>=<n> review=<n> design=<n>
```

One `Key: value` per line; tokens from each agent's result (`?` when not shown). **Quiet no-op:**
`no_eligible_card`/`all_done` with the same reasons as the last entry → write nothing.

## 11. Exit summary

Print this as your final message, after any wrap-up call (prose in its place blanks the run in
`run_summary`), then stop:

```
CARD:      <cards in series order; dropped ones "(dropped: why)">
OUTCOME:   completed | partial | blocked | groomed | no_eligible_card | all_done
LANE:      <lane names joined by +> | research | groom
PR:        <url or none>
CI / Verify / Live / Review / Failing-first / Tokens: as in the journal entry
SUGGESTED: <cards written to docs/board/suggested/, or none>
NOTES:     <one line, only if a human is needed>
```
