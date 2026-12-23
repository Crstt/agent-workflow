# Board step — named cards (`/board-step <card> [card ...]`)

Read by [`SKILL.md`](SKILL.md) only when `$ARGUMENTS` is non-empty: the human is at the keyboard.
Everything in SKILL.md applies, except:

- **Which cards.** One to five names (with or without `.md` or a path). `select.js --names <card> ...`
  finds them in `next/`, `research/` or `in-progress/` (theme folders included) and returns them as
  the series in the order given (re-sorted only for an `**After:**`). Not found → print the closest
  names and stop. One name → a one-card series; add no companions.
- **An attended lane** in `**Component:**` → stop and tell the human to run `/board-attended <card>`
  on the machine it needs.
- **`**Auto:**` gate.** `ready` and `manual` are both fine. `needs-decision`, `blocked` or `waiting`
  → `AskUserQuestion` with the line's question; proceed only on an answer that resolves it, and
  write the answer into the card.
- **`**After:**`** not all in `done/` or earlier in the series → name them and `AskUserQuestion`
  whether to go ahead. The PR cap does not apply.
- **Stacking.** `stackCandidate` set → an open series PR shares components with these cards.
  `AskUserQuestion`: stack on it (recommended: `claim --stack-on <branch>`, PR based on it), or go
  from `main` anyway. Without a candidate, run from `main`. A scheduled run that fires meanwhile
  sees your claim and works around it. It never stops for it.
- **Resume.** Ignore other in-progress cards; if *these* are already claimed, continue them
  whatever the claim's age.
- **Questions** go straight to `AskUserQuestion` (it exists here) — no block, no Discord ping. Still
  block (SKILL.md § 9) if the human says to stop.
- **Exit:** print the § 11 summary; skip the Discord ping.
