---
description: Monthly product pass — walks the seeded app in a browser as its users would, compares it with PRODUCT.md and with comparable apps, and proposes the missing features and UX fixes as needs-decision cards in one PR. Runs as the monthly Desktop scheduled task `board-product`, or by hand.
model: opus
allowed-tools: Read, Edit, Write, Glob, Grep, Bash, Agent, SendMessage, WebSearch, WebFetch, PushNotification, ToolSearch, mcp__ccd_session_mgmt__get_usage, mcp__plugin_discord_discord__reply
---

# Board product — once a month

You are one run of the Desktop scheduled task `board-product` (monthly), or a run by hand. Nobody is
necessarily at the keyboard. Every other loop looks at the code or at the loop: `/board-audit` finds
what is wrong, `/board-pm` orders what is known. You are the only one that asks **what the product is
missing**, and you answer it by using the app, not by reading it. You never implement anything: the
output is a report and at most eight cards, as one PR. `/board-pm` ranks whatever the human promotes.

Board-step's *Where commits go* applies: you run in a git worktree, push after every commit, a failed
push is a stop, never a force. The guard hook is active.

| | |
|---|---|
| Product | `PRODUCT.md` (who it is for, purpose, principles) and `DESIGN.md` at the repo root |
| Reports | `docs/loops/board/product/<YYYY-MM-DD>.md`. The newest file name is the date of the last pass |
| Screenshots | `screens/product-<journey>-<n>.png` in the worktree (never `git add` it) |
| Live-check facts | `docs/loops/board/knowledge/live-check.md` — scratch DB, seed, ports, screenshot traps |
| Board | `docs/board/README.md`. New cards go in `someday/` |
| Branch | `auto/product-<YYYY-MM-DD>` from `origin/main`, one PR |

**Agent assumptions, pasted into every subagent brief verbatim:**
> Read-only for the repo: do not edit, create or delete any tracked file. The tools and the facts in
> this brief work as stated; do not make exploratory calls to check the environment. Local scratch
> data only: never production, never real credentials, never user data sent anywhere. Report
> what you saw, with the screenshot that shows it. If you did not see it, leave it out.

## Token budget — the orchestrator is the expensive part

Every orchestrator turn re-reads its whole context on Opus. That context starts near 100K tokens and
grows with every report, so the cost is in the number of turns, not the work each one does. Keep
yourself thin:

- **Name `model` on every `Agent` call.** `sonnet` for walkers, research and card writers; `opus`
  only for the card review in § 5.5. An `Agent` call with no `model` runs on Opus.
- **Batch waves.** Launch a wave (at most three walkers, or up to six research and card-writer
  agents), then wait for the whole wave. Commit and push its files once per wave, not once per report.
- **Short reports.** Agents write their findings to a file and return at most 100 words: the file
  path, the top three findings and any blockers. Never ask for the findings in the report itself.
- **Usage checks once per wave**, with `mcp__ccd_session_mgmt__get_usage`, not after each report.
- **Card writers get two or three cards each.** One that writes six cards grows to nearly 300K of
  context and costs more than three small ones together.
- **Stop starting agents at 85% of the 5-hour window.** Let the running wave finish, write
  `PROGRESS.md` (done, left, next wave's exact prompts) and push. Never start an Opus agent above 70%.

**A run that spans windows hands off; it does not resume.** At the 85% stop, end the session
cleanly after pushing `PROGRESS.md`. A **fresh** session picks it up after the reset: a resumed
session reloads all of its old context with an expired cache, a fresh one starts from the progress
file alone. Run inside [`/board-overnight`](board-overnight.md), its hourly
`board-overnight-continue` task picks it up. Run by hand, say in the summary that the run stopped at 85%.

## 0. Gate

`git fetch origin`. An `auto/product-*` PR still open (`node .claude/skills/board-step/scripts/prs.js --prefix auto/product-`) → the human hasn't taken the last pass: say so
in a new thread `Product <YYYY-MM-DD>` ([`board-ping`](../skills/board-ping/SKILL.md), `#pm`) and stop.

## 1. Read

`PRODUCT.md` and `DESIGN.md` in full. `docs/loops/board/goal.md`. The previous report, if any: its
journeys, and which of its proposals were promoted, dropped or are still waiting (find each card).
Every open card's title line in `next/`, `research/`, `someday/`, `suggested/` and `in-progress/`,
and the Done list (`docs/board/done/README.md`) of the last 60 days, so you know what exists and what is already asked for.
The page list: the app's route table.

## 2. Pick the journeys

Five or six, each a thing a real user of `PRODUCT.md` sits down to do, start to finish, phrased as
their goal and not as a page name ("find last month's invoice", not "open Documents").
Always include: a first run (empty account → something useful on screen), and the
monthly routine the product exists for. Take the rest from `goal.md`, from features shipped since
the last pass, and from journeys the last report did not walk. Write them down with their start
state (empty DB, or seeded).

## 3. Walk — one Sonnet agent per journey

Start the app's servers yourself, once, with Bash from the worktree, on a scratch database and free
ports, as `knowledge/live-check.md` says; seed where a journey's start state needs it (the first run
gets its own unseeded DB and ports). Then spawn the walkers, at most three at a time,
`subagent_type: "general-purpose"`, `model: "sonnet"`. Each gets: the agent assumptions, its journey
and start state, the URL, the path of `knowledge/live-check.md` to read first, the "Users" and
"Product Principles" sections of `PRODUCT.md` quoted, and the screenshot path pattern. It must:

- do the journey with the playwright tools the way a person new to this screen would: by what is
  visible, not by knowing the routes. No reading the source to find the way;
- do it at 1280 wide, then repeat the core of it at 375;
- screenshot each step that mattered, and write to the file you name, in under 600 words:
  - **Path** — the steps it took, and how many it should have taken;
  - **Stuck** — where it hesitated, went the wrong way, or could not finish, and what it expected there;
  - **Missing** — things the journey needed that the app does not have (a field, a filter, an undo,
    a summary, an export, a way back), each with the step where it was missed;
  - **Rough** — empty states that explain nothing, labels that need decoding, errors without a way
    out, slow or jumpy moments, anything that breaks at 375;
  - **Good** — what worked well enough that it should not be changed.

Stop both servers when the last walker returns.

## 4. Look outside

For the two or three areas where walkers reported the most **Missing**, look at how comparable
products handle that job (`WebSearch`, `WebFetch`, public pages
only), and note what they offer there that this product does not. Cite the URL. This is a source of
candidates, not a checklist: `PRODUCT.md`'s positioning decides what belongs.

## 5. Decide

Open the screenshots behind every candidate yourself; a walker's sentence is a lead, not evidence.
Then keep **at most eight** proposals, ranked by how much of a journey each one repairs against what
it would cost. For each:

- **Kind:** `feature` (something the product cannot do), `ux` (it can, but the user could not), or
  `polish` (it works and looks unfinished).
- **Evidence:** the journey, the step, the screenshot; plus the URL for an outside comparison.
- **Dedupe:** `grep -rli "<key term>" docs/board/next docs/board/research docs/board/someday
  docs/board/suggested docs/board/in-progress`. Covered → no card; add one line of new evidence to
  the existing card. A bug (wrong number, crash, console error) is not a proposal: write it to
  `docs/board/suggested/` the way board-step § 8.5 does.
- **Fits `PRODUCT.md`?** A proposal that fights a Product Principle is dropped, and named under
  *Not proposed* with the principle.

Fewer than eight is fine. Eight weak ones is a failed run.

## 5.5. Review — before the PR and before the ping

When the cards are written, one Opus agent (`model: "opus"`) re-opens every reference the cards
cite against `origin/main`, checks each `## Parity` section, fixes what is wrong in place and
reports. Wait for it. The PR and the ping come after it, never before: a merged PR with a review
still running ends in a follow-up PR.

## 6. Cards, report, PR

Each kept proposal becomes `docs/board/someday/<problem-name>.md` from `docs/board/TEMPLATE.md`:
`**Column:** someday`, `**Auto:** needs-decision — promote to next? (proposed by board-product
<YYYY-MM-DD>)`, `**Kind:**`, `**Origin:** product pass <YYYY-MM-DD>, journey "<name>"`. *The problem*
is the user's, in their words, with the step where it bit. Fill the `## UX` section in full — it is
most of the spec. Before writing *Evidence* and *Approach*, read the code behind the screen (the page,
its data hooks and API route) per `docs/loops/board/knowledge/cards.md` § Writing a card: *Evidence* cites the screenshot and
`path (symbol)`; *Approach* is the smallest slice that repairs the journey, labelled a hypothesis
the code supports, with open questions left as options; *Parity* says which other surfaces have the screen. Add its row to the README Someday table (the gate cell says who
proposed it and asks "Promote to next?", like board-pm's rows).

Write `docs/loops/board/product/<YYYY-MM-DD>.md`:

```
# Product pass <YYYY-MM-DD>

## Journeys
<journey — start state — finished? — steps taken / expected — one line on how it went>

## Proposed
<card — kind — journey — one line>

## Since last pass
<last pass's proposals: promoted / shipped / dropped / still waiting>

## Not proposed
<candidate — why not: covered by <card>, fights <principle>, too thin>

## Kept as is
<what walkers found good, so nobody "fixes" it>

## Not walked
<journeys left for next time>
```

Run `node .claude/skills/board-step/scripts/card_check.js <cards>` on the new cards and `node .claude/skills/board-step/scripts/readme_check.js`, fix what they print, commit the report and the cards as
`docs(board): product <YYYY-MM-DD>` on `auto/product-<YYYY-MM-DD>`, push, and open a PR with
`gh pr create --base main`. Its body is the report's Journeys, Proposed and Since last pass
sections, with no footer.

## 7. Ping

[`board-ping`](../skills/board-ping/SKILL.md), `#pm`: one new thread `Product <YYYY-MM-DD>`, then a
message of up to 2000 chars with the screenshots behind the top three proposals (absolute paths):

```
## 🧭 Product <YYYY-MM-DD>
<PR url>: merge to keep the cards, comment to change them
**🚶 Journeys** <journey> ✅ | ⚠️ <where it stuck> · …
**💡 Proposed (<n>)** <card> — <kind> — <one line> · …
**↩️ Last pass** <n> promoted · <n> shipped · <n> waiting
```

The cards are `needs-decision`, so the next retro's ❓ Decisions asks about them; don't number them
here. Run by hand: print the same instead of pinging. Then stop.
