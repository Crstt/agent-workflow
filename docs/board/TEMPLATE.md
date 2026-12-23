# <One-line statement of the problem, not a title>

**Column:** next | in-progress | research | someday | suggested
**Opened:** YYYY-MM-DD
**Component:** <one or more components from loop.config.json, separated by " / ">
**Auto:** ready | needs-decision — <the question> | manual — <why> | blocked — <reason>
**Epic:** _(optional)_ <slug>
**Kind:** _(optional)_ feature | ux | polish | bug | refactor
**After:** <card names this depends on, or none>
**Origin:** where this came from — a bug report, an audit, a run, an idea
**Verified:** <short-sha> <YYYY-MM-DD> — the `origin/main` commit every claim below was checked against

Write every code reference as `path (symbol)`, and `path:line` only where no symbol names the spot.
`node .claude/skills/board-step/scripts/card_check.js <this card>` must print no ERROR before you
commit. How to verify: `docs/loops/board/knowledge/cards.md` § Writing a card.

---

## The problem

What is wrong or missing, in the user's or maintainer's terms. For a bug, observed against expected.

## Why it matters

What happens if it stays as it is. If the honest answer is "not much", the card belongs in `someday/`
with a gate.

## Evidence

Each claim, with the `path (symbol)` or the command that shows it. Include the callers you found and
how you checked it isn't already shipped (`git log -S`, `done/`).

- Observed: … — `path (symbol)`
- Expected: …

## Steps to reproduce
_(bugs only — delete otherwise)_

1.
2.

**Expected:**
**Actual:**

## Approach

_Hypothesis — the implementer verifies it and may deviate._ One approach, the cheapest that works. Flag
a migration, or a change to who sees what or to a figure people rely on.

## Parity

One line per surface that shares this behaviour (another client, an API consumer, another deployment
mode): affected (what changes) or n/a (why).

## UX
_(user interface cards — delete otherwise)_

- **Looks like:** the existing page or component this should match, or what is new about it.
- **States:** what the user sees when it is empty, loading, failed, and full (long names, many rows).
- **Phone (375px) and keyboard:** layout, touch targets, focus order, shortcuts.
- **Copy:** labels, button text and error messages, as they should read.

## Done when

The condition that closes this card, checkable on this machine: a test that fails before and passes
after is the strongest form. A card that needs a deployed environment, a device or a sign-in to close is
`manual`, not `ready`.

---

## Resolution
_(written when the card moves to `done/`: what shipped, and what turned out differently from the plan)_
