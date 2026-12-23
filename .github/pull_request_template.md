## What changed

## How it was checked
<!-- Commands run and their results. Failing-first: <k>/<m> new tests failed before the change. -->

## Blast radius
<!-- docs/change-safety.md, Rule 4. A docs- or tests-only PR writes "Level: low" and stops. -->
- Level: high | medium | low — <who breaks if it's wrong>
- Migration: none | expand (<what>) | contract/data (<what>, backup taken?)
- Order: <anything that must happen before or after the merge>
- Rollback: <how, and anything it doesn't undo>
- Verify on prod: <the exact check after deploy>

## Not checked
