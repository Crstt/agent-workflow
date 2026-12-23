require('./env.js');
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { makeRepo, card } = require('./fixture.js');
const cc = require('../card_check.js');
const { triage } = require('../triage.js');

test('triage picks the asked set and flags only cards that need a verifier', (t) => {
  const r = makeRepo();
  t.after(r.cleanup);
  const sha = r.git('rev-parse', '--short', 'HEAD');
  const date = new Date().toISOString().slice(0, 10);
  const put = (f, s) => { fs.mkdirSync(path.dirname(path.join(r.work, f)), { recursive: true }); fs.writeFileSync(path.join(r.work, f), s); };
  const fresh = { Component: 'Backend', After: 'none', Verified: `${sha} ${date}` };
  put('docs/board/suggested/fresh.md', card('Fresh', { Column: 'suggested', Auto: 'suggested — not yet reviewed', Kind: 'bug', ...fresh }, '\n`src/svc.js:2 (two)`\n'));
  put('docs/board/suggested/mixed.md', card('Mixed', { Column: 'suggested', Auto: 'suggested', Kind: 'gap', ...fresh, Component: 'Frontend / Mobile' }));
  put('docs/board/suggested/old.md', card('Old', { Column: 'suggested', Auto: 'suggested', Kind: 'bug', Component: 'Backend', After: 'none' }));
  put('docs/board/next/stuck.md', card('Stuck', { Column: 'next', Auto: 'blocked — too big', ...fresh }, '\n`src/svc.js:1 (one)`\n'));
  put('docs/board/research/q.md', card('Q', { Column: 'research', Auto: 'needs-decision — which', ...fresh }));

  const rows = Object.fromEntries(triage(r.work, cc.makeCtx(r.work)).map((x) => [x.card, x]));
  assert.deepStrictEqual(Object.keys(rows).sort(), ['fresh', 'mixed', 'old', 'stuck']);
  assert.strictEqual(rows.fresh.verify, false);
  assert(rows.mixed.verify && rows.mixed.errors.some((e) => /names mobile, which needs/.test(e)));
  assert(rows.old.verify && rows.old.stale);
  assert.deepStrictEqual(rows.fresh.overlaps, [{ card: 'stuck', files: ['src/svc.js'] }]);
});
