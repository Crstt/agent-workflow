# Wiki — how the code works today

_Parent: [docs](../README.md)_

The domain rules and design reasons that no name, type or test can carry. It replaces long code
comments: code keeps at most a one-line pointer here.

**Updated in the same PR as the code.** A page that disagrees with the code is a bug: fix one of them.

| Folder | Answers | Changes when |
|---|---|---|
| `wiki/` | How does it work now, and what must stay true? | The code changes |
| [`decisions/`](../decisions/README.md) | Why this over the alternatives? | A new decision replaces it |
| [`board/done/`](../board/done/README.md) | What happened in one piece of work? | Never |

Write pages from the code, not from old comments. Name the files and tests a page relies on. Give every
section a stable heading, so a pointer can link to it. Use `domain/` for rules that cut across the code and
`modules/` for one area each.

## Index

| Page | Covers |
|---|---|
| [loop-config](loop-config.md) | Every key of `loop.config.json` |
| [loop-scripts](loop-scripts.md) | What each board script does, prints and guarantees |
