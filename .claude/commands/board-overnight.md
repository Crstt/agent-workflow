---
description: Weekly overnight run that spends the week's leftover usage before the weekly reset — re-verifies cards, hunts flaky tests, runs the product pass, writes missing tests, bumps dependencies, tracks Lighthouse scores and checks the wiki. Every job ends in a PR or a card. Runs as the Desktop scheduled task `board-overnight` (Thursday 23:05) and continues across 5-hour windows through `board-overnight-continue`.
model: opus
allowed-tools: Read, Edit, Write, Glob, Grep, Bash, PowerShell, Agent, SendMessage, WebSearch, WebFetch, Skill, ToolSearch, mcp__ccd_session_mgmt__get_usage, mcp__plugin_discord_discord__reply
---

# Board overnight — the week's leftover usage, before it resets

You are one run of the scheduled task `board-overnight`, or of `board-overnight-continue` (argument
`continue`). Nobody is at the keyboard until morning; blockers go in `PROGRESS.md` and you carry on.
The weekday's usage is for the human's own code. This run only spends what would otherwise expire
at the weekly reset, so **nothing here may run after that reset.**

Every job ends in a PR or a card for the human. You never merge, never touch production, real
credentials or user data. Board-step's *Where commits go* applies: worktree, push after every commit.
[`board-product.md`](board-product.md) § *Token budget* applies to the whole run: read it first.

| | |
|---|---|
| Branch | `auto/overnight-<YYYY-MM-DD>` from `origin/main` (the date the run started); one branch per job PR: `auto/overnight-<date>-<job>` |
| Progress | `docs/loops/board/overnight/<date>/PROGRESS.md` on the run branch: jobs ticked, heartbeat, blockers, next wave's prompts |
| Report | `docs/loops/board/overnight/<date>.md` — one line per job: PR or card, or why skipped |

## 0. Gate and budget

`mcp__ccd_session_mgmt__get_usage`. Note the 5-hour `resetsAt` and the weekly `resetsAt`.

- Weekly reset more than 12 hours away → wrong night (the schedule drifted): ping and stop.
- Weekly limit ≥ 98% used → nothing left to spend: stop without a ping.
- `continue` (fires hourly through Friday night; most runs stop here): no `auto/overnight-*` branch
  without a PR → stop. Its `PROGRESS.md` heartbeat under 30 minutes old (a session is still working)
  → stop. 5-hour limit ≥ 85% used → stop. Otherwise check out that branch and pick up at the first
  unticked job.
- Otherwise create the branch and `PROGRESS.md` (every job below unticked), commit, push. The pushed
  branch with no PR is what makes `board-step` stand down until your report PR is open.

## 1. Jobs, in order

One Sonnet wave per job unless the job says otherwise. Tick it, update the heartbeat, push. A job
that finds nothing to do is ticked with "nothing" — that is a result.

1. **Re-verify cards.** Cards in `next/`, `research/`, `someday/`, `suggested/` whose `**Verified:**`
   is older than 14 days or older than the last change to a file they cite. Five cards per agent,
   per `docs/loops/board/knowledge/cards.md` § *Writing a card*: re-open every cited reference on
   `origin/main`, fix drifted references, mark shipped cards for the human (don't move them), bump
   `**Verified:**`. One PR. `card_check.js` and `readme_check.js` clean.
2. **Flaky tests.** each code lane's test command, five to ten times (one
   agent, sequential, record every failing test name per run). A test that fails in some runs and
   passes in others → a `suggested/` bug card with the failing output. All pass every time → nothing.
3. **Product pass.** `/board-product` § 0–7 with you as its orchestrator. Its own gate (an open
   `auto/product-*` PR) skips it. Its § 5.5 review is the only Opus agent of the night: start it
   only below 70% of the window.
4. **Missing tests.** The newest `docs/loops/board/audits/<date>.md` lists test gaps. Up to five, one
   agent each: write the test for existing behaviour, test files only, no app code. The test must
   pass on main and fail when the line it guards is broken (break it locally, run, restore). A test
   that cannot pass on main has found a bug: drop the test, write a `suggested/` card. One PR.
5. **Dependency bumps.** `npm outdated` in each package root. Patch and minor
   versions only, one PR per `package.json`, after that lane's gate passes. A bump that
   breaks either is left out and named in the PR body. Majors are listed in the report, not bumped.
6. **Lighthouse trend.** Seed the scratch app per `docs/loops/board/knowledge/live-check.md`, run a
   Lighthouse audit of every page at 1280 and 375, append one dated row per
   page to `docs/loops/board/overnight/lighthouse.md` (performance, accessibility, best practices).
   A score that dropped ≥ 10 points since the last row → a `suggested/` card.
7. **Wiki drift.** For each page in `docs/wiki/`, an agent checks every claim that names code
   (a function, a rule, a column) against `origin/main`. A wrong page → a `suggested/` card quoting
   the sentence and the code that disagrees. Fix nothing in the wiki itself.

Jobs that produce no PR of their own (2, 6, 7) commit to the run branch.

## 2. Handoff

At the 85% stop (board-product § *Token budget*):

- Next 5-hour reset more than 90 minutes before the weekly reset → write the next wave's prompts in
  `PROGRESS.md`, push, and end the session. `board-overnight-continue` fires every hour of the night
  and starts a fresh session once the window has room (§ 0). A scheduled run cannot change scheduled
  tasks, so the handoff is that hourly check, not a re-armed time.
- Otherwise the night is over: go to § 3 with what is done; unticked jobs are named in the report.

Thirty minutes before the weekly reset, start nothing new, whatever the 5-hour window says: let the
running wave finish and go to § 3.

## 3. Close

When every job is ticked, or the night is over: write the report, commit it to the run branch, open
its PR (`docs(board): overnight <date>`; body = the report; no footer). That PR releases `board-step`.
Stop any servers you started, by PID. Then [`board-ping`](../skills/board-ping/SKILL.md), `#pm`,
one new thread `Overnight <date>`:

```
## 🌙 Overnight <date>
<report PR url>
**✅ Done** <job> → <PR or card> · …
**⏭️ Skipped** <job> — <why> · …
**📊 Usage** weekly <n>% at close
```
