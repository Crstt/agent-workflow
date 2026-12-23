# `loop.config.json`

_Parent: [wiki](README.md) · Read by `.claude/skills/board-step/scripts/config.js`_

The only file with project facts. `LOOP_CONFIG=<path>` points the scripts at another one; the tests use
that to run against [the web-app example](../../examples/loop.config.web-app.json).

| Key | Meaning |
|---|---|
| `repo` | `owner/name` on GitHub. The name also finds this project's run transcripts |
| `trustedLogins` | GitHub logins whose PRs and comments the loops act on. Default: the owner in `repo`. Add the loops' own account if it differs, and set it when `repo` belongs to an organization |
| `maxBranch` | Longest branch name `board.js` creates. Some preview hosts reject long ones |
| `lanes.<name>.components` | `**Component:**` words, lower case, that belong to the lane |
| `lanes.<name>.paths` | Path prefixes. The **longest** match decides a file's lane, so lanes can nest |
| `lanes.<name>.gate` | Commands that must all pass, run from the repo root |
| `lanes.<name>.attended` | `{ theme, needs }`: the lane needs a person. Its cards live in `next/<theme>/` and only `/board-attended` takes them |
| `packageRoots` | Folders a card's path may be relative to; also searched for Playwright |
| `largeWhen` | Regex on a card's *Approach*. A match makes the card large, so it runs alone |
| `notLocallyCheckable` | Regex on *Done when*. A match means the card can't be `ready` |
| `auditBaseline` | Accepted high and critical advisories for each package folder |
| `migrations.dir` | Folder `migration-check.js` reads. Empty turns the check off |
| `migrations.baseline` | Newest existing migration's file name. Only later names are checked |
| `discord.mentionUserId` | Who is mentioned in a new thread |
| `discord.channels` | Ids for `claude`, `retro`, `pm`, `suggested` |
| `discord.intake` | Ids of channels whose messages become cards; the name `bugs` makes bug cards |
| `liveCheck` | How to start the app for the live check, or `null` |

## `liveCheck`

- `servers[]`: `name`, `cwd`, `command` (an array), `env`, and `ready`, a URL that answers once it is up.
  They start in order, each on a free port.
- `seed`: `cwd`, `command`, `env`. Runs after the servers when the spec says `"seed": true`.
- `baseUrl`: where the pages are. `localStorage`: values set before the first load.

Values can use `{port:<server name>}`, `{scratch}` (a new temporary folder) and, in `localStorage`, `{theme}`.
Point every database setting at `{scratch}`, so a check never touches real data.
