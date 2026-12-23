# Coding rules

_Parent: [docs](README.md)_

The short form is in the root `CLAUDE.md`. This page is the detail for people, implementers and reviewers.

## Comments

**Delete by default.** A comment stays only if it is one of these:

1. a license header;
2. behaviour forced by an outside library, platform, vendor or protocol that we can't change;
3. a directive a linter, tool or test reads (`// contract-migration: …`);
4. documentation of a public API, `@openapi` blocks included;
5. an issue or RFC link that explains a constraint code can't express;
6. a one-line pointer to a `docs/wiki/` page.

Everything else has a better home:

| The comment says | Do this instead |
|---|---|
| what the code does | Rename or extract until it reads that way |
| "must stay in sync with X" | Share the module, or write a test that compares them |
| "don't change this, it breaks Y" | Write the test that fails when Y breaks |
| a domain rule or design reason | A `docs/wiki/` page, with a one-line pointer |
| why this PR did it this way | The PR description |
| what it used to do | Nothing. Git has it |

Existing comments are not a style to copy. A lint suppression that hides a real problem is not a
directive: fix the problem. The hook, the reviewer and the exceptions are in
[guardrails](guardrails.md#the-comment-guard).

## Structure

- **One reason to change per file.** Past about 400 lines for a component or 500 for a service, split
  it into sub-components, hooks, pure helpers or one module per concern.
- An `index.js` keeps the old export surface, so a split changes no caller.
- **Never grow a file that is over the limit.** Extract the part you touch; leave the rest.
- **Business logic and queries live in services.** Routes parse the request, call a service and send
  the result.
- **Extract the third copy**, or the second when a difference between copies would be a bug.
- Shared code that runs in several environments touches no environment-specific global at load.

## Data

- Every query is scoped to its owner, and the id comes from the request context.
- Visibility ("who may see it") and ownership ("whose is it") are different questions with one module each.
- A total shown in two places is computed in one. If the inputs are incomplete, show no figure rather
  than a wrong one.
- Get-or-create runs under a lock or a unique constraint. Check-then-insert races.
- Dates and time zones go through one helper. Run the suite once in a far time zone (UTC+14).
- Migrations follow [change-safety](change-safety.md).

## APIs

- Stay backward compatible with every client still in use: add fields; don't remove or repurpose them.
- Validate at the edge. Throw typed errors and let one handler format them.
- A foreign id in a URL or body is checked against the caller.

## Libraries

Use the established library for Markdown, dates, amounts, CSV and other formats. A hand-written
Markdown parser once had a regex that could hang the page, and a hand-written amount field misread decimal commas. A new dependency needs a reason in the PR.

## User interface

- Every data view has empty, loading and error states.
- It works at 375px, with a keyboard, and in both themes.
- Match the nearest existing component before inventing one.
- Reduced motion is respected.

## Tests

- **Failing first.** Turn each *Done when* line into a test, see it fail, then make it pass.
- Test behaviour through the public surface, not private helpers.
- Never delete, skip or loosen a failing test to go green. If it is wrong, say why in the PR.
- Test parsers against redacted real files. Synthetic ones only prove what you already thought of.
- A flaky test is a bug with its own card.
- A test never waits for a fixed time when it can wait for a condition.

## Commits and pull requests

- [Conventional Commits](https://www.conventionalcommits.org): `feat(scope): …`, `fix(scope): …`. One card, one commit.
- No AI attribution: no co-author trailer, no generated-by footer, no session links.
- The PR says what changed, how it was checked, its [blast radius](change-safety.md#rule-4--every-pr-says-it)
  and what was **not** checked.
- Docs that describe the changed behaviour change in the same PR.
- No secrets, personal data or real customer records in code, tests, cards or screenshots.
