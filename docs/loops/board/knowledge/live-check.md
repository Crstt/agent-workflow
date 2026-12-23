# Knowledge — Live check

_Index: [knowledge](../knowledge.md) · curated, not appended · spec format: [loop-scripts](../../../wiki/loop-scripts.md#live_check)_

- Never run it while an implementer is editing the UI: the server serves the working tree.
- Steps run once per viewport and theme on one database. Put a step that changes data in its own
  single-viewport spec.
- `expectText` ignores case and matches anywhere, the navigation included. Scope a check with a selector.
- The first match can be hidden on a phone. Add `>> visible=true`.
- An unknown route takes a blank screenshot. Check the route table first.
- Reuse a screenshot name and the later shot replaces the first.
- Real apps use curly apostrophes. Assert a fragment without one.
- To show an error state, use a Playwright script that fulfils the request with a 500.
