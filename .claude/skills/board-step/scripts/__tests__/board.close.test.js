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

test('helpers', () => {
  assert.strictEqual(b.branchFor(['a-very-long-card-name-that-keeps-going-on-and-on']).length <= 37, true);
  assert.strictEqual(b.branchFor(['short']), 'auto/short');
  assert.strictEqual(b.ciVerdict([]), 'none');
  assert.strictEqual(b.ciVerdict([{ bucket: 'pass' }, { bucket: 'skipping' }]), 'green');
  assert.strictEqual(b.ciVerdict([{ bucket: 'pass' }, { bucket: 'pending' }]), 'pending');
  assert.strictEqual(b.ciVerdict([{ bucket: 'pending' }, { bucket: 'fail' }]), 'red');
  assert.strictEqual(b.setHeader('**Auto:** ready\n**After:** none\n', 'Branch', 'auto/x'), '**Auto:** ready\n**After:** none\n**Branch:** auto/x\n');
});

test('close ignores board problems already on main and stops on new ones', (t) => {
  const r = makeRepo({ 'docs/board/next/orphan/README.md': '# Orphan\n\n| Card | What | Component | Auto |\n|---|---|---|---|\n' });
  t.after(r.cleanup);
  runBoard(r.work, 'claim', 'alpha');
  const res = path.join(r.base, 'res.md');
  fs.writeFileSync(res, 'Shipped.\n');
  const stray = path.join(r.work, 'docs/board/next/stray');
  fs.mkdirSync(stray);
  fs.writeFileSync(path.join(stray, 'README.md'), '# Stray\n\n| Card | What | Component | Auto |\n|---|---|---|---|\n');
  const err = fails(r.work, 'close', 'alpha', '--resolution-file', res);
  assert.match(err, /not committed:[\s\S]*next\/stray/);
  assert.doesNotMatch(err, /next\/orphan/);
  r.git('reset', '--quiet', '--hard');
  assert.match(runBoard(r.work, 'close', 'alpha', '--resolution-file', res), /already on main, left alone[\s\S]*pushed to auto\/alpha/);
});
