# Board step — research cards

Read by [`SKILL.md`](SKILL.md) § 2 when the series is one research card (they always run alone).
SKILL.md §§ 3–4 and 10–11 apply; this replaces § 5's brief and § 6's gate.

**Brief** one `Agent` (`general-purpose`, `sonnet`) with the card path and the *Agent assumptions*:

- answer the card's *The question to answer* list and write the findings into a `## Findings`
  section of the card (create it); non-gaps are closed there;
- for each real gap, write a **new** card in `docs/board/next/` from `docs/board/TEMPLATE.md` with
  `**Auto:** needs-decision — found by research, not yet reviewed`, written per
  `docs/loops/board/knowledge/cards.md` § *Writing a card (verify-on-write)* (`path (symbol)`
  for every code claim, `**Verified:**` set, `card_check.js` clean);
- never grant itself implementation scope; a `ready` line's constraint (read-only SQL,
  browser only) is quoted verbatim into the brief.

**Gate.** `card_check.js` on every new card (no ERROR), and `git diff --stat origin/main...HEAD`
lists only `docs/board/**`. No code review, no live check (`Review: skipped(research)`,
`Live: skipped(research)`). Then SKILL.md §§ 7–8 as for any series; `board.js close` adds the new
cards' Next rows where each ranks. `LANE: research`.
