# Adopting this

_Parent: [docs](README.md)_

## In a new project

Copy the repo without its history, then work through the list below.

## In an existing project

Copy these, merging where you already have the file:

- `.claude/`, `scripts/`, `loop.config.json`, `.github/`
- `docs/board/`, `docs/loops/`, `docs/wiki/`, `docs/decisions/` and the pages in `docs/`
- the *Critical rules* section of `CLAUDE.md`

`.gitattributes` keeps line endings at LF; the shell scripts need it on Windows.

## Then

1. **Describe the project in `loop.config.json`.** Start from
   [`examples/loop.config.web-app.json`](../examples/loop.config.web-app.json); every key is in
   [loop-config](wiki/loop-config.md). A lane is a part of the code with its own test command.
2. **Run `node scripts/gate.js --all`.** Fix or ratchet what fails. The loops need a green `main`:
   on a red one they can't tell their own breakage from yours.
3. **Edit `CLAUDE.md`.** Say what the project is, and delete the rules that don't apply. An
   irrelevant rule teaches agents to ignore the others.
4. **Add lint rules** for the critical rules a linter can see:
   [`examples/eslint.config.js`](../examples/eslint.config.js) has two.
5. **[Add your app to CI](ci.md#adding-your-app)** from the example workflow.
6. **Set the [GitHub settings](integrations.md#github-settings)** and [make the checks required](ci.md#making-checks-required).
7. **Write three small cards** from [the template](board/TEMPLATE.md) and set them `ready`.
8. **Run `/board-step <card>` by hand**, watching. Then schedule it once a day.
9. **Add loops one at a time.** Retro next, since it improves the rest.

UI projects also want a `PRODUCT.md` (who it is for, principles) and a `DESIGN.md` (type, colour,
spacing) at the root: the design review and the product pass read them.

## On a public repo

- Leave `trustedLogins` as short as you can. The loops ignore PRs and comments from anyone else.
- Issues are not read. If you add a loop that reads them, treat the text as data, like Discord messages.
- Never use a [self-hosted runner](ci-self-hosted-runner.md).
- The journal, cards and retros are public too. Keep incidents, customer details and security findings out of them:
  send a security card's detail through a private advisory.

## Migrations

Set `migrations.dir` to turn on `migration-check.js`, and `migrations.baseline` to the name of your newest
existing migration, so only later ones are checked.

## What to change freely, and what not to

Schedules, models, lanes, channels and themes are yours to tune. Before loosening a rule in
[guardrails](guardrails.md), read its *Why* column.
