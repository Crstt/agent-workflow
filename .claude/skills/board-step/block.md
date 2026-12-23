# Board step — drop or block a card (§ 9)

Read by [`SKILL.md`](SKILL.md) when a card fails verification, the size check, the gate, or needs
a human answer.

**Dropping one card from a series that already has commits.**
1. Save its work: `git push origin <last sha of its work>:refs/heads/auto/<card>` — if that is the
   series branch itself (the anchor card), use `auto/drop-<card>` (≤ `maxBranch` chars) and pass it as
   `--branch` to `block` below.
2. Take it off the series branch with `git revert --no-edit <its commits>` (never reset — the
   branch is pushed); push; re-run the lane gate.
3. Every later card whose `**After:**` names it drops too, unblocked:
   `board.js block <card> --unclaim` returns it to its column with `**Auto:**` unchanged.

**Block** (each blocked card, claimed or not — a § 3 verification verdict blocks an unclaimed card):
`node .claude/skills/board-step/scripts/board.js block <card> --reason "<one line: what failed or the question>"`
— moves it back to its column and theme folder on `main`, sets `**Auto:** blocked — <reason>`,
keeps `**Branch:**` (pointing at `auto/<card>` when step 1 saved work), drops `**Claimed:**`,
restores its README row. Then ping: `Blocked: <card> — <reason>. Branch auto/<card>` (or the
question, for a card waiting on an answer).

No card left standing → the series is `blocked`, every card goes through this, and there is no PR.
A blocked card is never re-picked until a human clears the line. That is deliberate.
