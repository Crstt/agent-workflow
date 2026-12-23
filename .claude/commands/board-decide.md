---
description: Apply answers to the board's open decisions — from a short reply like "1a 2b 3 full line", or, run by hand with none, triage every needs-decision, waiting, blocked and suggested card (verified first, grouped into blocks) and ask.
allowed-tools: Read, Edit, Write, Glob, Grep, Bash, Agent, AskUserQuestion, mcp__plugin_discord_discord__reply, mcp__plugin_discord_discord__fetch_messages, mcp__plugin_discord_discord__react
---

# Board decide

Answers: `$ARGUMENTS` (may be empty, or a Discord reply relayed by a channel session, or `sweep`).

**`sweep`**: run unattended by a Haiku subagent that board-step and board-retro spawn (*Sweep subagent* below).
Never ask anything; an answer you can't map is
left open. Threads to read: run `node .claude/skills/board-step/scripts/sweep_check.js`. It prints `SWEEP: nothing`
(print that and stop) or one `<thread id>\t<card | retro | pm>` line per thread holding an unapplied answer.
Handle **every** listed line, no others; `fetch_messages` each one. The messages that count are the human's
(not `me`) posted after the bot's last `→` confirmation in that thread, or after its question when there is none.
Your `→` reply is what makes a second sweep a no-op, so never skip it. A card's own thread: its text is
the answer to that card. The retro thread: map it as `1a 2b …` through its `## ❓ Decisions` message and the bot's decision messages after it (one `**<N>. <card>**` block each). The PM
thread: a message starting `goal` (colon optional) is a `goal:` answer; anything else there is a PR comment's job, leave it. Apply
steps 3–4, `react` ✅ to each message you used, and reply the step-5 line in its thread. No replies → no
commit, print `SWEEP: nothing`. Otherwise print `SWEEP:` and the step-5 lines, nothing more.

**Sweep subagent.** Callers don't read this file. They spawn one `Agent`, `subagent_type: "general-purpose"`,
`model: "haiku"`, prompt: "In `<worktree>`, read `.claude/commands/board-decide.md` and run it with `sweep`. Print only the
`SWEEP:` result." The caller keeps only that output, so thread history and card bodies stay out of its context.
Run `node .claude/skills/board-step/scripts/sweep_check.js` first: `SWEEP: nothing` → skip the spawn, nothing to apply.
Then `git fetch origin` and carry on from `origin/main`.

**Triage** — run by hand with no answers (not `sweep`, not Discord). Covers `needs-decision`, `waiting`
and `blocked` cards plus every `suggested/` card. Work on a branch from `origin/main`.

- **T1. List.** `node .claude/skills/board-step/scripts/triage.js --json`. Per card it gives column, kind,
  component, epic, `after`, `errors` (card_check run *as if promoted*: ready, in `next/`), `overlaps`
  (other open cards citing the same files) and `verify`. Also `node .claude/skills/board-step/scripts/prs.js --fields
  number,files` and note each open PR that touches a triage card (a PM split, a claim).
- **T2. Verify only `verify: true` cards** — stale (cited files changed, Verified missing or >7 days)
  or failing the promotion check. Fresh clean cards skip this. Spawn `Agent`s in parallel, `model:
  "haiku"`, ~5 cards each, on a detached `origin/main` checkout. Brief: the card paths and "for each card,
  a high-level check against current code, per `docs/loops/board/knowledge/cards.md` § *Writing a card*
  steps 1–3 and 5: open the cited lines; is the problem still there; is it already shipped (`git log -S`,
  `docs/board/done/`); patch Evidence lines that moved and set `**Verified:**`; if *Done when* is
  missing, draft a locally checkable one; if card_check says split it, say so. Don't redesign the
  Approach. Edit only these cards. Reply one block per card: `<card>: still-real | patched |
  already-fixed (<sha or done card>) | unsure (<why>)`, `size: S|M|L` (≲150 / ≲500 / more lines),
  `risk: data | security | figures | none`, and `question: <text>` for any design or architecture choice the
  card leaves open or you hit (none → omit)." An `unsure` card gets one re-run alone with `model:
  "sonnet"`. Keep only the replies; don't read the diffs beyond `git diff --stat`.
- **T3. Blocks.** Group the cards, goal-serving first (`docs/loops/board/goal.md`):
  - **Already fixed** — one question, "Drop all N (already fixed)" / "Pick per card" / "Keep all". Never
    drop without this answer.
  - **Promote-as-written blocks** — cards with no `question:` and the same kind and area (e.g. API
    validation gaps, phone/a11y polish, a goal block). Options: "Promote all ⭐" / "Pick per
    card" / "Someday all" / "Drop all". "Pick per card" expands that block into one question per card.
  - **One question per card** for a card with a `question:`, real options in its Approach, a `blocked`
    reason, or an overlap / open-PR conflict to settle (merge into the other card, run after it, keep apart).
  - First call: one "Accept all recommendations" question ("Yes" / "No, go through them" / "Yes,
    except…" free text naming card numbers to go through).
- **T4. Each question carries the context**, in the question text (≤5 short lines): what breaks and for
  whom/how often · size and risk · verifier verdict (still-real / patched / stale) · overlap or PR
  conflict · where it lands in Next (the row it goes below, per README *Where a new row goes*). Options:
  ⭐ recommended first with its one-line why; "Someday" and "Drop" when realistic. Ask with
  `AskUserQuestion`, 4 per call, then go to step 3 with the answers.

1. List the open decisions in the same order as the retro digest:
   `grep -rn '^\*\*Auto:\*\* \(needs-decision\|waiting\)' docs/board/next docs/board/someday docs/board/in-progress`.
   Item N is the Nth line. An answer may name the card instead of a number. Re-derive each card's
   lettered options the way the digest does (read the card; ⭐ its own recommendation).
   Answers came from Discord → `fetch_messages` the thread they came in (its `chat_id`) and take numbers
   and letters from its `## ❓ Decisions` message and the `**<N>. <card>**` blocks after it instead; the
   board may have moved since.
2. No answers given → run **Triage** above (it replaces step 1). An answer you can't map to one
   option unambiguously → ask that one back, don't guess.
3. Per answered card:
   - **option or free text** → add `## Decision (<YYYY-MM-DD>)` under the header block with the
     answer as one or two plain sentences, then set `**Auto:** ready`. Same for a `waiting` card:
     the next board-step run resumes its branch and reads the decision from the card.
     The answer promotes a `someday/` card (`promote`, `yes` to "promote to next?") → also `git mv` it to
     `next/` (keeping its `<theme>/` folder), set `**Column:** next`, and move its README row from the Someday table into the Next
     table (or its theme index) where it ranks (README *Where a new row goes*) as `| [<card>](next/<card>.md) | <one line> | <Component> | <first Auto word> |`.
     The answer asks for research (`research`, "research card", "plan it first") → `git mv` it to
     `research/` (keeping its `<theme>/` folder), set `**Column:** research`, and move its README row into the
     Research table where it ranks as `| [<card>](research/<card>.md) | <the question to answer> |`. Answers
     to the card's other questions go in the Decision section, so the research starts from them.
     A `blocked` card is answered like a needs-decision one: Decision section, then `**Auto:** ready`
     (or the split the answer asks for — each new card verified per § *Writing a card*).
     A **suggested** card promoted → `git mv` it to `next/` (an attended-lane card to its theme folder, a card
     whose `**Epic:**` has a theme index to that folder), set `**Column:** next` and `**Auto:** ready`
     (attended cards: `manual — <what it needs>`), move its row out of the
     README Suggested table into the Next table or theme index where it ranks — below the existing rows
     that rank the same, never ahead of them — and update the theme's card count. To `someday/` → same,
     with a Someday row naming the gate that reopens it. A card that names an
     attended component beside others is split: the unattended part in `next/`, the rest in the theme
     folder with `**After:**` the first.
   - **`drop`** → `git rm` the card and its row in `docs/board/README.md`.
   - **`goal: <text>`** or **`goal <text>`** (not a card) → overwrite `docs/loops/board/goal.md` with the text and today's
     date. `/board-pm` reads it.
4. A card set `ready` or moved to `next/` must pass `node .claude/skills/board-step/scripts/card_check.js <cards>` (it needs a locally checkable
   *Done when*); an ERROR → leave it `needs-decision` and say why in step 5. If the answer changes the
   card's claims or approach, re-verify per `docs/loops/board/knowledge/cards.md` § Writing a card.
   Append one line per answered card to `docs/loops/board/decisions.md` (create it with a one-line
   header if missing): `<YYYY-MM-DD> <card> recommended=<option> chose=<option>`; `/board-retro`
   reads it to tune recommendations.
   One commit `docs(board): decide <card>, …` on a branch from `origin/main`, then
   `git push origin HEAD:main` (board-step's *Where commits go*). A failed push is a stop, never a force.
   **Open PRs the decisions touch** (T1's list; Triage runs only): a PR that now conflicts or contradicts a
   decision (e.g. a PM split of a card the human kept whole) → merge `origin/main` into its branch in a
   worktree, resolve with the decision winning and everything else in the PR kept, push, and add a
   note at the top of its body saying what the merge changed. Never force-push, never merge the PR.
5. Reply with one line per card: `N. <card> → <ready | next | someday | research | skipped | dropped>`, then one line
   per PR updated. Answers from Discord → also `reply` it in that thread.
