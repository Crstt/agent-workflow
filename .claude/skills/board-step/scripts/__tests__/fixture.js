require('./env.js');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const git = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

const README = `# Board

## Suggested

| Card | What | Kind | Component | Found by |
|---|---|---|---|---|

## Next

| Card | What | Component | Auto |
|---|---|---|---|
| [alpha](next/alpha.md) | Alpha fix | Backend | ready |
| [theme/](next/theme/README.md) | Theme, 1 card | Frontend | ready |

## In progress

| Card | What | Component | Auto |
|---|---|---|---|

## Research

| Card | The question |
|---|---|
`;

const DONE = `# Done

## Done

[old](old.md) (old thing)
`;

const card = (title, h, body = '') => `# ${title}\n\n${Object.entries(h).map(([k, v]) => `**${k}:** ${v}`).join('\n')}\n\n---\n\n## The problem\n\nx\n\n## Evidence\n\n- e\n\n## Approach\n\na\n\n## Parity\n\n- n/a\n\n## Done when\n\n- a test\n${body}\n---\n\n## Resolution\n_(later)_\n`;

function makeRepo(extra = {}) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'boardfx-'));
  const origin = path.join(base, 'origin.git');
  const work = path.join(base, 'work');
  git(base, 'init', '--quiet', '--bare', '-b', 'main', origin);
  git(base, 'clone', '--quiet', origin, work);
  git(work, 'config', 'user.name', 'T'); git(work, 'config', 'user.email', 't@t');
  git(work, 'config', 'core.autocrlf', 'false');
  git(work, 'checkout', '--quiet', '-b', 'main');
  const files = {
    'docs/board/README.md': README.replace(/\n/g, '\r\n'),
    'docs/board/next/alpha.md': card('Alpha', { Column: 'next', Component: 'Backend', Auto: 'ready', After: 'none' }),
    'docs/board/next/theme/README.md': '# Theme\n\n| Card | What | Component | Auto |\n|---|---|---|---|\n| [beta](beta.md) | Beta | Frontend | ready |\n',
    'docs/board/next/theme/beta.md': card('Beta', { Column: 'next', Component: 'Frontend', Auto: 'ready', Epic: 'theme', After: 'alpha' }),
    'docs/board/done/README.md': DONE,
    'docs/board/done/old.md': card('Old', { Column: 'done', Component: 'Docs', Auto: 'ready', After: 'none' }),
    'docs/loops/board/journal.md': '# Journal\n',
    'docs/notes.md': 'See [alpha](board/next/alpha.md).\n',
    'src/svc.js': 'function one() {}\nfunction two() {}\nfunction three() {}\n',
    ...extra,
  };
  for (const [f, t] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(work, f)), { recursive: true }); fs.writeFileSync(path.join(work, f), t); }
  git(work, 'add', '-A'); git(work, 'commit', '--quiet', '-m', 'init'); git(work, 'push', '--quiet', '-u', 'origin', 'main');
  git(work, 'checkout', '--quiet', '--detach', 'origin/main');
  return { base, origin, work, git: (...a) => git(work, ...a), read: (f) => fs.readFileSync(path.join(work, f), 'utf8'),
    show: (f) => git(work, 'show', `origin/main:${f}`), cleanup: () => fs.rmSync(base, { recursive: true, force: true }) };
}

module.exports = { makeRepo, card, git };
