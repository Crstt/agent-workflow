# Board step — suggest (§ 8.5)

Read by [`SKILL.md`](SKILL.md) after § 8 or § 9, whatever the outcome, in every run that read code.
Work seen outside the series must not live only in a Resolution, a PR body or a subagent report.

**Candidates:** Resolutions' "not done" / "differed from Approach" lines; implementers' **Gaps**;
confirmed review findings outside the series; live-check failures on pages the series didn't
touch; "not done" lines of `done/` cards the series read when no open card carries them; tests
failing identically on clean `origin/main`; CI checks red on main.

| Kind | What it is |
|---|---|
| `gap` | A rule applied on one code path and missed on its sibling, or an unfinished edge of a shipped feature |
| `bug` | Wrong behaviour seen in passing: an out-of-scope finding, a console error, a test or CI check failing on `main` |
| `security` | A query with no owner scope, a hand-rolled visibility predicate, an auth or CORS hole, a privacy leak |
| `test` | A branch with no test in code the series touched, high-risk paths first |
| `parity` | `## Parity` says another surface needs the change and this PR didn't make it |
| `docs` | A CLAUDE.md rule, card or doc describing behaviour the code no longer has |

**The bar.** Confirmed at `path (symbol)` **and** it would make a number, a page or someone's
data wrong (`docs`: would mislead the next reader into wrong code). Not feature ideas, refactors
(board-audit's), loop friction (board-retro's), or unmeasured performance.

For each candidate:

1. Write it per `docs/loops/board/knowledge/cards.md` § *Writing a card (verify-on-write)* — that
   includes confirming it against the code and checking it isn't already shipped.
2. **Already covered?** `grep -rli "<key term>" docs/board/{suggested,next,research,someday,in-progress}`.
   Covered → add one line to that card only if you learned something new.
3. Otherwise write `<scratchpad>/<problem-name>.md` from `docs/board/TEMPLATE.md`: `**Column:**
   suggested`, `**Auto:** suggested — not yet reviewed`, `**Kind:** <kind>`, `**Origin:** <card>
   (PR #n or branch), <date>`; open questions as lettered options in the Approach with ⭐ on your
   pick and its one-line why; a locally checkable `## Done when` (so `/board-decide` can promote it
   as written); a problem that spans an
   attended lane as two cards (the second with `**After:**` the first), since a `ready` card can't name
   an attended component outside its theme folder. Same root cause → one card.
4. `node .claude/skills/board-step/scripts/board.js suggest --file <that file>` — adds the card and
   its README Suggested row on `main` (so an abandoned PR doesn't lose it).
5. A `security` card you judge high (another user's data readable or writable) gets its own ping:
   `Security: <card> — <one line>`.

List the cards under **Suggested** in the PR body (`gh pr edit --body`) and the ping. Never write
into `next/` or `research/`, never set `ready`, never claim a suggested card — promotion is the human's.
