#!/usr/bin/env node
// Usage: node step_ledger.js [--since <ISO>] [--journal <path>] [--json] [--no-gh] [--no-tokens] [--no-redo]   docs/wiki/loop-scripts.md#step_ledger
const fs = require('fs');
const path = require('path');

const STEPS = ['verify', 'review', 'design', 'live', 'ci'];
const FALSE_KIND = /tool|flak|spec|env|seed|harness|false|pre-?existing|infra/i;
const DAY = 864e5;

function parseJournal(text) {
  const entries = [];
  let cur = null;
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^### (.+?) — (\d{4}-\d\d-\d\dT[\d:]+Z?) — (.+)$/);
    if (m) { cur = { title: m[1], ts: m[2].endsWith('Z') ? m[2] : `${m[2]}Z`, outcome: m[3].trim(), body: '' }; entries.push(cur); }
    else if (cur) cur.body += `${line}\n`;
  }
  for (const e of entries) {
    const prs = [...e.body.matchAll(/PR:? #(\d+)/g)];
    e.pr = prs.length ? +prs[prs.length - 1][1] : null;
  }
  return entries;
}

const key = (body, k) => (body.match(new RegExp(`^${k}:\\s*(.+)$`, 'mi')) || [])[1]?.trim();
const tok = (s) => { const m = s.match(/^([\d.]+)([kMG]?)$/i); return m ? +m[1] * ({ k: 1e3, m: 1e6, g: 1e9 }[m[2].toLowerCase()] || 1) : 0; };

function classify(e) {
  const b = e.body;
  const r = { cardWrong: /\bcards? wrong:/i.test(b), tokens: {} };
  const step = (state, catches = 0, falseAlarms = 0, kind = '') => ({ state, catches, falseAlarms, kind });

  const v = key(b, 'Verify');
  if (v) {
    const verdicts = [...v.matchAll(/=\s*([a-z-]+)/gi)].map((m) => m[1].toLowerCase());
    const all = verdicts.length ? verdicts : [v.split(/\s/)[0].toLowerCase()];
    const bad = all.filter((x) => x !== 'ok' && x !== 'drift');
    r.verify = bad.length ? step('fail', bad.length, 0, [...new Set(bad)].join(',')) : step('pass', 0, 0, all.includes('drift') ? 'drift' : '');
  }

  const rv = key(b, 'Review');
  if (rv) {
    const n = rv.match(/^(\d+)/);
    r.review = /^skip/i.test(rv) ? step('skip', 0, 0, rv) : n && +n[1] > 0 ? step('fail', +n[1]) : step('pass');
    const d = rv.match(/\bdesign:?\s+(\d+|SHIP)/i);
    if (d) r.design = /ship/i.test(d[1]) || +d[1] === 0 ? step('pass') : step('fail', +d[1]);
  } else {
    const o = b.match(/Review \((?:Opus|Sonnet)\)([^.;]*)/i);
    if (o) {
      const n = o[1].match(/(?:found\s+)?(\d+)/);
      r.review = /skip/i.test(o[1]) ? step('skip') : /no findings/i.test(o[1]) || !n || +n[1] === 0 ? step('pass') : step('fail', +n[1]);
    }
  }

  const lv = key(b, 'Live');
  if (lv) {
    const kind = (lv.match(/\(([^)]*)\)/) || [])[1] || '';
    if (/^pass/i.test(lv)) r.live = step('pass');
    else if (/^skip/i.test(lv)) r.live = step('skip', 0, 0, kind);
    else r.live = FALSE_KIND.test(kind) ? step('fail', 0, 1, kind) : step('fail', 1, 0, kind);
  } else {
    const tooling = (b.match(/TOOLING|CHECK-SPEC/g) || []).length;
    if (/\blive\b[^.\n]*\bFAIL/i.test(b)) r.live = step('fail', 1, tooling);
    else if (/\blive\b[^.\n]*\bPASS/i.test(b)) r.live = step('pass', 0, tooling);
    else if (/\blive\b[^.\n]*(skipped|owed)/i.test(b)) r.live = step('skip', 0, 0, /owed/i.test(b) ? 'owed' : '');
  }

  const ci = key(b, 'CI');
  if (ci) {
    const kind = (ci.match(/\(([^)]*)\)/) || [])[1] || '';
    if (/^green/i.test(ci)) r.ci = step('pass');
    else if (/^timeout/i.test(ci)) r.ci = step('fail', 0, 0, 'timeout');
    else r.ci = FALSE_KIND.test(kind) ? step('fail', 0, 1, kind) : step('fail', 1, 0, kind);
  }

  const t = key(b, 'Tokens');
  if (t) {
    for (const [, name, n] of t.matchAll(/([a-z][\w:-]*?)(?:\s*=\s*|\s+)([\d.]+[kMG]?|\?)(?=[\s,]|$)/gi)) {
      if (n === '?') continue;
      const s = name.toLowerCase().startsWith('impl:') ? 'impl' : name.toLowerCase();
      r.tokens[s] = (r.tokens[s] || 0) + tok(n);
    }
  }
  return r;
}

function rollup(checks) {
  if (!checks || !checks.length) return null;
  const failing = checks.filter((c) => /FAILURE|TIMED_OUT|ACTION_REQUIRED|STARTUP_FAILURE|ERROR/.test(c.conclusion || c.state || ''))
    .map((c) => c.name || c.context);
  return { red: failing.length > 0, failing };
}

function stepOfAgent(a) {
  const d = `${a.description || ''} ${a.type || ''}`;
  if (/verif|pre-claim/i.test(d)) return 'verify';
  if (/design/i.test(d)) return 'design';
  if (/review/i.test(d)) return 'review';
  if (/live|browser|simulator/i.test(d)) return 'live';
  return null;
}

function ledger({ entries, prs = [], runs = [], redos = [] }) {
  const L = Object.fromEntries(STEPS.map((s) => [s, { runs: 0, pass: 0, skip: 0, fail: 0, catches: 0, falseAlarms: 0, escapes: 0, escapedWhileSkipped: 0, tokens: 0, agentRuns: 0 }]));
  const byPr = new Map();
  const cls = entries.map((e) => { const c = classify(e); if (e.pr) byPr.set(e.pr, c); return { e, c }; });

  for (const p of prs) {
    const ro = rollup(p.statusCheckRollup);
    const c = byPr.get(p.number);
    if (ro && c && !c.ci) c.ci = { state: ro.red ? 'fail' : 'pass', catches: ro.red ? 1 : 0, falseAlarms: 0, kind: ro.failing.join(',') };
  }
  for (const { c } of cls) {
    for (const s of STEPS) {
      const x = c[s];
      if (!x) continue;
      L[s][x.state]++;
      if (x.state !== 'skip') L[s].runs++;
      L[s].catches += x.catches;
      L[s].falseAlarms += x.falseAlarms;
      for (const [name, n] of Object.entries(c.tokens)) if (name === s) L[s].tokens += n;
    }
  }
  const tokensFromRuns = runs.some((r) => r.agents?.length);
  if (tokensFromRuns) for (const s of STEPS) L[s].tokens = 0;
  for (const r of runs) {
    const seen = new Set();
    for (const a of r.agents || []) {
      const s = stepOfAgent(a);
      if (!s) continue;
      L[s].tokens += (a.out || 0) + (a.in || 0) + (a.cache || 0);
      seen.add(s);
    }
    seen.forEach((s) => L[s].agentRuns++);
  }

  const escapes = [];
  for (const r of redos) {
    const c = byPr.get(r.pr) || cls.find(({ e }) => r.branch && (`auto/${e.title}` === r.branch || e.title.includes(r.branch)))?.c;
    const steps = {};
    for (const s of STEPS) {
      const x = c?.[s];
      if (!x) continue;
      steps[s] = x.state;
      if (x.state === 'skip') L[s].escapedWhileSkipped++; else L[s].escapes++;
    }
    escapes.push({ pr: r.pr, fix: r.fix, subject: r.subject, steps });
  }

  const merged = prs.filter((p) => rollup(p.statusCheckRollup));
  const red = merged.filter((p) => rollup(p.statusCheckRollup).red);
  const verified = cls.filter(({ c }) => c.verify);
  const completed = cls.filter(({ e }) => /completed|partial/.test(e.outcome));
  return {
    steps: L, escapes,
    ci: { merged: merged.length, red: red.map((p) => ({ pr: p.number, failing: rollup(p.statusCheckRollup).failing })) },
    cards: { verified: verified.length, verifyOk: verified.filter(({ c }) => c.verify.state === 'pass' && c.verify.kind !== 'drift').length, verifyDrift: verified.filter(({ c }) => c.verify.kind === 'drift').length, completed: completed.length, cardWrong: completed.filter(({ c }) => c.cardWrong).length },
    entries: entries.length,
  };
}

const k = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n ? `${Math.round(n / 1e3)}k` : '-');
function format(res, since) {
  const out = [`STEP LEDGER since ${since.slice(0, 10)} (${res.entries} journal entries)`,
    'step     runs  pass  skip  fail  catches  false  escapes(+skipped)  tokens  tok/catch'];
  for (const s of STEPS) {
    const x = res.steps[s];
    out.push(`${s.padEnd(8)} ${String(x.runs).padStart(4)}  ${String(x.pass).padStart(4)}  ${String(x.skip).padStart(4)}  ${String(x.fail).padStart(4)}  ${String(x.catches).padStart(7)}  ${String(x.falseAlarms).padStart(5)}  ${`${x.escapes}(+${x.escapedWhileSkipped})`.padStart(17)}  ${k(x.tokens).padStart(6)}  ${x.catches ? k(x.tokens / x.catches) : '-'}`);
  }
  out.push(`Cards: Verify ok ${res.cards.verifyOk}/${res.cards.verified} · drift only ${res.cards.verifyDrift}/${res.cards.verified} · "Card wrong" in ${res.cards.cardWrong}/${res.cards.completed} completed entries`);
  out.push(`CI: merged red ${res.ci.red.length}/${res.ci.merged}${res.ci.red.slice(0, 8).map((r) => ` · #${r.pr} (${r.failing.slice(0, 3).join(', ')}${r.failing.length > 3 ? ', …' : ''})`).join('')}${res.ci.red.length > 8 ? ` +${res.ci.red.length - 8} more` : ''}`);
  for (const e of res.escapes) out.push(`ESCAPE #${e.pr} ← ${e.fix} ${e.subject} — ${Object.entries(e.steps).map(([s, st]) => `${s} ${st}`).join(', ') || 'no journal entry'}`);
  return out.join('\n');
}

module.exports = { parseJournal, classify, rollup, ledger, format };

if (require.main === module) {
  const argv = process.argv;
  const arg = (name, dflt) => { const i = argv.indexOf(name); return i > -1 ? argv[i + 1] : dflt; };
  const since = arg('--since', new Date(Date.now() - 30 * DAY).toISOString());
  const journal = arg('--journal', 'docs/loops/board/journal.md');
  const entries = parseJournal(fs.readFileSync(journal, 'utf8')).filter((e) => Date.parse(e.ts) >= Date.parse(since));
  let prs = [];
  if (!argv.includes('--no-gh')) {
    try {
      prs = require('./prs.js').listPrs({ state: 'merged', search: `merged:>=${since.slice(0, 10)}`, fields: ['number', 'headRefName', 'mergedAt', 'statusCheckRollup'] })
        .filter((p) => p.headRefName.startsWith('auto/'));
    } catch (err) { console.error(`gh unavailable, CI from journal only: ${err.message.split('\n')[0]}`); }
  }
  let runs = [];
  if (!argv.includes('--no-tokens')) runs = require('./run_summary').collect({ root: path.join(require('os').homedir(), '.claude', 'projects'), since, task: 'all' });
  let redos = [];
  if (!argv.includes('--no-redo')) {
    redos = require('./redo_scan').scan({ since }).flatMap((f) => f.redos.map((r) => ({ pr: r.pr, branch: r.branch, fix: f.sha.slice(0, 8), subject: f.subject })));
  }
  const res = ledger({ entries, prs, runs, redos });
  console.log(argv.includes('--json') ? JSON.stringify(res) : format(res, since));
}
