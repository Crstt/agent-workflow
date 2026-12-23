# Knowledge — Tests

_Index: [knowledge](../knowledge.md) · curated, not appended · add your suites' facts here_

- `gh pr checks <n>` is the evidence. A job far past its usual time is a hang, not a slow runner; every
  job needs `timeout-minutes`.
- Checks can look green before every workflow has registered. Confirm with `gh pr checks <n> --watch`.
- Implementers run only their own suites. The orchestrator runs the full lane once the tree is quiet.
- Before blaming a change, run the failing test on clean `origin/main`. Failing there too means a card, not a fix here.
- A flake gets a card with its failing output. Rerunning until green hides it.
- **Failing-first:** a suite that can't load shows as failed but runs no assertion. That is unproven.
- Tests that pin file paths break when code moves behind a re-export. Point them at the new file.
- Test guards and parsers with real-shaped data: masked numbers, wrapped lines, decimal commas, times in date columns.
- In a UI test, wait for the exact enabled button. A disabled button with similar text makes the click do nothing.
