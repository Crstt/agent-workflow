require('./env.js');
const test = require('node:test');
const assert = require('node:assert');
const s = require('../select.js');

const c = (card, o = {}) => ({ card, path: `docs/board/next/${card}.md`, component: 'Backend', lanes: ['backend'], auto: 'ready', after: [], epic: '', theme: null, errors: [], stale: false, research: false, sections: { 'Done when': '- a', Approach: '' }, ...o });

test('fence counts only board-step PRs', () => {
  const heads = ['auto/budgets-polish', 'auto/pm-2026-11-20', 'auto/product-x', 'auto/retro/2026-11-19', 'auto/audit-11', 'auto/groom-x', 'auto/attended-y', 'board/claim-x', 'fix/amazon'];
  assert.deepStrictEqual(heads.filter(s.isStepPr), ['auto/budgets-polish', 'board/claim-x']);
});

test('lanes and overlap', () => {
  assert.deepStrictEqual(s.lanes('Backend / DB'), ['backend']);
  assert.strictEqual(s.laneName(s.lanes('Frontend / Backend')), 'backend+frontend');
  assert(s.lanesOverlap(['frontend'], ['frontend/src/a.jsx']));
  assert(!s.lanesOverlap(['frontend'], ['backend/src/x.js', 'docs/board/README.md']));
  assert(!s.lanesOverlap(['backend'], ['backend/worker/main.py']));
  assert(s.lanesOverlap(['worker'], ['backend/worker/main.py']));
});

test('pickSeries: anchor, chain, component, fence, eligibility, size', () => {
  const done = new Set(['old']);
  const a = c('a'), b = c('b', { after: ['a'] }), x = c('x', { component: 'Frontend', lanes: ['frontend'] }), d = c('d');
  assert.deepStrictEqual(s.pickSeries([a, x, d, b], [], { done }).map((k) => k.card), ['a', 'b', 'd']);
  const bad = [c('n', { auto: 'needs-decision' }), c('m', { component: 'Mobile', lanes: ['mobile'] }), c('e', { errors: ['x'] }), c('w', { after: ['zzz'] })];
  assert.deepStrictEqual(s.pickSeries([...bad, a, x], [], { done, fenced: (k) => k.card === 'a' }).map((k) => k.card), ['x']);
  const big = c('big', { sections: { 'Done when': '- a', Approach: 'adds a migration' } });
  assert.deepStrictEqual(s.pickSeries([big, d], [], { done }).map((k) => k.card), ['big']);
  assert.deepStrictEqual(s.pickSeries([c('n2', { auto: 'manual' })], [c('r', { research: true })], { done }).map((k) => k.card), ['r']);
  const many = Array.from({ length: 8 }, (_, i) => c(`k${i}`));
  assert.strictEqual(s.pickSeries(many, [], { done }).length, 5);
});

test('interrupted: fresh vs resume vs waiting on merge', () => {
  const now = Date.parse('2026-11-20T12:00:00Z');
  const k = (card, branch, claimed) => ({ card, headers: { Branch: branch, Claimed: claimed } });
  const r = s.interrupted([k('a', 'auto/a', '2026-11-20T11:30:00Z'), k('b', 'auto/b', '2026-11-20T08:00:00Z'), k('c', 'auto/c', '2026-11-19T08:00:00Z')],
    { now, lastCommit: (br) => (br === 'auto/b' ? '2026-11-20T11:45:00Z' : null), prBranches: new Set(['auto/c']) });
  assert.deepStrictEqual(r.fresh.map((x) => x.branch), ['auto/a', 'auto/b']);
  assert.deepStrictEqual(r.resume, []);
  const r2 = s.interrupted([k('d', 'auto/d', '2026-11-20T09:00:00Z')], { now, lastCommit: () => null, prBranches: new Set() });
  assert.deepStrictEqual(r2.resume.map((x) => x.branch), ['auto/d']);
});

test('chooseSeries: independent first, then stack on the PR sharing components, else idle', () => {
  const done = new Set();
  const be = c('be1'), be2 = c('be2'), fe = c('fe', { component: 'Frontend', lanes: ['frontend'] });
  const pr = (number, branch, base = 'main') => ({ number, branch, base });
  const hold = (branch, comp, number = 1) => ({ branch, pr: number, components: new Set([comp]) });

  let r = s.chooseSeries({ nextCards: [be, fe], researchCards: [], done, openPrs: [pr(1, 'auto/a')], holders: [hold('auto/a', 'backend')] });
  assert.deepStrictEqual([r.series.map((k) => k.card), r.stackOn], [['fe'], null]);

  r = s.chooseSeries({ nextCards: [be, be2], researchCards: [], done, openPrs: [pr(1, 'auto/a')], holders: [hold('auto/a', 'backend')] });
  assert.deepStrictEqual([r.series.map((k) => k.card), r.stackOn], [['be1', 'be2'], { pr: 1, branch: 'auto/a' }]);

  const fresh = { branch: 'auto/f', pr: null, components: new Set(['backend']) };
  r = s.chooseSeries({ nextCards: [be], researchCards: [], done, openPrs: [], holders: [fresh] });
  assert.deepStrictEqual(r.series, [], 'a fresh claim holds its components and is not a stack parent');

  const deep = [pr(1, 'auto/a'), pr(2, 'auto/b', 'auto/a')];
  r = s.chooseSeries({ nextCards: [be], researchCards: [], done, openPrs: deep, holders: [hold('auto/a', 'backend'), hold('auto/b', 'backend', 2)] });
  assert.deepStrictEqual(r.series, [], `stacks stop at ${s.MAX_STACK} deep`);

  const three = [pr(1, 'auto/a'), pr(2, 'auto/b'), pr(3, 'auto/c')];
  const hs = [hold('auto/a', 'backend'), hold('auto/b', 'worker', 2), hold('auto/c', 'docs', 3)];
  r = s.chooseSeries({ nextCards: [fe, be], researchCards: [], done, openPrs: three, holders: hs });
  assert.deepStrictEqual([r.series.map((k) => k.card), r.stackOn], [['be1'], { pr: 1, branch: 'auto/a' }], 'at the root cap only stacking runs, and only on a shared component');

  r = s.chooseSeries({ nextCards: [fe], researchCards: [], done, openPrs: [pr(1, 'auto/a'), pr(2, 'auto/b')], holders: [hold('auto/a', 'backend'), hold('auto/b', 'worker', 2)], laneFiles: () => ['frontend/x.jsx'] });
  assert.deepStrictEqual([r.series, !!r.blocked], [[], true], 'two roots sharing lanes and nothing to stack → idle');
});

test('chainOf and stackTips follow PR bases', () => {
  const prs = [{ number: 1, branch: 'auto/a', base: 'main' }, { number: 2, branch: 'auto/b', base: 'auto/a' }, { number: 3, branch: 'auto/c', base: 'main' }];
  assert.deepStrictEqual(s.chainOf('auto/b', prs), ['auto/a', 'auto/b']);
  const holders = prs.map((p) => ({ branch: p.branch, components: new Set(['backend']) }));
  assert.deepStrictEqual(s.stackTips(prs, holders).map((p) => p.number), [3]);
});
