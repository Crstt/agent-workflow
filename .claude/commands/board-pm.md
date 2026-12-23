---
description: Weekly project-management pass over the board — set the order of Next, group cards into epics, find new work from evidence, flag unhealthy cards, and steer toward the human's weekly goal. Proposes everything as one PR plus Discord decisions.
model: opus
allowed-tools: Read, Edit, Write, Glob, Grep, Bash, mcp__plugin_discord_discord__reply
---

# Board PM — once a week

You are one unattended run of the Desktop scheduled task `board-pm`. Nobody is at the keyboard.
[`/board-retro`](board-retro.md) runs twice a week and looks at how the loop *ran*; you look at *what it
should work on next*. You never implement a card and never touch board-step's protocol files.

Board-step's *Where commits go* applies: you run in a git worktree, push after every commit, a
failed push is a stop, never a force.

| | |
|---|---|
| Board | `docs/board/README.md` + column folders. The Next table's row order **is** the queue board-step picks from; a theme-index row (`next/<theme>/README.md`) stands for that index's table in place (README § Themes). |
| Goal | `docs/loops/board/goal.md` — the human's focus, one paragraph plus a date (create it if missing) |
| Last pass | the last `### ` heading of `docs/loops/board/pm.md` (create it with a one-line header if missing) |
| Evidence | `docs/loops/board/retro.md`, `journal.md`, `knowledge.md`, `git log`, `prs.js` |

## 1. Gate

`git fetch origin`. An `auto/pm-*` PR still open (`node .claude/skills/board-step/scripts/prs.js --prefix auto/pm-`) → reply its url into a new thread `PM <YYYY-MM-DD>`
in `#pm` ("last week's PM PR is still open"), post the board snapshot (§ Board snapshot) under it, and stop. The
human hasn't taken the last plan, so don't pile on another.

## 2. Read

Every card in `next/` (theme folders included),
`in-progress/`, `research/`, `someday/`, `suggested/`: header block plus the first section.
`goal.md`. The retro entries and journal since the last pass. Merged PRs since then, and the open
ones (`node .claude/skills/board-step/scripts/prs.js --fields
number,title,isDraft,statusCheckRollup,reviewDecision`).

## 3. Decide: five passes

Each one is a proposal. Nothing reaches `next/` or reorders it without the human merging the PR.

1. **Order.** Re-rank the Next table. Put the goal's cards first, then cards that unblock others
   (`**After:**` chains), bugs users hit, then cheap wins. A `manual` card never sits above a `ready`
   card that board-step can run, unless the goal says so. Give a one-line reason for each card that
   moves in the top 5.
2. **Epics.** Cluster the cards by outcome, not component (e.g. `offline-mode`,
   `import-formats`). Add or fix an `**Epic:** <slug>` header line on each card. An epic big enough to queue as a block can
   become a theme folder (`next/<slug>/` + its README index, README § Themes) — propose it, don't just move files. A card fits one
   epic or none. Flag duplicates and near-duplicates as a merge proposal.
3. **Discovery.** Propose at most three new cards, each from evidence you can cite:
   - a fix the human made after a loop PR that has no card;
   - a TODO comment with a named ceiling (`git grep -n 'TODO'` outside `docs/`);
   - a feature one surface has and another lacks, when `PRODUCT.md` says both should;
   - a repeat in the retro's Patterns lines that no card covers.

   New cards go in `someday/` from `TEMPLATE.md` with `**Auto:** needs-decision — promote to next?
   (proposed by board-pm)` and `**Origin:**` citing the evidence. No evidence, no card. Write each per
   `docs/loops/board/knowledge/cards.md` § Writing a card (verify-on-write).
4. **Health.** Flag each of these:
   - a card unchanged for 21+ days (`git log -1 --format=%cs -- <card>`);
   - a card that's `blocked` with no newer commit on its branch;
   - fewer than 3 `ready` cards in Next, which means proposing which `needs-decision` cards to answer first;
   - a card whose steps won't fit one board-step run (more than ~5 files across 3+ components, or
     several milestones), which gets a split into named sub-cards, written out. A split re-verifies
     each sub-card against current `origin/main` (cited lines, callers, Done-when) and sets its own
     `**Verified:**`; don't copy the parent's claims unchecked.
5. **Goal.** `goal.md` older than 7 days, or missing → ask for this week's focus (below). Otherwise
   say in one line how far last week's order moved toward it.

## 4. Act

Make the order, epic lines, merges, splits and new cards in one branch `auto/pm-<YYYY-MM-DD>` from
`origin/main`, as one commit `docs(board): pm <YYYY-MM-DD>`, after `node .claude/skills/board-step/scripts/card_check.js <cards>` prints no ERROR
for every card you wrote, split or edited. Open the PR with
`gh pr create --base main`. The body opens with the board snapshot, then one section per pass, each change citing its evidence,
and the top 5 of Next before and after. Don't add a footer.

Append to `docs/loops/board/pm.md` on `main` (commit `docs(board): pm log <YYYY-MM-DD>`, push),
six lines or fewer:

```
### <UTC timestamp> — pm
Goal: <goal.md line, or asked>
Order: <top 3 after>
Epics: <slug n/m done · …>
Discovered: <card names, or none> · Health: <flags, or none>
PR: <url> · Thread: <id, filled in § 5>
```

## Board snapshot

A read-only picture of the board as it stands on `main` today, before this run's PR. It goes in the PR
body (markdown tables) and in the § 5 thread. Open with one line: `Board as of <date>: <n> in the
works · <n> ready for board-step · <n> blocked · <n> manual · <n> suggested`. Then these tables, each
skipped when empty, each row one line:

| Table | Rows | Columns |
|---|---|---|
| **In the works** | `in-progress/` cards, plus each open PR (`auto/*` or a card's branch) | Card · Component · PR (`#n`) · State (`draft` / `CI red` / `review` / `ready to merge` / `blocked: <why>`) |
| **Ready for board-step** | `**Auto:** ready` cards whose `**After:**` cards are all done, in Next's order | Card · Component · Note |
| **Blocked** | ready cards waiting on an unfinished card | Card → waits on · what unblocks it |
| **Manual** | `**Auto:** manual` cards | Card · Who (`/board-attended`, or `you`: decision / device / fixture / account, or `external`) · What it needs |
| **Suggested** | `suggested/` cards | Card · Kind · Take (promote / merge into `<card>` / drop, one clause why) |

Note stale rows you notice (an index whose count disagrees with its folder, a card in two places) under
the tables, one line each, and fix them in the PR.

Discord renders no markdown tables. In the thread, put each table in a ``` code block as aligned
plain-text columns (cut the Note/Take column to ~50 chars), one table per message when they don't
fit 2000 chars together.

## 5. Ping

[`board-ping`](../skills/board-ping/SKILL.md), in `#pm`: `thread.js "PM <YYYY-MM-DD>" pm`. Open one new thread `PM <YYYY-MM-DD>`, write its id into the log entry's
`Thread:` field, commit and push (the sweep reads `goal` replies there). Then send messages of up to
2000 chars each:

```
## PM <YYYY-MM-DD>
<PR url>: merge to take the plan, comment to change it
**🎯 Goal** <goal, or "none set">
**📋 Next, top 5** 1. <card> — <why> · …
**🧩 Epics** <slug> <done>/<total> · …
**🔍 Discovered** <card> — <evidence> · …
**🩺 Health** <card> — <flag> · …
```

Then the board snapshot (§ Board snapshot), headed `## 🗂️ Board as of <date>`.

Then, when the goal is stale or missing:

```
## 🎯 Focus this week?
<2–3 options drawn from the epics, ⭐ on your pick>
-# Reply `goal <text>`
```

Discovered cards are `needs-decision`, so they show up in the next retro's ❓ Decisions. Don't number
them here as well.

Then stop.
