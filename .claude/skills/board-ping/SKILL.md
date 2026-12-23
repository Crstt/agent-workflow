---
name: board-ping
description: How the board loops (board-step, board-attended, board-retro, board-pm, board-audit, board-product) message the human on Discord — one new thread per run in #claude, the message and screenshots posted into it, webhook fallback. Read it before the first ping of a run.
---

# Pinging the human

One new thread per run on the Discord server in `loop.config.json`. A second ping in the same run reuses that thread.
The channel depends on the loop:

| Channel | Who posts there |
|---|---|
| `#claude` (default) | board-step, board-attended, board-audit, board-intake |
| `#retro` | board-retro's digest and its decisions |
| `#pm` | board-pm's weekly pass, its board snapshot and its `goal` question; board-product's monthly pass |
| `#suggested` | suggested-card review threads (cards in `docs/board/suggested/`) |

1. **Open the thread.** `node .claude/skills/board-step/scripts/thread.js "<title>" [retro|suggested|pm]`
   prints the thread id; leave the channel off for `#claude`. The caller picks the title (`<card>: <outcome>`, `PM <YYYY-MM-DD>`, `Audit <YYYY-MM-DD>`, …);
   the script cuts it to 100 chars and @-mentions the human so the thread pushes to their phone.
2. **Post.** `mcp__plugin_discord_discord__reply` with `chat_id` = that id and the message as
   `text`, up to 2000 chars per message (send several for more). Screenshots go in `files`: absolute paths, at most 10, no
   globs. List them with `ls` first.
3. **Fallback.** If the script or the tool fails, run
   `bash .claude/skills/board-step/scripts/notify.sh "<text>" [png...]`, which posts the message to
   the webhook in `#claude` itself, with no thread, whichever channel the run meant to use.

Threads aren't deleted. Board-step's § 1 runs `thread_cleanup.js`, which archives a `#claude` or `#pm`
thread once every PR linked in it is merged or closed, so put the PR url in the thread. A new
message reopens an archived thread.

No Discord configured (`discord.channels` empty) → print the message in the run's output instead.

A failed ping is a NOTES line in the run's log, never a block or a stop.
