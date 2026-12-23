require('./env.js');
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { scan, parseHunks, parseBlame } = require('../redo_scan');
const { parseJournal, classify, ledger, format } = require('../step_ledger');
const { collect } = require('../run_summary');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'retro-'));

test('parseHunks: old-side ranges, skips new files and docs', () => {
  const diff = [
    '--- a/src/a.js', '+++ b/src/a.js', '@@ -3,2 +3,2 @@', '@@ -10,0 +11 @@', '@@ -20 +21 @@',
    '--- /dev/null', '+++ b/src/new.js', '@@ -0,0 +1,3 @@',
    '--- a/docs/x.md', '+++ b/docs/x.md', '@@ -1 +1 @@',
  ].join('\n');
  assert.deepStrictEqual(parseHunks(diff), [
    { file: 'src/a.js', start: 3, count: 2 }, { file: 'src/a.js', start: 10, count: 0 }, { file: 'src/a.js', start: 20, count: 1 },
  ]);
});

test('parseBlame: wiring lines never count, brackets only beside an insertion', () => {
  const sha = 'a'.repeat(40);
  const blame = (...code) => code.map((c, i) => `${sha} ${i + 1} ${i + 1} 1\nauthor t\n\t${c}`).join('\n');
  const wiring = ["import a from 'a'", "const { b } = require('./b');", '  cancelPattern, hasCancelled,', '          await migration126.up(db);', '  // a note', "from x import y"];
  assert.deepStrictEqual(parseBlame(blame(...wiring)), {});
  assert.deepStrictEqual(parseBlame(blame('  return total - fee;', '  }')), { [sha]: 1 });
  assert.deepStrictEqual(parseBlame(blame('  }'), { insertion: true }), { [sha]: 1 });
  assert.deepStrictEqual(parseBlame(blame(...wiring), { insertion: true }), {});
});

test('redo_scan: fix-anchored, loop PRs only, 14-day window, loop fixes ignored', () => {
  const dir = tmp();
  let clock = Date.parse('2026-10-01T12:00:00Z');
  const at = (days) => new Date(clock + days * 864e5).toISOString();
  const g = (args, days = 0) => execFileSync('git', args, {
    cwd: dir, encoding: 'utf8',
    env: { ...process.env, GIT_AUTHOR_DATE: at(days), GIT_COMMITTER_DATE: at(days), GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' },
  });
  const write = (f, lines) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), lines.join('\n') + '\n'); };
  const lines = Array.from({ length: 10 }, (_, i) => `line ${i + 1}`);
  const branchPr = (branch, pr, f, edit, days) => {
    g(['checkout', '-q', '-b', branch, 'main']);
    write(f, edit); g(['commit', '-qam', `feat: ${branch}`], days);
    g(['checkout', '-q', 'main']);
    g(['merge', '-q', '--no-ff', branch, '-m', `Merge pull request #${pr} from o/${branch}`], days);
  };

  g(['init', '-q', '-b', 'main']);
  write('src/a.js', lines); write('src/old.js', lines); write('src/b.js', lines); g(['add', '.']); g(['commit', '-qm', 'init']);
  const a1 = [...lines]; a1[2] = 'loop changed 3';
  branchPr('auto/old-card', 10, 'src/old.js', a1, 0);
  branchPr('auto/card-x', 11, 'src/a.js', a1, 20);
  const o2 = [...a1]; o2[2] = 'human fix old';
  write('src/old.js', o2); g(['commit', '-qam', 'fix(old): too late to be a redo'], 21);
  const a2 = [...a1]; a2[2] = 'human fixed 3';
  write('src/a.js', a2); g(['commit', '-qam', 'fix(x): correct line 3'], 21);
  const a3 = [...a2]; a3[2] = 'board fix';
  write('src/a.js', a3); g(['commit', '-qam', 'fix(board): loop bookkeeping'], 22);
  const a4 = [...a3]; a4[2] = 'via human pr';
  branchPr('fix/human', 12, 'src/a.js', a4, 23);
  const b1 = [...lines]; b1[4] = 'loop squash';
  write('src/b.js', b1); g(['commit', '-qam', 'fix(budgets): loop squash (#13)'], 24);
  const b2 = [...b1]; b2[4] = 'human corrects squash';
  write('src/b.js', b2); g(['commit', '-qam', 'fix(b): human corrects squash'], 25);

  const prBranch = (n) => ({ 12: 'fix/human', 13: 'auto/squash-card' }[n] || null);
  const res = scan({ since: at(15), ref: 'main', cwd: dir, prBranch });
  const bySubject = Object.fromEntries(res.map((f) => [f.subject, f.redos.map((r) => r.pr)]));
  assert.deepStrictEqual(bySubject['fix(x): correct line 3'], [11]);
  assert.deepStrictEqual(bySubject['fix(old): too late to be a redo'], []);
  assert.ok(!('fix(board): loop bookkeeping' in bySubject));
  assert.strictEqual(res.find((f) => f.subject === 'fix(x): correct line 3').redos[0].hours, 24);
  assert.ok(!('feat: fix/human' in bySubject));
  assert.ok(!('fix(budgets): loop squash (#13)' in bySubject));
  assert.deepStrictEqual(bySubject['fix(b): human corrects squash'], [13]);
});

const JOURNAL = [
  '# Journal', '',
  '### card-a — 2026-11-01T10:00Z — completed',
  'Card wrong: the route was elsewhere.',
  'Review (Opus) 2 fixed: a, b. Live (Haiku) PASS. jest ok. PR #300.', '',
  '### card-b — 2026-11-02T10:00Z — completed',
  'Verify: patched', 'Review: 0 bugs', 'Live: fail(tooling)', 'CI: red(backend (test 1/3))', 'Tokens: review 1.5M live 300k', 'PR #301.', '',
  '### card-c — 2026-11-03T10:00Z — groomed',
  'Live/design skipped (no UI). PR #302.', '',
  '### bills-kind — 2026-11-04T10:00Z — completed',
  'Review (Opus) 0 bugs. iOS live 6/6 PASS. Stacked on #260.',
].join('\r\n');

test('step_ledger: parses new keys and old prose', () => {
  const [a, b, c] = parseJournal(JOURNAL);
  assert.strictEqual(a.pr, 300);
  assert.deepStrictEqual([classify(a).review.catches, classify(a).live.state, classify(a).cardWrong], [2, 'pass', true]);
  const cb = classify(b);
  assert.deepStrictEqual([cb.verify.state, cb.review.state, cb.live.falseAlarms, cb.ci.catches, cb.tokens.review], ['fail', 'pass', 1, 1, 1.5e6]);
  assert.strictEqual(classify(c).live.state, 'skip');
});

test('step_ledger: SKILL.md entry format (per-card Verify, keyed Tokens, PR: #n)', () => {
  const [e] = parseJournal([
    '### series auto/x: card-d, card-e — 2026-11-05T10:00Z — partial',
    'PR: #303', 'CI: green', 'Verify: card-d=ok, card-e=patched', 'Live: skipped(no UI)', 'Review: 1 bugs (visibility)',
    'Failing-first: 2/2', 'Tokens: orch=2M verify=300k impl:card-d=1.2M impl:card-e=800k review=? design=50k',
  ].join('\n'));
  assert.strictEqual(e.pr, 303);
  const c = classify(e);
  assert.deepStrictEqual([c.verify.state, c.verify.catches, c.verify.kind], ['fail', 1, 'patched']);
  assert.deepStrictEqual(c.tokens, { orch: 2e6, verify: 3e5, impl: 2e6, design: 5e4 });
  assert.deepStrictEqual([c.review.catches, c.live.state, c.ci.state], [1, 'skip', 'pass']);
  assert.strictEqual(classify(parseJournal('### a — 2026-11-05T10:00Z — completed\nVerify: a=ok, b=ok\n')[0]).verify.state, 'pass');
});

test('step_ledger: design review findings count as design catches, not a review pass', () => {
  const one = (rv) => classify(parseJournal(`### a — 2026-11-29T10:00Z — completed\nReview: ${rv}\n`)[0]);
  const a = one('0 bugs; design 2 fixed (390 label wrap, raw month string)');
  assert.deepStrictEqual([a.review.state, a.design.state, a.design.catches], ['pass', 'fail', 2]);
  assert.strictEqual(one('0 bugs; design SHIP (1 nit left in PR)').design.state, 'pass');
  assert.deepStrictEqual([one('3 bugs (x) | design 4 fixed, 1 noted').review.catches, one('3 bugs (x) | design 4 fixed, 1 noted').design.catches], [3, 4]);
  assert.strictEqual(one('1 bug (x), fixed').design, undefined);
  const res = ledger({ entries: [], runs: [{ agents: [{ description: 'Design review screenshots', out: 0, in: 0, cache: 1e6 }] }] });
  assert.deepStrictEqual([res.steps.design.tokens, res.steps.review.tokens], [1e6, 0]);
});

test('step_ledger: counts "Card wrong:" inside a per-card bullet', () => {
  const wrong = (line) => classify(parseJournal(`### a — 2026-12-14T10:00Z — completed\n${line}\n`)[0]).cardWrong;
  assert.strictEqual(wrong('- card-a: rows are cleared. Card wrong: 4 drifted line refs.'), true);
  assert.strictEqual(wrong('- card-a: rows are cleared. Card right.'), false);
});

test('step_ledger: a drift-only verify is not a catch, a wrong card is', () => {
  const entries = (v) => parseJournal(`### a — 2026-12-14T10:00Z — completed\nVerify: ${v}\n`);
  const drift = ledger({ entries: entries('a=ok, b=drift') });
  assert.deepStrictEqual([drift.steps.verify.catches, drift.cards.verifyOk, drift.cards.verifyDrift], [0, 0, 1]);
  const wrong = ledger({ entries: entries('a=drift, b=wrong') });
  assert.deepStrictEqual([wrong.steps.verify.catches, wrong.cards.verifyDrift], [1, 0]);
});

test('step_ledger: aggregates, CI from gh, escapes matched by branch', () => {
  const entries = parseJournal(JOURNAL);
  const res = ledger({
    entries,
    prs: [{ number: 300, headRefName: 'auto/card-a', statusCheckRollup: [{ name: 'frontend', conclusion: 'FAILURE' }] },
      { number: 302, headRefName: 'auto/groom', statusCheckRollup: [{ name: 'frontend', conclusion: 'SUCCESS' }, { name: 'x', conclusion: 'CANCELLED' }] }],
    runs: [{ agents: [{ description: 'Haiku live check', out: 1e5, in: 0, cache: 9e5 }, { description: 'Opus review', out: 0, in: 0, cache: 2e6 }] }],
    redos: [{ pr: 262, branch: 'auto/bills-kind', fix: '4a55c0ce', subject: 'fix: double count' }],
  });
  assert.deepStrictEqual([res.steps.review.runs, res.steps.review.catches, res.steps.review.escapes], [3, 2, 1]);
  assert.deepStrictEqual([res.steps.live.pass, res.steps.live.fail, res.steps.live.skip, res.steps.live.tokens], [2, 1, 1, 1e6]);
  assert.deepStrictEqual(res.ci, { merged: 2, red: [{ pr: 300, failing: ['frontend'] }] });
  assert.deepStrictEqual(res.cards, { verified: 1, verifyOk: 0, verifyDrift: 0, completed: 3, cardWrong: 1 });
  assert.deepStrictEqual(res.escapes[0].steps, { review: 'pass', live: 'pass' });
  assert.match(format(res, '2026-11-01T00:00:00Z'), /merged red 1\/2 · #300 \(frontend\)/);
});

test('run_summary: --task all picks up board-step and board-attended, JSON shape', () => {
  const root = tmp();
  const proj = path.join(root, 'C--GIT-sample-app');
  fs.mkdirSync(proj);
  const run = (name, head, outcome) => fs.writeFileSync(path.join(proj, `${name}.jsonl`), [
    JSON.stringify({ type: 'user', timestamp: '2026-11-10T10:00:00Z', message: { content: head } }),
    JSON.stringify({ type: 'assistant', timestamp: '2026-11-10T10:30:00Z', message: { usage: { output_tokens: 1000, cache_read_input_tokens: 5e6 }, content: [{ type: 'text', text: `OUTCOME: ${outcome}\nCARD: c\nCI: green\nLive: skipped(backend only)` }] } }),
  ].join('\n'));
  run('aaaa1111', '<command-name>/board-step</command-name>', 'completed');
  run('bbbb2222', '<scheduled-task name="board-attended">', 'blocked');
  run('cccc3333', '<command-name>/board-pm</command-name>', 'completed');
  const all = collect({ root, since: '2026-11-01', task: 'all' });
  assert.deepStrictEqual(all.map((r) => [r.task, r.outcome, r.ci, r.minutes]), [['board-step', 'completed', 'green', 30], ['board-attended', 'blocked', 'green', 30]]);
  assert.strictEqual(collect({ root, since: '2026-11-01', task: 'board-attended' }).length, 1);
  assert.strictEqual(all[0].tokens.cache, 5e6);
  assert.strictEqual(all[0].live, 'skipped(backend only)');
});
