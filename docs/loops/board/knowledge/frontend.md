# Knowledge — Frontend

_Index: [knowledge](../knowledge.md) · curated, not appended · add your product's bar here_

- Ship the finished form, not a plain first cut: progress on checklists, segmented switches for modes,
  row actions on hover and focus but always shown on touch, focus kept for repeated adds.
- `scrollWidth` equals `clientWidth` at 375px. A mismatch means something overflows.
- Anything fixed to the bottom leaves room for the phone's tab bar, and overlays sit above it.
- Keeping an element mounted for an exit animation keeps its focused field alive: a save-on-blur field can fire
  on Escape.
- Adjusting state during render because a prop changed loops forever when the caller passes a new array
  each time. Compare an id, not the object.
- Lazy loading keeps the first chunk small but never lowers the total bundle.
