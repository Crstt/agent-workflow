require('./env.js');
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { makeRepo, card } = require('./fixture.js');

const BOARD_JS = path.join(__dirname, '..', 'board.js');
const runBoard = (cwd, ...args) => execFileSync('node', [BOARD_JS, ...args], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const fails = (cwd, ...args) => { try { runBoard(cwd, ...args); return null; } catch (e) { return String(e.stderr); } };

test('block: unclaimed card, claimed card back to its theme, --unclaim', (t) => {
  const r = makeRepo({ 'docs/board/next/gamma.md': '# G\n\n**Column:** next\n**Component:** Backend\n**Auto:** ready\n**After:** none\n\n## Done when\n\n- x\n' });
  t.after(r.cleanup);
  runBoard(r.work, 'block', 'gamma', '--reason', 'already-done: shipped in abc123');
  assert.match(r.show('docs/board/next/gamma.md'), /\*\*Auto:\*\* blocked — already-done: shipped in abc123/);
  r.git('fetch', '--quiet');
  r.git('checkout', '--quiet', '--detach', 'origin/main');
  runBoard(r.work, 'claim', 'beta');
  assert.match(runBoard(r.work, 'block', 'beta', '--reason', 'needs split: api / ui'), /in-progress\/theme\/beta\.md → next\/theme\/beta\.md/);
  const beta = r.show('docs/board/next/theme/beta.md');
  assert.match(beta, /\*\*Auto:\*\* blocked — needs split/);
  assert.match(beta, /\*\*Branch:\*\* auto\/beta/);
  assert.doesNotMatch(beta, /Claimed/);
  assert.match(r.show('docs/board/next/theme/README.md'), /\[beta\]\(beta\.md\) \| Beta \| Frontend \| blocked \|/);
  assert.match(r.show('docs/board/README.md'), /\[theme\/\]\(next\/theme\/README\.md\)/);
  runBoard(r.work, 'claim', 'alpha', '--branch', 'auto/x');
  runBoard(r.work, 'block', 'alpha', '--unclaim');
  const alpha = r.show('docs/board/next/alpha.md');
  assert.match(alpha, /\*\*Auto:\*\* ready/);
  assert.doesNotMatch(alpha, /Branch|Claimed/);
  assert.match(r.show('docs/board/README.md'), /## Next[\s\S]*\[alpha\]\(next\/alpha\.md\)[\s\S]*## In progress/);
  assert.match(fails(r.work, 'block', 'nope', '--reason', 'x'), /no such card|not on origin/);
});

test('claim empties a theme index across two of its cards', (t) => {
  const r = makeRepo({
    'docs/board/next/theme/README.md': '# Theme\n\n| Card | What | Component | Auto |\n|---|---|---|---|\n| [beta](beta.md) | Beta | Frontend | ready |\n| [gamma](gamma.md) | Gamma | Frontend | ready |\n',
    'docs/board/next/theme/gamma.md': card('Gamma', { Column: 'next', Component: 'Frontend', Auto: 'ready', Epic: 'theme', After: 'none' }),
  });
  t.after(r.cleanup);
  assert.match(runBoard(r.work, 'claim', 'beta', 'gamma'), /pushed to main/);
  assert.throws(() => r.show('docs/board/next/theme/README.md'), 'empty theme index deleted');
});

test('main-side pushes refuse non-docs files (guard rule)', (t) => {
  const r = makeRepo();
  t.after(r.cleanup);
  const { refusal } = require(path.resolve(__dirname, '../../../../../scripts/board-step-guard.js'));
  assert(refusal('git push origin HEAD:main', () => ['src/x.js']));
  const card = path.join(r.base, 'new-gap.md');
  fs.writeFileSync(card, '# A gap\n\n**Column:** suggested\n**Component:** Backend\n**Auto:** suggested\n**Kind:** gap\n**After:** none\n\n## Done when\n\n- x\n');
  assert.match(runBoard(r.work, 'suggest', '--file', card, '--by', 'board-step alpha'), /pushed to main/);
  assert.match(r.show('docs/board/README.md'), /\[new-gap\]\(suggested\/new-gap\.md\) \| A gap \| gap \| Backend \| board-step alpha \|/);
  assert.match(r.show('docs/board/suggested/new-gap.md'), /\*\*Auto:\*\* suggested — not yet reviewed/);
});
