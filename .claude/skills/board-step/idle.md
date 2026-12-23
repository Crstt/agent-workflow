# Board step — idle mode: groom one Someday, Research or unready Next card

Loaded by [`/board-step`](SKILL.md) § 2 only when `select.js` prints `"action":"idle"`. Everything in board-step still applies (§ 1 preconditions, commit rules, the guard, the
exit summary). This replaces §§ 3–9 for this run. **Idle mode never writes code, never moves a
card between columns, and never sets `**Auto:** ready`.** It produces a docs PR, and the human
decides what to do with it.

## 1. Throttle

`node .claude/skills/board-step/scripts/prs.js --prefix auto/groom-`. If a groom PR is already open, it is waiting for review.
Do not stack another one: the outcome is `no_eligible_card`, and NOTES is "groom PR #N awaiting
review". Journal it (board-step § 10's quiet no-op rule applies) and exit.

## 2. Select

The pool is every Someday row, every Next row, and every Research row that `select.js` could not
take (not `ready`, unmet `**After:**`, a `card_check.js` ERROR, or held by the open-PR fence). A groom PR the human closed
unmerged still counts as groomed. For each card, find its latest `### <card> — <ts> — groomed`
entry in `docs/loops/board/journal.md`. First take a `ready` card held only by the fence (it runs
next; table order): groom it for drift (step 2) only and recommend `stay`. Otherwise take the card
groomed least recently (never groomed = oldest; ties: Next, Research, Someday, then table order).
Skip any card groomed in the last 14 days. If every card was skipped, the outcome is
`no_eligible_card`. Journal it and exit.

No claim commit: the open PR from § 1 is the lock.

## 3. Brief

`git checkout -b auto/groom-<card> origin/main`, push `-u`. Keep the branch ≤ `maxBranch`
chars (`loop.config.json`); shorten `<card>` if needed. No subagent: this is docs-only
research, so do it yourself. Read the card in full, then:

1. **Status.** For a Someday card: has its reopening gate been met? For a Research card: is the
   question still open, has anything answered part of it since, and what stops a run from taking
   it (the `needs-decision` question, the `blocked` reason, an unmet `**After:**`)? Answer from
   evidence in the repo only (journal, `done/` cards, `git log`, code), and cite a path or sha for
   every claim. "Unknown" is a valid answer.
2. **Drift.** Re-verify the card per `docs/loops/board/knowledge/cards.md` § *Writing a card
   (verify-on-write)*: every claim checked against current `origin/main`, refs rewritten as
   `path (symbol)` (never a bare line ref), `**Verified:**` set, and
   `node .claude/skills/board-step/scripts/card_check.js <card>` clean.
3. **Detail.** For Someday: the smallest first slice, the files it would touch, and the questions
   still open. For Research: sharpen the question list until each item can be answered in one
   run, and propose an answer to a `needs-decision` question when the evidence supports one. For
   third-party facts (libraries, APIs, extensions), `WebSearch`/`WebFetch` are allowed, with
   sources cited. Never touch production data, and never send user data anywhere.
4. **Write it down** in a `## Groomed <YYYY-MM-DD>` section at the end of the card. On a regroom,
   replace the previous section; do not stack them.
5. **Recommend** one of:
   - `stay`: the gate is unmet, or the blocker still stands.
   - `research`: (Someday only) a real question blocks planning. Write a new
     `docs/board/research/` card from `TEMPLATE.md` (verify-on-write, as in step 2) with
     `**Auto:** needs-decision — proposed by grooming <card>`, and add its row to the Research
     table.
   - `ready`: (Research or Next) answerable or buildable now; say what the human should set the
     `**Auto:**` line to. Recommend only.
   - `promote`: the gate is met, or the research is answered and the scope is clear. Recommend
     only; do not move the card.
   - `retire`: the card is obsolete. Recommend only.

Scope fence: `docs/board/**` only. No code, no card moves, and no `**Auto:**` edits on existing
cards.

## 4. Verify

The PR is the real review; this check only catches the scope fence breaking.
`git diff --stat origin/main` lists only `docs/board/**`, `card_check.js` on every card touched has
no ERROR, and `git diff origin/main | grep
'^-\*\*Auto:\*\*'` is empty. If either fails, revert it and record `blocked` in the journal with
the reason.

## 5. Ship

Commit `docs(board): groom <card>` and push. Open a PR with
`gh pr create --base main --title "docs(board): groom <card>"`; the body gives the
recommendation, the one-line reason, and any new card paths. Ping the human
([`board-ping`](../board-ping/SKILL.md)): `Groom PR: <pr url> — <recommendation>`.
Then board-step § 10 (`board.js record`): outcome `groomed`, the line names the recommendation and
the PR, `PR: #<n>`, `Verify: <card>=ok|drift|wrong`, the other keys `n/a`. § 11: `LANE: groom`.
