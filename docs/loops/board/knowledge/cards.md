# Knowledge — Cards

_Index: [knowledge](../knowledge.md) · curated, not appended_

## Writing a card (verify-on-write)

Everyone who writes or reshapes a card does this before committing it. Accuracy at write time is the
main lever on the whole loop.

1. **Open the code behind each claim** on current `origin/main` and cite it `path (symbol)`. A claim
   with no code gets the command that shows it, counts included. Cite nothing you didn't open.
2. **Grep the callers** of what the Approach changes, on every surface, and fill `## Parity` from what you found.
3. **Check it isn't already shipped:** `git log -S '<key term>' origin/main`, and grep `docs/board/done/`.
   Shipped means no card, or a regression card that links the done one.
4. **The Approach is a hypothesis you checked:** one approach that the code you opened supports, not a
   guess about files you didn't read.
5. **Done when is checkable on this machine.** Otherwise the card is `manual`, or split the local part out.
6. Set `**Verified:** <git rev-parse --short origin/main> <YYYY-MM-DD>` and run
   `node .claude/skills/board-step/scripts/card_check.js <card.md ...>`. Fix every ERROR. A split
   re-verifies each new card.

## Lessons

- Keep slices small. Split a card whose plan passes about 800 new lines, or that names three new UI files plus a
  refactor, before claiming it.
- Cards drift: false claims about behaviour, wrong fixes, stale lines. Check again at pickup and put
  the differences in the Resolution.
- A finding in a lane outside the series gets a `suggested/` card in the same run. Left in the PR
  text, someone ends up fixing it by hand.
- A card that names an attended component beside others is skipped by both loops. Split it.
- A merged grooming PR is not a decision. The card stays `needs-decision` until its `**Auto:**` line changes.
- When merging duplicates that differ only by an edge anyone would call a bug, unify them and say so
  in the PR. Don't keep variants "for a separate decision".
- A card that changes a figure carries a before-and-after table with a worked example.
- A card that needs the human's own data can't be finished unattended: make it `manual`.
