# Board

_Parent: [docs](../README.md) · How it works: [how-work-gets-done](../how-work-gets-done.md)_

The single index of live work. Bugs and features are the same kind of card: one Markdown file that
moves between column folders. Scripts read these tables, so keep their headings and columns.

| Column | Means |
|---|---|
| `suggested/` | Seen by a loop outside its own card. Not reviewed yet. |
| `next/` | Scope is known. Ready to pick up. |
| `in-progress/` | Claimed by a run or a person. |
| `research/` | A question must be answered first. The output is findings, not code. |
| `someday/` | Deferred on purpose, with the gate that would reopen it. |
| [`done/`](done/README.md) | Shipped. |

## Suggested

| Card | What | Kind | Component | Found by |
|---|---|---|---|---|

## Next

| Card | What | Component | Auto |
|---|---|---|---|

## In progress

| Card | What | Component | Auto |
|---|---|---|---|

## Research

| Card | The question |
|---|---|

## Someday

| Card | Gate that reopens it |
|---|---|

## The Auto line

| `**Auto:**` | Means | Who sets it |
|---|---|---|
| `ready` | A run may take it | Human |
| `needs-decision — <question>` | Waiting for an answer | Any author |
| `manual — <why>` | Needs a person or their machine | Any author |
| `blocked — <reason>` | A run failed on it; stays until a human clears it | Loop |
| `suggested — not yet reviewed` | In `suggested/` | Loop |

## Adding a card

1. Copy [TEMPLATE.md](TEMPLATE.md) into its column. Name the file for the problem, not a number:
   `export-drops-last-row.md`. Names are unique across the whole board.
2. Verify it as you write: [knowledge/cards](../loops/board/knowledge/cards.md#writing-a-card-verify-on-write).
3. Add its row to the table above, where it ranks.
4. Run `node .claude/skills/board-step/scripts/readme_check.js`.

By hand, a move between columns is `git mv` plus moving the row. The loops use `board.js`.

### Where a new row goes

Row order is the queue.

1. **Its table.** A card whose theme has an index goes in that index, otherwise the Next or Research table.
2. **After its dependencies**, and above any card that depends on it.
3. **By rank:** cards serving the [goal](../loops/board/goal.md), cards that unblock others, bugs users
   hit, cheap wins, the rest. Place it below the last row that ranks the same, so new cards queue behind equals.
4. **Next to its epic**, among equals.
5. A `needs-decision` card takes the place it would have once ready. Not sure: the bottom.

Only the human or `/board-pm` moves an existing row up. A high security finding may go first.

## Themes

A group of cards that form one section of work can share a subfolder: `<column>/<theme>/<card>.md`.

- `next/<theme>/README.md` is its ordered index, with the same columns as Next. The main table has one row
  linking the index, and the index's rows count as if they stood in that place.
- A card keeps its theme folder in every column. Once claimed, its row is in the main In progress table.
- An index with no rows left is deleted with its main row.
- An attended lane's cards live in the theme named by its `attended.theme` in `loop.config.json`.
