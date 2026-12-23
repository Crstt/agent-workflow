# Board loop — knowledge

_Parent: [docs](../../README.md) · Protocol: `.claude/skills/board-step/SKILL.md`_

Facts a run would otherwise pay to rediscover, one file per reader. **Curated, not appended:** a run
that finds a line wrong replaces or deletes it. What happened to one card goes in its Resolution; history
goes in the [journal](journal.md).

Read only your rows. Hand a subagent its file by path instead of quoting lines into the brief.

| File | What is in it | Who reads it |
|---|---|---|
| [tools](knowledge/tools.md) | Worktrees, shells, git traps, what unattended runs can't do | every orchestrator, every run |
| [cards](knowledge/cards.md) | Verify-on-write, sizing, drift | every orchestrator, verifiers, every card author |
| [tests](knowledge/tests.md) | CI, running suites, failing-first, flakes | implementers, the orchestrator at the gate |
| [frontend](knowledge/frontend.md) | The interface bar and common traps | UI implementers, the design reviewer |
| [live-check](knowledge/live-check.md) | Servers, seeds, selectors, screenshots | whoever writes a live-check spec |

A new fact goes in the file of whoever would have needed it. Keep each under about 40 lines: once an
incident has taught its rule, keep the rule and drop the story.
