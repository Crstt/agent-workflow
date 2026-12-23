# Knowledge — Tools

_Index: [knowledge](../knowledge.md) · curated, not appended · add your machine's facts here_

## Worktrees and dependencies

- Linked `node_modules` share one copy. Remove the link **before** `npm ci`, or it empties the primary's copy.
- On Windows create junctions from PowerShell and remove them with `cmd //c rmdir <link>`. A recursive
  delete follows the link.
- A failed `npm ci` can leave a partial folder that looks installed. Check that the test runner exists.
- Skills load from the primary checkout, which may sit on an old branch. When its copy differs from the
  worktree's, follow the worktree's.

## Shells and git

- Prefer `git -C`, `npm --prefix` or absolute paths to `cd <dir> && …`: permission checks judge one
  command at a time.
- In PowerShell, `find` and `sort` are the Windows tools. Run Unix pipelines in Bash.
- Pass long text to commands through a file. Windows programs can mangle UTF-8 arguments.
- New shell scripts need `git add --chmod=+x`, or call them through `bash`.

## What an unattended run can't do

- Ask a question. Discord is the channel: build what you can, then block on just the question.
- Read dashboards that need a sign-in. Say so instead of guessing.

## Board bookkeeping

- `board.js` moves cards and rows. Never edit columns or rows by hand in a run.
- Verifiers share one worktree: brief them never to `git checkout` or `git restore` a file.
- Let the Discord sweep finish before claiming; it uses the same worktree.
- On a stacked series the claim is on `main`, not on the work branch. Give reviewers the cards from
  `git show origin/main:<card>`.
