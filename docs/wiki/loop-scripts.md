# The loop scripts

_Parent: [wiki](README.md) · In `.claude/skills/board-step/scripts/` · Tests in `__tests__/`_

Run them from the repo root with Node. They have no dependencies beyond Git, and `gh` where noted.

## board

`board.js` does all bookkeeping. Commands can be repeated safely, and each prints what it did.

| Command | Does |
|---|---|
| `claim <card…> [--branch b] [--stack-on b]` | Moves cards to `in-progress/` on `main` (the lock), then creates and pushes the work branch |
| `restack` | For each open stacked PR whose parent merged: points it at `main`, then merges its base in. Never rebases |
| `close <card> --pr <n> --resolution-file <f>` | On the PR branch: writes the Resolution, moves the card to `done/`, repoints links |
| `block <card> --reason "…" [--branch b]` | Returns the card to its column on `main` as `blocked` |
| `block <card> --unclaim` | Returns it with its `**Auto:**` line unchanged |
| `suggest --file <card.md>` | Adds a card and its row to `suggested/` on `main` |
| `record --entry-file <f>` | Adds the journal entry, and moves merged cards' rows to Done |
| `ci <pr> [--timeout <min>]` | Waits for the checks: `CI green`, `red` or `timeout`. Exits 0 only on green. Needs `gh` |

Commits to `main` are made in a temporary worktree at `origin/main`, limited to `docs/`, and never forced.
A push that loses a race is redone once from a fresh `origin/main`. Uncommitted edits to the cards being
moved travel with the commit.

After a merge a card is in `done/` while its row is still under In progress. That is normal: `record`
moves it, and `readme_check` accepts it.

## card_check

Checks cards against the template and the code they cite. With no arguments it checks every open card.
`ERROR` (exit 1): a missing file or symbol, no *Done when*, a `ready` card that can't be checked
locally or needs a person, a component in no lane, an unknown `**After:**` card. `STALE`: never
verified, verified more than 7 days ago, or a cited file changed since.

## select

Prints one JSON line: `{"action":"run|idle|resume|stop","reason","series","stackOn","openPrs","fence"}`.
It stops on a dirty tree, resumes a series whose run died (a claim over 90 minutes old with no PR),
avoids components held by open PRs, and stacks on one when nothing else is free. A large card runs
alone; two medium cards end a series.

## prs

The only way the loops see pull requests. It returns PRs from this repo's own branches, by a login in
`trustedLogins`, and nothing from forks or strangers. `--feedback <pr>` returns the trusted reviews, comments and
inline comments, and only counts the rest. A test fails if another script or skill asks GitHub directly.

## triage

Lists the cards `/board-decide` asks about, checked as if they were already promoted, and marks the
ones that need a verifier first.

## readme_check

Every open card has exactly one row in the right table, every row's card exists, each Auto cell matches
its card, and the Done list is well formed. Also runs `card_check`.

## redo_scan

Finds human fixes to loop work: for each non-loop `fix:` commit, the loop PR that last touched the
changed lines, if it merged within 14 days. It starts from the fix, so a late one is still caught.

## run_summary

Condenses run transcripts in `~/.claude/projects` to a few lines each: outcome, minutes, tokens per
agent, errors. The retro reads these and never a raw transcript.

## step_ledger

For each step (verify, review, design, live, CI) over 30 days: runs, catches, false alarms, tokens, and
bugs that got past it. It is how the retro decides whether a step earns its cost.

## sweep_check

Lists Discord threads with an answer nobody has applied yet: a human message after the bot's last `→`
reply. `--intake` does the same for the intake channels. The cheap check runs first, so an agent
starts only when there is something to do.

## thread

`thread.js "<title>" [channel]` opens a thread, mentions the human and prints its id.
`thread_cleanup.js` archives threads whose linked PRs are all merged or closed.

## notify

`notify.sh "<message>" [png…]` posts to the webhook in `~/.board-discord-webhook`, with up to 10 images.
Without that file it does nothing.

## live_check

`live_check.mjs <spec.json>` prints `LIVE pass` or `LIVE fail` and one line per failure.

```json
{
  "seed": true,
  "theme": "both",
  "viewports": [[1440, 900], [390, 844]],
  "steps": [
    { "goto": "/items" },
    { "click": "button:text-is('Add')" },
    { "fill": "input[name=title]", "value": "Milk" },
    { "key": "Enter" },
    { "expectText": "Milk" },
    { "screenshot": "items-added" }
  ]
}
```

Other steps: `nav` (click a visible link by name), `upload` with `files`, `expectNoText`,
`expectVisible`, `expectCount` with `count`, and `expectMinSize` (visible controls under that many pixels).
`baseUrl` in the spec uses an app that is already running. `screensDir` changes where screenshots go;
the default is `docs/loops/board/screens/`, which Git ignores. A page error fails the check; console
errors are warnings. Every screenshot is tested for a blank page by `blank_check.py`.
`PLAYWRIGHT_MODULE` picks a specific Playwright.
