---
name: board-attended
description: Runs a chain of board cards that need a human's machine or eyes (a device simulator, hardware, a signed-in app) in one sitting — a Sonnet implementer per card in dependency order on one branch, one Opus review, one short live check, then a PR. Use when the human is at the keyboard to work through the cards of an attended lane, which /board-step skips.
argument-hint: "[card ... | topic]  (omit to pick the first chain)"
model: opus
effort: high
allowed-tools: Read, Edit, Write, Glob, Grep, Bash, PowerShell, Agent, SendMessage, AskUserQuestion, ToolSearch, mcp__ccd_pr__get_status, mcp__ccd_pr__bind_pr
---

# Board attended — a series of cards, with the human here

A lane marked `attended` in `loop.config.json` can't run in [`/board-step`](../board-step/SKILL.md)'s
unattended loop: it needs what its `needs` line says. Its cards live in `docs/board/next/<theme>/`.
This skill runs several in one sitting. Questions go straight to `AskUserQuestion`; there is no
claim commit and no Discord ping.

**You orchestrate (Opus); you don't write production code.** One Sonnet agent per card implements,
one Opus agent reviews, one cheap agent runs the live check. **Device time is the expensive part**:
the live check runs once, last, minimal, after the review.

Read first: `CLAUDE.md`, the lane's own `CLAUDE.md`, `docs/loops/board/knowledge.md` and its
`tools` and `cards` files. Paste board-step's *Agent assumptions* into every brief.

## 1. Pick the series

- **Card names** → those cards, in the order given (re-sorted for a broken `**After:**`).
- **A topic word** → the attended cards whose title or body mention it.
- **Empty** → the first card in the theme index whose `**After:**` cards are all in `done/`.

Follow `**After:**` links forward from the first card. **Default 3 cards, max 4.** Stop the chain at a
card that is `needs-decision`, `blocked` or `waiting`, or that says to split at pickup. Two cards that
each add a native dependency are already a lot. Tell the human the series in one line, then go.

## 2. Branch

`git status --porcelain` must be clean (otherwise ask). `git fetch origin`, then
`git checkout -b auto/attended-<slug> origin/main` (≤ `maxBranch` chars). Don't push until § 7.

## 3. Implement — one agent per card, in order

Each brief is self-contained: the card path ("read it in full first; *The problem* / *Approach* /
*Done when* are the spec"), the branch (don't switch, don't push), what earlier cards added and
where, and:

- **A new native dependency** is proved by a real build, not by a successful install. If it won't
  build, pick another rather than shipping a worse UI.
- **No device testing.** That is § 5.
- The comment rule (`docs/coding-rules.md#comments`), and the `docs/wiki/` page a behaviour change updates.
- A failing-first test for each *Done when* item a unit test can cover.
- The gate: `node scripts/gate.js <lane>`.
- One Conventional Commit per card, no AI attribution.
- The report: files, tests, dependencies added, deviations, and **≤ 7 live-check items**.

Keep each agent's id: review fixes go back to it.

## 4. Review — one pass over the series

`git diff origin/main...HEAD` to one `feature-dev:code-reviewer` (`opus`) and one `comment-sicko`.
Ask for correctness bugs with file, failure scenario, severity and confidence: wrong data sent,
optimistic updates that don't roll back, races in autosave, a flow made unreachable. Confirm each
finding against the code, send the real ones to the implementer that wrote that code, and have the
reviewer read the fix diff.

## 5. Live check — one agent, after the review

One device, one theme, seeded test data, **≤ 7–10 checks in total**, the riskiest first; one write
verified in the database and restored. It never commits, edits source or types passwords, and stops
what it started. It reports a table (check, PASS/FAIL, note), screenshots, and what it did not run.

A failure that is a real bug goes to its implementer, then only the failed checks re-run. Read the
source before calling a failure a bug: the seed data often explains it.

## 6. Record

Close each card as board-step § 8 does, append one entry to `docs/loops/board/journal.md`, and put any
durable fact this run paid to learn in the knowledge file of whoever needed it. Run
`readme_check.js` and fix what it prints.

## 7. Push and PR

Push, then `gh pr create --base main`: one bullet per card, new dependencies and whether the app
must be rebuilt, review findings and fixes, the live-check table, **Blast radius**, and **Not yet
checked**. Then tell the human: cards done, review outcome, live check, PR link, next in the chain.
