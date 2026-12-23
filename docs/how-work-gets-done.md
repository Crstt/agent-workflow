# How work gets done

_Parent: [docs](README.md)_

## The life of a card

One card is one Markdown file with one problem in it. Its folder is its status.

```
seen ──► suggested/ ──┐
asked ─► someday/ ────┼─► next/ ──► in-progress/ ──► PR ──► merge ──► done/
unknown ► research/ ──┘     ▲            │           (human)
                            └─ blocked ──┘
```

1. **Written.** Whoever writes a card opens the code behind every claim and records the commit it
   was checked against ([verify-on-write](loops/board/knowledge/cards.md#writing-a-card-verify-on-write)).
   `card_check.js` rejects a card that cites a missing file or symbol, or has no *Done when*.
2. **Decided.** A card with an open question is `needs-decision`. The human answers in Discord
   (`1a 2b`) or with `/board-decide`. Only the human makes a card `ready`.
3. **Ordered.** Row order in the [board](board/README.md) is the queue.
4. **Picked.** `select.js` takes the first `ready` card whose dependencies are done, then adds up to
   four that one tester can try in the same sitting. That is a **series**: one branch, one PR.
5. **Verified again.** A cheap agent checks each card against today's `main` before anything is
   built. A wrong card is corrected; one already shipped is dropped.
6. **Claimed.** `board.js claim` moves the cards on `main`. That push is the lock.
7. **Built**, one card at a time, one commit each, tests first.
8. **Checked** (next section), then opened as a PR with its evidence.
9. **Merged by the human.** Always. Auto-merge stays off.
10. **Closed.** The card moves to `done/` with a *Resolution*: what shipped, and what the card got wrong.

## The checks between code and PR

| Step | Who | What it proves |
|---|---|---|
| Lane gate | script, `gate.js` | Lint, tests, build and size pass |
| Failing-first | orchestrator | Each new test fails without the change, so it tests something |
| Review | a separate Opus agent | Correctness, data leaks, cross-card effects, honest blast radius |
| Comment review | `comment-sicko` | Comments follow the rule; true design reasons move to the wiki |
| Live check | script, `live_check.mjs` | The real page works at phone and desktop width, in both themes |
| Design review | an Opus agent with the screenshots | It matches the product's design rules |
| CI | GitHub Actions | It also works on a clean machine |
| Fix re-read | the same reviewer | The last round of fixes didn't add a bug |

The agent that wrote the code never reviews it, and an agent's "tests pass" is not evidence: the
orchestrator runs the gate itself.

**Do the steps earn their cost?** The retro asks this every time, from data. Over one 30-day window on the
source project:

| Step | Runs | Problems caught |
|---|---|---|
| Verification | 126 | 223 |
| Code review | 124 | 206 |
| Design review | 64 | 153 |
| Live check | 95 | 16 |
| CI | 130 | 28 |

A step that
catches nothing gets narrowed, made cheaper or dropped.

## The loops

Each is a scheduled task whose whole prompt is: *Invoke the `<name>` skill with the Skill tool and
follow its instructions exactly.* The schedules are the source project's; change them to fit yours.

| Loop | When | What it does | Its output |
|---|---|---|---|
| [board-step](../.claude/skills/board-step/SKILL.md) | `0 0,4,16,20 * * *` | Builds the next series; grooms one card when nothing is ready | One PR |
| [board-retro](../.claude/commands/board-retro.md) | `0 3 * * 1,4` | Studies recent runs and the human's fixes; improves the loop | Knowledge edits, a protocol PR, the decisions digest |
| [board-pm](../.claude/commands/board-pm.md) | `0 6 * * 1` | Re-orders Next, groups epics, flags unhealthy cards | One PR |
| [board-audit](../.claude/commands/board-audit.md) | `0 5 1 * *` | Structure, rules, security, performance, wiki drift | A report and cards |
| [board-product](../.claude/commands/board-product.md) | monthly | Uses the app as its users would; proposes what is missing | A report and at most 8 cards |
| [board-overnight](../.claude/commands/board-overnight.md) | `5 23 * * 4`, then `35 0-7 * * 5` with `continue` | Spends usage that would expire: flaky tests, missing tests, dependency bumps | PRs and cards |
| [board-intake](../.claude/commands/board-intake.md) | started by the retro | Turns Discord messages into cards | Cards |
| [board-decide](../.claude/commands/board-decide.md) | by hand, or a sweep in each run | Applies the human's answers | Cards made `ready`, moved or dropped |
| [board-attended](../.claude/skills/board-attended/SKILL.md) | by hand | Builds cards that need a human's machine | One PR |

A run does one thing and exits. The next run starts fresh from what is on disk and pushed, so a
crash costs one run and never the state.

## Who does what

| | Does | Never does |
|---|---|---|
| **Human** | Decides, sets the weekly goal, merges, checks production, raises a budget or loosens a rule | — |
| **Orchestrator** (Opus) | Picks, briefs, runs the gate, confirms findings, opens the PR | Merges, force-pushes, marks a card `ready` |
| **Implementer** (Sonnet; Opus for new UI) | Writes one card with its tests | Switches branch, pushes, widens the scope |
| **Reviewer** (Opus) | Finds bugs in a diff it did not write | Edits code |
| **Verifier, sweeper** (Haiku; Sonnet when a card is stale) | Checks a card against `main`; applies answers | Redesigns the approach |
| **Scripts** | Everything mechanical: selection, claims, links, screenshots | — |

When a script can do a step, it does: a script costs nothing per run and gives the same answer twice.

## The human's week

- Answer the decisions that arrive in Discord. Each can be decided from a phone, without opening the card.
- Merge or comment on PRs. A comment or a follow-up fix is data the retro learns from.
- Merge the Monday planning PR, or change it, and set the goal: `goal <text>`.
- After a high-risk merge, run the PR's *Verify on prod* line.

## Where knowledge goes

| You learned | It goes in |
|---|---|
| A rule every change must follow | `CLAUDE.md`, with a check that enforces it |
| How the code behaves and why it must | [`wiki/`](wiki/README.md) |
| Why one option beat another | [`decisions/`](decisions/README.md) |
| A trap in the tools or tests | [`loops/board/knowledge/`](loops/board/knowledge.md) |
| What happened in one piece of work | The card's *Resolution* |
| Work outside the current card | A `suggested/` card, never only a PR comment |
