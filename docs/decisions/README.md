# Decisions

_Parent: [docs](../README.md)_

One file per decision that would be expensive to reverse, or that someone will ask about again.

| Decision | Date | Status |
|---|---|---|
| [One config file for project facts](one-config-file.md) | 2026-12-23 | Active |

## Adding one

Create `<topic>.md` with this shape, then add its row:

```markdown
# Decision: <title>

**Date:** YYYY-MM-DD
**Status:** Active | Deferred | Superseded by <link>

## Decision
## Why
## Alternatives considered
## What would change our mind
```

A decision is not edited once made. A new one replaces it and links back.
