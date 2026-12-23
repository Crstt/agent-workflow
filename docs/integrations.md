# Integrations

_Parent: [docs](README.md)_

Only Git, Node 22 and GitHub are required. Everything else can be added later; what happens without it
is in the last column.

| Tool | Used for | Setup | Without it |
|---|---|---|---|
| **GitHub** and `gh` | PRs, CI results, restacking | `gh auth login` | Required |
| **Claude Code Desktop** | Scheduled tasks, usage limits | [below](#scheduled-tasks) | Run the skills by hand |
| **Discord** | Pings, decisions, intake | [below](#discord) | Messages print in the run's output |
| **Playwright** | The live check | [below](#live-check) | The live check fails its setup; UI is unchecked |
| **gitleaks** | Secret scan | None: pinned download in `scripts/secret-scan.sh` | Required in CI |
| **feature-dev plugin** | `feature-dev:code-reviewer`, the review agent | Install the plugin | Brief a `general-purpose` agent with the same questions |
| **Self-hosted runner** | Free CI minutes on a private repo | [ci-self-hosted-runner](ci-self-hosted-runner.md) | GitHub's runners |
| **A design skill** | Design rules checked on each edit | Your choice | The design review step still runs |

## GitHub settings

- Automatically delete head branches: **on**. Stacked PRs depend on it.
- Auto-merge: **off**.
- Protect `main` where your plan allows it: [making checks required](ci.md#making-checks-required) has the
  rulesets, and what to do without them.

## Scheduled tasks

Create one local scheduled task per loop in Claude Code Desktop, in this repo, with the schedule from
[how work gets done](how-work-gets-done.md#the-loops) and this prompt:

> Invoke the `board-step` skill with the Skill tool and follow its instructions exactly.

- Name the task after the loop (`board-step`, …): the guard and the run summaries recognise that name.
- Run each task in its own worktree.
- `board-overnight` belongs just before your weekly usage reset; `board-overnight-continue` runs hourly
  after it with the argument `continue`.
- Start with `board-step` alone. Add the retro after a week, then the rest.

## Discord

1. Create a server with the channels you want: `claude` for the default, and optionally `retro`, `pm`,
   `suggested`, plus intake channels such as `bugs` and `ideas`.
2. Create a bot with *View Channels*, *Send Messages*, *Create Public Threads*, *Send Messages in Threads*,
   *Read Message History*, *Add Reactions*, *Attach Files* and *Manage Threads*. Turn on the Message
   Content intent.
3. Install the Discord plugin and save the token with its configure skill. The scripts read the same
   file: `~/.claude/channels/discord/.env`. The token never goes in the repo.
4. Put the channel ids and your user id in `loop.config.json` under `discord`.
5. Optional fallback: a webhook URL in `~/.board-discord-webhook`, used when the bot fails.

Answers arrive as thread replies. The next run's sweep applies them and confirms with a `→` line.

## Live check

`live_check.mjs` starts the servers in `liveCheck`, seeds a scratch database, walks a JSON spec at
desktop and phone width in one or both themes, and stops what it started. It uses the project's
Playwright if there is one, else a pinned `playwright-core` from the npx cache with an installed
Chrome or Edge. The blank-screenshot test needs Python with Pillow and warns when it can't run. Spec format:
[loop-scripts](wiki/loop-scripts.md#live_check).
