require('./env.js');
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { makeRepo } = require('./fixture.js');
const b = require('../board.js');

const BOARD_JS = path.join(__dirname, '..', 'board.js');
const runBoard = (cwd, ...args) => execFileSync('node', [BOARD_JS, ...args], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const fails = (cwd, ...args) => { try { runBoard(cwd, ...args); return null; } catch (e) { return String(e.stderr); } };

test('claim --stack-on cuts the branch from the parent and marks the cards', (t) => {
  const r = makeRepo();
  t.after(r.cleanup);
  r.git('checkout', '--quiet', '-b', 'auto/parent', 'origin/main');
  fs.writeFileSync(path.join(r.work, 'src/svc.js'), 'function one() { return 1; }\nfunction two() {}\nfunction three() {}\n');
  r.git('commit', '--quiet', '-am', 'feat: parent'); r.git('push', '--quiet', '-u', 'origin', 'auto/parent');
  r.git('checkout', '--quiet', '--detach', 'origin/main');
  assert.match(fails(r.work, 'claim', 'alpha', '--stack-on', 'auto/nope'), /no such branch/);
  assert.match(runBoard(r.work, 'claim', 'alpha', '--stack-on', 'auto/parent'), /created from origin\/auto\/parent/);
  assert.match(r.show('docs/board/in-progress/alpha.md'), /\*\*Branch:\*\* auto\/alpha\n\*\*Stacked on:\*\* auto\/parent\n/);
  assert.strictEqual(r.git('merge-base', '--is-ancestor', 'origin/auto/parent', 'HEAD'), '');
  runBoard(r.work, 'block', 'alpha', '--unclaim');
  assert.doesNotMatch(r.show('docs/board/next/alpha.md'), /Stacked on|Branch/);
});

test('restackPlan orders parents first and retargets after a merge', () => {
  const prs = [
    { number: 3, headRefName: 'auto/c', baseRefName: 'auto/b' },
    { number: 2, headRefName: 'auto/b', baseRefName: 'auto/a' },
    { number: 4, headRefName: 'auto/d', baseRefName: 'auto/gone' },
    { number: 5, headRefName: 'fix/human', baseRefName: 'auto/x' },
    { number: 6, headRefName: 'auto/e', baseRefName: 'main' },
  ];
  const plan = b.restackPlan(prs, (br) => ({ 'auto/a': 'MERGED', 'auto/gone': 'CLOSED' }[br] || null));
  assert.deepStrictEqual(plan, [
    { pr: 2, head: 'auto/b', base: 'main', retarget: true },
    { pr: 4, head: 'auto/d', orphan: 'parent closed unmerged' },
    { pr: 3, head: 'auto/c', base: 'auto/b', retarget: false },
  ]);
});

test('mergeBase brings a squash-merged parent into its child without conflict', (t) => {
  const r = makeRepo();
  t.after(r.cleanup);
  const write = (body) => fs.writeFileSync(path.join(r.work, 'src/svc.js'), body);
  r.git('checkout', '--quiet', '-b', 'auto/p', 'origin/main');
  write('function one() { return 1; }\nfunction two() {}\nfunction three() {}\n');
  r.git('commit', '--quiet', '-am', 'feat: p'); r.git('push', '--quiet', '-u', 'origin', 'auto/p');
  r.git('checkout', '--quiet', '-b', 'auto/c');
  write('function one() { return 1; }\nfunction two() {}\nfunction three() { return 3; }\n');
  r.git('commit', '--quiet', '-am', 'feat: c'); r.git('push', '--quiet', '-u', 'origin', 'auto/c');
  r.git('checkout', '--quiet', '-b', 'squash', 'origin/main');
  r.git('merge', '--quiet', '--squash', 'origin/auto/p'); r.git('commit', '--quiet', '-m', 'feat: p (#1)');
  r.git('push', '--quiet', 'origin', 'HEAD:main'); r.git('fetch', '--quiet', 'origin');
  r.git('checkout', '--quiet', '--detach', 'origin/main');

  assert.strictEqual(b.mergeBase(r.work, 'auto/c', 'main'), 'merged');
  assert.strictEqual(b.mergeBase(r.work, 'auto/c', 'main'), 'current');
  assert.strictEqual(r.git('diff', 'origin/main', 'origin/auto/c', '--stat').includes('1 file changed'), true);
  assert.strictEqual(r.git('show', 'origin/auto/c:src/svc.js'), 'function one() { return 1; }\nfunction two() {}\nfunction three() { return 3; }');

  r.git('checkout', '--quiet', '-b', 'clash', 'origin/main');
  write('function one() { return 1; }\nfunction two() {}\nfunction three() { return 9; }\n');
  r.git('commit', '--quiet', '-am', 'fix: clash'); r.git('push', '--quiet', 'origin', 'HEAD:main'); r.git('fetch', '--quiet', 'origin');
  assert.strictEqual(b.mergeBase(r.work, 'auto/c', 'main'), 'conflict');
  assert.strictEqual(r.git('worktree', 'list').split('\n').length, 1, 'throwaway worktree removed');
});
