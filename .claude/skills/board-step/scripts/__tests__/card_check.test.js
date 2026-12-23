require('./env.js');
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { makeRepo, card } = require('./fixture.js');
const cc = require('../card_check.js');

const has = (list, re) => list.some((l) => re.test(l));

test('card_check rules', (t) => {
  const r = makeRepo();
  t.after(r.cleanup);
  const sha = r.git('rev-parse', '--short', 'HEAD');
  const today = new Date();
  const ctx = cc.makeCtx(r.work, today);
  const date = today.toISOString().slice(0, 10);
  const check = (h, body, p = 'docs/board/next/x.md') => cc.checkCard(p, card('X', { Column: 'next', Component: 'Backend', Auto: 'ready', After: 'none', Verified: `${sha} ${date}`, ...h }, body), ctx);

  const ok = check({}, '\nSee `src/svc.js:2 (two)`.\n');
  assert.deepStrictEqual(ok.errors, []);
  assert.deepStrictEqual(ok.warnings, []);
  assert.strictEqual(ok.stale, false);
  assert.deepStrictEqual(ok.citedFiles, ['src/svc.js']);

  assert(has(check({}, '\n`src/nope.js:1 (x)`\n').errors, /file not found/));
  assert(has(check({}, '\n`src/svc.js:40`\n').errors, /has 4 lines/));
  assert(has(check({}, '\n`src/svc.js:1 (missingFn)`\n').errors, /not in src/));
  const moved = check({}, '\n`src/svc.js:40 (two)`\n');
  assert.deepStrictEqual(moved.errors, []);
  assert(has(moved.warnings, /symbol moved/));
  const bare = check({}, '\n`src/svc.js (two)`\n');
  assert.deepStrictEqual([bare.errors, bare.warnings, bare.citedFiles], [[], [], ['src/svc.js']]);
  assert(has(check({}, '\n`src/svc.js (missingFn)`\n').errors, /not in src/));
  assert.deepStrictEqual(check({}, '\n`svc.js:3 (three)`\n').errors, []);
  assert(has(check({}, '\n`src/svc.js:1`\n').warnings, /no \(symbol\)/));
  assert(has(check({ After: 'ghost-card, alpha' }).errors, /"ghost-card"/));
  assert(!has(check({ After: 'alpha' }).errors, /After/));
  assert(!has(check({ After: 'none; [ghost](../x.md)' }).errors, /After/));
  assert(has(check({}, '\nPasses on staging.\n').errors, /staging/));
  assert(!has(check({ Auto: 'manual — Mac' }, '\nPasses on staging.\n').errors, /staging/));
  assert(has(check({ Component: 'Frontend / Mobile' }).errors, /names mobile, which needs/));
  assert(!has(check({ Component: 'Mobile' }, '', 'docs/board/next/ios/x.md').errors, /mobile/));

  assert(has(check({ Component: 'Warehouse' }).errors, /"warehouse" is in no lane/));

  const noDone = cc.checkCard('docs/board/next/y.md', '# Y\n\n**Auto:** ready\n\n## The problem\n\nx\n', ctx);
  assert(has(noDone.errors, /Done when/));
  assert(has(noDone.warnings, /no ## Evidence/) && has(noDone.warnings, /no ## Parity/) && noDone.stale);
  assert(check({ Verified: `${sha} 2020-01-01` }).stale);
  assert(check({ Verified: 'deadbee 2099-01-01' }).stale);
});

test('card_check: cited file changed since Verified is STALE', (t) => {
  const r = makeRepo();
  t.after(r.cleanup);
  const sha = r.git('rev-parse', '--short', 'HEAD');
  fs.appendFileSync(path.join(r.work, 'src/svc.js'), 'function four() {}\n');
  r.git('commit', '--quiet', '-am', 'change');
  r.git('push', '--quiet', 'origin', 'HEAD:main');
  r.git('fetch', '--quiet');
  const res = cc.checkCard('docs/board/next/x.md', card('X', { Auto: 'ready', After: 'none', Verified: `${sha} ${new Date().toISOString().slice(0, 10)}` }, '\n`src/svc.js:2 (two)`\n'), cc.makeCtx(r.work));
  assert(res.stale && has(res.warnings, /changed since/), res.warnings.join('\n'));
});

test('afterNames ignores prose', () => {
  assert.deepStrictEqual(cc.afterNames('dashboard-kpi-labels (both edit `Dashboard.jsx:110-156`; 2026-11-20)'), ['dashboard-kpi-labels']);
  assert.deepStrictEqual(cc.refs('see `mobile/src/app/(tabs)/(home,inbox)/index.js:353` and (frontend/a.js:2)').map((r) => r.file), ['mobile/src/app/(tabs)/(home,inbox)/index.js', 'frontend/a.js']);
  assert.deepStrictEqual(cc.afterNames('ios-pretax-deductions-parity and the web W-2 cards (w2-form-cannot-be-deleted)'), ['ios-pretax-deductions-parity', 'w2-form-cannot-be-deleted']);
  assert.deepStrictEqual(cc.afterNames('[trip-link-import](../../done/trip-link-import.md), [ios-trip-link-share](ios-trip-link-share.md)'), ['trip-link-import', 'ios-trip-link-share']);
  assert.deepStrictEqual(cc.afterNames('none to start. needs [account-deletion](x.md)'), []);
});
