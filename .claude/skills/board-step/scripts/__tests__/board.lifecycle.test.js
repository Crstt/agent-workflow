require('./env.js');
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { makeRepo } = require('./fixture.js');

const BOARD_JS = path.join(__dirname, '..', 'board.js');
const runBoard = (cwd, ...args) => execFileSync('node', [BOARD_JS, ...args], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

test('claim → close → merge → record, on a fixture repo', (t) => {
  const r = makeRepo();
  t.after(r.cleanup);
  fs.appendFileSync(path.join(r.work, 'docs/board/next/alpha.md'), '\nVerifier note.\n');

  const out = runBoard(r.work, 'claim', 'alpha', 'beta');
  assert.match(out, /pushed to main/);
  const readme = r.show('docs/board/README.md');
  assert(readme.includes('\r\n'), 'README keeps CRLF');
  assert.match(readme, /## In progress[\s\S]*\[alpha\]\(in-progress\/alpha\.md\) \| Alpha fix \| Backend \| ready \|[\s\S]*\[beta\]\(in-progress\/theme\/beta\.md\)[\s\S]*## Research/);
  assert(!readme.includes('next/alpha.md') && !readme.includes('next/theme/README.md'), 'Next rows and the emptied theme row are gone');
  assert.throws(() => r.show('docs/board/next/theme/README.md'), 'empty theme index deleted');
  const alpha = r.show('docs/board/in-progress/alpha.md');
  assert.match(alpha, /\*\*Column:\*\* in-progress/);
  assert.match(alpha, /\*\*After:\*\* none\n\*\*Claimed:\*\* 20\d\d-.*\n\*\*Branch:\*\* auto\/alpha\n/);
  assert.match(alpha, /Verifier note/);
  assert.match(r.show('docs/notes.md'), /\(board\/in-progress\/alpha\.md\)/, 'inbound links fixed');
  assert.match(r.git('log', '-1', '--format=%s', 'origin/main'), /^chore\(board\): claim auto\/alpha series — alpha, beta$/);
  assert.strictEqual(r.git('rev-parse', '--abbrev-ref', 'HEAD'), 'auto/alpha');
  assert.strictEqual(r.git('status', '--porcelain'), '');
  assert(r.git('ls-remote', '--heads', 'origin', 'auto/alpha'));
  assert.match(runBoard(r.work, 'claim', 'alpha', 'beta'), /already claimed[\s\S]*nothing to change on main/);

  const res = path.join(r.base, 'res.md');
  fs.writeFileSync(res, 'Shipped the thing. The card got X wrong.\n');
  assert.match(runBoard(r.work, 'close', 'alpha', '--pr', '7', '--resolution-file', res), /pushed to auto\/alpha/);
  const done = r.read('docs/board/done/alpha.md');
  assert.match(done, /\*\*Column:\*\* done/);
  assert.match(done, /\*\*PR:\*\* #7/);
  assert.doesNotMatch(done, /Claimed/);
  assert.match(done, /## Resolution\n\nShipped the thing/);
  assert.match(r.read('docs/board/README.md'), /in-progress\/alpha\.md/, 'close does not touch the README row');
  assert.strictEqual(r.git('log', '-1', '--format=%s'), 'docs(board): close alpha');
  assert.match(runBoard(r.work, 'close', 'alpha', '--resolution-file', res), /already in done/);

  r.git('push', '--quiet', 'origin', 'auto/alpha:main');
  const entry = path.join(r.base, 'entry.md');
  fs.writeFileSync(entry, '### alpha — 2026-11-20T10:00Z — completed\nCI: green\n');
  fs.appendFileSync(path.join(r.work, 'docs/notes.md'), '');
  assert.match(runBoard(r.work, 'record', '--entry-file', entry), /moved merged alpha/);
  const after = r.show('docs/board/README.md').replace(/\r/g, '');
  assert.match(r.show('docs/board/done/README.md'), /\[old\]\(old\.md\) \(old thing\) ·\n\[alpha\]\(alpha\.md\) \(Alpha fix\)$/);
  assert.doesNotMatch(after.split('## Research')[0], /in-progress\/alpha/);
  assert.match(r.show('docs/loops/board/journal.md'), /### alpha — 2026-11-20T10:00Z — completed/);
  assert.match(runBoard(r.work, 'record', '--entry-file', entry), /already recorded/);

  r.git('checkout', '--quiet', '--detach', 'origin/main');
  fs.mkdirSync(path.join(r.work, 'docs/board/in-progress'), { recursive: true });
  fs.writeFileSync(path.join(r.work, 'docs/board/in-progress/alpha.md'), alpha);
  r.git('add', '-A'); r.git('commit', '--quiet', '-m', 'merge leftovers'); r.git('push', '--quiet', 'origin', 'HEAD:main');
  fs.writeFileSync(entry, '### gamma — 2026-11-21T10:00Z — completed\nCI: green\n');
  assert.match(runBoard(r.work, 'record', '--entry-file', entry), /alpha: dropped the in-progress\/ copy/);
  assert.throws(() => r.show('docs/board/in-progress/alpha.md'));
  assert.match(r.show('docs/board/done/alpha.md'), /Shipped the thing/);
});

test('close adds Next rows for research-spawned cards; record carries knowledge edits', (t) => {
  const r = makeRepo({ 'docs/loops/board/knowledge/tools.md': '# Tools\n- old line\n' });
  t.after(r.cleanup);
  runBoard(r.work, 'claim', 'alpha');
  fs.writeFileSync(path.join(r.work, 'docs/board/next/found-gap.md'), '# A found gap\n\n**Column:** next\n**Component:** Backend\n**Auto:** needs-decision — found by research\n**After:** none\n\n## Done when\n\n- x\n');
  const res = path.join(r.base, 'res.md');
  fs.writeFileSync(res, 'Findings written.\n');
  assert.match(runBoard(r.work, 'close', 'alpha', '--pr', '9', '--resolution-file', res), /Next rows added for found-gap/);
  assert.match(r.read('docs/board/README.md'), /\| \[found-gap\]\(next\/found-gap\.md\) \| A found gap \| Backend \| needs-decision \|/);
  fs.writeFileSync(path.join(r.work, 'docs/loops/board/knowledge/tools.md'), '# Tools\n- new line\n');
  const entry = path.join(r.base, 'entry.md');
  fs.writeFileSync(entry, '### alpha — 2026-11-20T11:00Z — completed\n');
  assert.match(runBoard(r.work, 'record', '--entry-file', entry), /knowledge: docs\/loops\/board\/knowledge\/tools\.md/);
  assert.match(r.show('docs/loops/board/knowledge/tools.md'), /new line/);
  assert.strictEqual(r.git('status', '--porcelain'), '', 'carried edit dropped from the checkout');
});
