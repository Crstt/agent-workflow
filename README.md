# agent-workflow

How coding agents and one human ship good code together: a board of small verified cards, scheduled
loops that build them, and guardrails that make the easy path the safe one. It is a project-neutral
version of a setup that has run daily on a production app.

**Status.** The scripts and checks are tested. This generalized version has not yet been run through a full
scheduled loop, and its Discord scripts have not been used against a real server. Try one small card by
hand first.

**The idea.** The human decides what is worth doing and merges every pull request. Agents verify,
write, review, test and propose. Everything they need is in files in the repo, so any run can stop
and the next one can carry on.

## Start here

| Read | For |
|---|---|
| [docs/how-work-gets-done.md](docs/how-work-gets-done.md) | The life of a card, the loops, who does what, what evidence each step leaves |
| [docs/guardrails.md](docs/guardrails.md) | Every rule: what enforces it, and the failure that taught it |
| [docs/coding-rules.md](docs/coding-rules.md) | The rules for code, comments, tests and commits |
| [docs/change-safety.md](docs/change-safety.md) | Blast radius, migrations, rollout, rollback |
| [docs/ci.md](docs/ci.md) | What CI checks, adding your app, making checks required |
| [docs/integrations.md](docs/integrations.md) | GitHub, Discord, scheduled tasks, Playwright, CI runner |
| [docs/adopting.md](docs/adopting.md) | Putting this in a new or existing project |

## What is where

```
CLAUDE.md                    the short rules every agent loads
loop.config.json             the only file with project facts: lanes, gates, channels, live check
.claude/
  settings.json              hooks: the loop guard and the comment guard
  agents/comment-sicko.md    the comment reviewer
  commands/board-*.md        retro, pm, audit, product, overnight, decide, intake
  skills/board-step/         the main loop and its scripts
  skills/board-attended/     the same work, with a human at the machine
  skills/board-ping/         how loops message the human
.github/                     CI, secret scan, audit ratchet, PR template
docs/board/                  the board: one folder per column, one file per card
docs/loops/board/            the loops' memory: journal, retros, decisions, knowledge
docs/wiki/                   how the code works today
docs/decisions/              why it was built this way
examples/                    a web-app config and CI workflow, rulesets, lint config, bundle budget
scripts/                     the guards and checks
```

## Try it

```bash
node scripts/test.js                                        # the harness's own tests
node scripts/gate.js --all                                  # every lane's gate
node .claude/skills/board-step/scripts/select.js            # what the next run would pick
```

Needs Node 22+, git and the GitHub CLI. No packages to install.

## License

[MIT](LICENSE). `comment-sicko` is adapted from [cursor/plugins](https://github.com/cursor/plugins), MIT © Lauren Tan;
its license is [next to the file](.claude/agents/comment-sicko.LICENSE).
