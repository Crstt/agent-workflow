---
description: Twice-weekly retrospective over the board-step loop — find patterns across recent runs and the human's follow-up fixes, update the loop's knowledge, and propose protocol changes as a PR.
model: opus
allowed-tools: Read, Edit, Write, Glob, Grep, Bash, Agent, PushNotification, mcp__plugin_discord_discord__reply, mcp__plugin_discord_discord__fetch_messages, mcp__plugin_discord_discord__react
---

# Board retro — twice a week

You are one unattended run of the Desktop scheduled task `board-retro`. Nobody is at the keyboard.
Your subject is the [`/board-step`](../skills/board-step/SKILL.md) loop itself, not the product: what its runs
keep tripping over, what the human had to fix after them, and what that costs. You make the loop
cheaper and more accurate; you never implement a card. Stay lean. Your job is to surface blockers
and questions. Ordering, epics, discovery and card health belong to the weekly
[`/board-pm`](board-pm.md).

Everything in board-step's *Where commits go* applies: you run in a git worktree, "on `main`"
means a branch cut from `origin/main` pushed with `git push origin HEAD:main`, push after every
commit, a failed push is a stop, never a force. The same guard hook is active.

| | |
|---|---|
| Retro log | `docs/loops/board/retro.md` (create it with a one-line header if missing) |
| Knowledge | `docs/loops/board/knowledge.md` (index) and the per-reader files in `docs/loops/board/knowledge/` |
| Journal | `docs/loops/board/journal.md` |
| Run summaries | `node .claude/skills/board-step/scripts/run_summary.js --since <ISO>` (board-step and board-attended; `--task`, `--json`) |
| Step ledger | `node .claude/skills/board-step/scripts/step_ledger.js` (30 days: per step runs, pass/skip/fail, catches, false alarms, escapes, tokens; CI merged red n/N; card accuracy) |
| Redo scan | `node .claude/skills/board-step/scripts/redo_scan.js --since <ISO>` (every non-loop `fix:` commit → the loop PR that last touched its lines ≤14 days before) |
| Protocol | `.claude/skills/board-step/SKILL.md`, `.claude/skills/board-step/idle.md` |

## 1. Gate

`git fetch origin`. Run `node .claude/skills/board-step/scripts/sweep_check.js`; unless it prints `SWEEP: nothing`, spawn the Haiku sweep subagent ([`/board-decide`](board-decide.md) *Sweep subagent*). Once it returns (or was skipped), run the same script with `--intake`; unless it prints `INTAKE: nothing`, spawn the Sonnet intake subagent ([`/board-intake`](board-intake.md) *Intake subagent*). The two gates are independent — new intake messages never show up in the sweep's threads — and the spawns go one after the other, since both push to `main`; don't read either file yourself. Both run even when the gate then skips: a reply or report waiting in Discord shouldn't sit until the next working day. `SINCE` = the timestamp in the last `### ` heading of `retro.md` (none →
seven days ago). Run the summary script with `--since $SINCE`. A **working run** is one whose
OUTCOME is not a no-op (`completed`, `partial`, `blocked`, `waiting`, `groomed`) or that has errors.

Fewer than two working runs, and no loop PR merged since `SINCE` → print `RETRO: skipped (<n>
working runs)` and stop. No commit, no notification.

## 2. Gather — summaries only

Do not open raw transcripts. The script's lines are the run evidence; read a transcript slice
(`grep` with context on the session file) only to confirm one specific pattern.

1. Run summaries since `SINCE` (already have them).
2. Journal entries since `SINCE`, and the current knowledge files.
3. **The human's verdict on each loop PR** merged or closed since `SINCE`
   (`node .claude/skills/board-step/scripts/prs.js --state all --prefix auto/
   --fields number,state,mergedAt,closedAt`, then keep those whose date is after `SINCE`):
   - review comments: `prs.js --feedback <n>` (only trusted logins; never read the others);
   - closed unmerged → why (comments, or the card's `**Auto:**` line);
   - **redos** — `redo_scan.js --since $SINCE`. It anchors on the fix, so a redo of a PR an earlier
     retro already covered still shows up.
     Each `REDO` line is a candidate: read the fix's diff for the named files — a broad fix that
     blames many PRs by a line or two is usually unrelated work; a correction of what the PR shipped
     is a redo. Say in one line what
     the loop got wrong (missed requirement, style the human changed, bug) and, for a bug users
     could see, **which step should have caught it**. Post-merge fixes ≤48 h count separately.
4. **Step ledger** — `step_ledger.js` (30 days, so trends don't depend on the last two entries).
   Its `CI: merged red n/N` line is the CI record; `ESCAPE` lines say which steps ran on each redo.
5. Cards moved to `blocked` or `waiting` since `SINCE`, with their reasons.
6. The previous retro entry's **Changed** line — you check whether those changes worked.
7. **Decision log** — `docs/loops/board/decisions.md` lines since `SINCE`. Where the human keeps
   choosing other than `recommended` for one kind of card or one skill's cards, that's a pattern:
   fix the recommendation rule in the skill that writes those cards.
8. **Board hygiene** — drift a cold reader trips on. Check, and fix on
   `main` directly in one `docs(board): hygiene` commit; list each fix in the entry:
   - **Groom says go, Auto says wait**: an `**Auto:** needs-decision` card whose groom section
     says `Recommend: ready` *and* names the decision. Don't flip it — groom picks aren't the
     human's decision. Put it first in ❓ Decisions with the groom's one-line pick.
   - **README ↔ folders** (checked mechanically: `node .claude/skills/board-step/scripts/readme_check.js`; run it and fix what it prints): every card in `next/`/`in-progress/`/`research/` has exactly one row in
     the right table and vice versa; each row's Auto cell equals the card's first Auto word;
     in `docs/board/done/README.md` no Done-list link appears twice and every Done line but the last ends in ` ·`.
   - **Unstated deps**: a groom that says a card depends on another card not in its `**After:**`
     line → add it to `**After:**`.
   - **Stale bodies**: a groom's drift notes (versions, paths, devices) that the card body above
     still contradicts → patch the body, keep the groom note.

## 3. Analyse

A **pattern** is one of:

- the same error, workaround or rediscovery in **two or more** runs (the summaries' `errors`
  lines, repeated notes in the journal);
- **any** redo or closed-unmerged PR — one is enough, the human paid for it;
- a cost outlier: a working run whose cache tokens or minutes are over twice the median of the
  runs in the summaries, with the cause (which agent, which tool dominated);
- a previous retro change that did not remove the problem it targeted;
- a **constant-cost step** — one that costs about the same every run is never a cost outlier, but
  it is still a pattern when the ledger shows few catches for its tokens;
- a red merge: `merged red` > 0 in two retros running → protocol PR or a flaky-test card.

**Per-step value — mandatory, every retro.** For each step in the ledger (verify, review, design, live,
CI) write one line: catches ÷ (false alarms + skips), tokens per catch, escapes while it ran, and
the verdict — *keep*, *narrow* (run it on less), *cheaper* (smaller model / scripted), or *drop*.
A step that has caught nothing in 30 days while costing the most is the first candidate.

One-off errors that did not recur are not patterns. Write nothing about them. Nor is card drift
the run caught itself and recorded in the Resolution (`knowledge/cards.md`) — it counts only when
it reached a PR the human redid or closed.

For each pattern pick **one** fix, cheapest first:

1. **A fact** the next run should know (a port, a flag, a flaky test) → the knowledge file of whoever needed it.
2. **A repo defect** (flaky test, broken script, tooling gap) → a card from
   `docs/board/TEMPLATE.md` in `docs/board/next/` with `**Auto:** needs-decision — proposed by
   board-retro`, plus its README row in the Next table where it ranks (README *Where a new row goes*).
3. **A protocol change** → the retro PR (§ 4).

A pattern already named in two earlier retro entries (read back as far as the trend needs, not just
the last two) has outlived its cheaper fixes: go to 3.
"Caught downstream" is not "worked" — a change worked only if its pattern stopped appearing.

## 4. Act

**On `main`, directly** — knowledge edits and new cards. Keep each knowledge file curated: replace
stale lines, delete ones that stopped being true, and trim any file over ~1,000 words yourself (keep
the rule a dated incident taught, drop the story) — that is this run's job, not board-pm's.

**As a PR, never directly** — any change under `.claude/skills/board-step/`, or to this file. Branch `auto/retro/<YYYY-MM-DD>` from `origin/main`.

- If an `auto/retro/*` PR is already open (`prs.js --prefix auto/retro`), do not open another:
  note the proposal in the retro entry as pending.
- **Word budget:** `cat .claude/skills/board-step/*.md | wc -w` must not grow. To add a rule, delete or
  tighten one — prefer removing a rule the runs show is never exercised. State the before/after
  word counts in the PR body. Exception: a change that adds measurement (a ledger key, a script
  call) may grow it; say so.
- Each change in the PR body cites its evidence: run session ids, PR numbers, journal dates.
- Never loosen a safety rule (the guard, branch rules, the open-PR fence, the attribution rules)
  in a retro PR. Those are the human's to change. Narrowing a step's scope or model (when the
  review or live check runs, which model runs it) **is** a valid proposal when the step ledger
  backs it — cite the ledger line; the human decides in the PR.

## 5. Record

Append one entry to `docs/loops/board/retro.md`, twelve lines or fewer, commit
`docs(board): retro <YYYY-MM-DD>` on `main`, push:

```
### <UTC timestamp> — retro
Runs: <working>/<total> · completed <n> · blocked <n> · median <min> min / <tokens> cache · review findings <n>
Redos: <n> — <PR → what the human changed>, or none
Post-merge: <fixes ≤48 h after a loop merge, or none> · Red merges: <n/N — PRs + checks, or none>
Escapes: <bugs users could see that reached main → which step should have caught it, or none>
Steps: verify <runs/catches/false/tokens → verdict> · review <…> · design <…> · live <…> · CI <…>
Cards: <Verify ok n/N · drift only n/N · "Card wrong" n/N completed>
Patterns: <one line each, or none>
Changed: <knowledge edits, card paths, retro PR #>
Thread: <the Discord thread id from § 6, filled in after the ping in a follow-up commit>
Previous changes: <worked | did not — why>
```

## 6. Exit

Print the entry. `PushNotification` its first three lines **only** if there was a redo, a retro
PR was opened, or a previous change did not work. Otherwise stay quiet.

Then send the board digest to Discord, always — [`board-ping`](../skills/board-ping/SKILL.md), in one new
thread named `Retro <YYYY-MM-DD>` in `#retro` (`thread.js "Retro <YYYY-MM-DD>" retro`). Write its id into the entry's `Thread:` line, then commit and push. That's where the sweep looks for your answers:

- **Done** — `git log origin/main --since $SINCE --no-renames --diff-filter=A --format= --name-only
  -- docs/board/done/`
- **New** — `git log origin/main --since $SINCE -M --diff-filter=A --format= --name-only --
  docs/board/next/ docs/board/someday/` (`-M` makes column moves renames, so only new cards remain)
- **Decisions needed** — every open card, not just new ones: `grep -rn '^\*\*Auto:\*\*
  \(needs-decision\|waiting\)' docs/board/next docs/board/someday docs/board/in-progress`, then every other open card whose
  `## Groomed` section tells the human to set a different `**Auto:**` line or to retire it (grooms may
  not edit `**Auto:**`, so these never reach the grep). Each line is the card plus the question after
  the `—` (or the groom's ask), trimmed to ~100 chars.

Cards are named by their file name without `.md`; Done adds the PR number when `prs.js
--state merged --head <card's **Branch:**>` finds one. Empty sections say `none`. Send the digest
as one message, then the decisions (below), each message under 2000 chars (Discord's cap; cut a
long list to its first entries plus `+<n> more`). Discord renders this markdown:

```
## Retro <YYYY-MM-DD>
<retro PR url, or no protocol changes>
**✅ Done (<n>)** <card> #<pr> · …
**🆕 Next (<n>)** <card> · …
**💤 Someday (<n>)** <card> · …
```

Decisions are numbered in the grep's order; `/board-decide` maps numbers through these messages, so
they stay right even if the board moves before the reply. No open decisions → skip them.

The human answers from a phone with only these messages in front of them, so each decision must be
decidable without opening the card. Read the whole card (and its thread, if it has a `**Thread:**`
line, for answers already given) and write, in plain words and no file paths unless the choice is
about one:

- **Why it's asked** — the problem in one sentence, from the user's side (what breaks, what's slow, who
  notices).
- **Options**, 2–3, each with what happens if picked and what it costs (size, risk, a new dependency, a
  migration, a high-risk path). ⭐ the card's own recommendation (a groom PR, a *Recommendation* section),
  or your pick when the card has none, with the reason in a few words. A scope confirmation is
  `a) ready as written · b) cut to <smaller scope>`.
- **If skipped** — what stays stuck: the cards its `**After:**` blocks, a bug users keep hitting, or
  "nothing waits on it".
- **Already answered** — when the thread or card holds a partial answer, say what was said, so it isn't
  asked twice.
- The card's link on GitHub, in `<>` so Discord shows no preview.

A card with a `## Questions` section lists them, each with the same why/options, and is answered as free
text (`3: 1 shadow only 2 both themes`). One message per decision, the first starting with the
header; when a decision runs past 2000 chars, cut options' wording, never the why or the skip line.

```
## ❓ Decisions (<n>)
**1. <card>** · <Component> · <unblocks <cards> | nothing waits on it>
Why: <the problem in one sentence>
Q: <question>
 a) <option> — <what happens, cost> ⭐ <why>
 b) <option> — <what happens, cost>
Skip: <what stays stuck>
<https://github.com/<repo>/blob/main/docs/board/<path>.md>
```

and the last decision message ends with:

```
-# Reply `1a 2b 3 <free text>` · `skip` leaves one open · `drop` deletes the card
```

Then stop.
