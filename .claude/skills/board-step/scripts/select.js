#!/usr/bin/env node
// Usage: node select.js [--names a b c]   prints one line of JSON   docs/wiki/loop-scripts.md#select
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const cc = require('./card_check.js');
const { config, laneOfComponent, laneOfFile, attended } = require('./config.js');
const { listPrs } = require('./prs.js');

const MAX_SERIES = 5;
const FRESH_MIN = 90;
const MAX_ROOTS = 3;
const MAX_STACK = 2;
const OTHER_LOOPS = /^auto\/(pm|product|retro|audit|groom|intake|decide|attended|overnight)[-/]/;
const isStepPr = (head) => (head.startsWith('auto/') || head.startsWith('board/')) && !OTHER_LOOPS.test(head);

const LARGE = new RegExp(config.largeWhen, 'i');
const BOOKKEEPING = /^docs\/(board|loops)\//;
function lanes(component) {
  return [...new Set(cc.components(component).map(laneOfComponent).filter(Boolean))];
}
function laneName(ls) {
  return [...ls].sort().join('+') || 'docs';
}
function lanesOverlap(ls, files) {
  return files.some((f) => !BOOKKEEPING.test(f) && ls.includes(laneOfFile(f)));
}

function tableCards(root, section) {
  const read = (p) => cc.lf(fs.readFileSync(path.join(root, p), 'utf8'));
  const readme = read(`${cc.BOARD}/README.md`);
  const sec = (readme.split(/^## /m).find((s) => s.split('\n')[0].trim() === section) || '');
  const rowsOf = (text, dir) => text.split('\n').filter((l) => l.startsWith('|'))
    .map((l) => (l.match(/\]\(([^)]+\.md)\)/) || [])[1]).filter(Boolean).map((l) => path.posix.join(dir, l));
  const out = [];
  for (const p of rowsOf(sec, cc.BOARD)) {
    if (path.posix.basename(p) === 'README.md') {
      if (fs.existsSync(path.join(root, p))) out.push(...rowsOf(read(p), path.posix.dirname(p)));
    } else out.push(p);
  }
  return out.filter((p) => fs.existsSync(path.join(root, p)));
}

function loadCard(root, p, check) {
  const text = fs.readFileSync(path.join(root, p), 'utf8');
  const { headers, sections } = cc.parseCard(text);
  const r = check(p, text);
  return {
    card: path.posix.basename(p, '.md'), path: p, headers, sections,
    component: headers.Component || '', lanes: lanes(headers.Component), auto: cc.firstWord(headers.Auto),
    after: cc.afterNames(headers.After), epic: (headers.Epic || '').trim(),
    theme: p.split('/').length > 4 ? p.split('/')[3] : null, errors: r.errors, stale: r.stale,
    research: p.startsWith(`${cc.BOARD}/research/`),
  };
}

function size(card) {
  const approach = card.sections.Approach || '';
  const items = (card.sections['Done when'] || '').split('\n').filter((l) => /^\s*([-*]|\d+\.)\s/.test(l)).length;
  if (LARGE.test(approach) || items > 6) return 'large';
  return items >= 4 ? 'medium' : 'small';
}

function pickSeries(nextCards, researchCards, { done, fenced = () => false, goal = '', canAnchor = () => true }) {
  const eligible = (c, inSeries = new Set()) => c.auto === 'ready' && !c.lanes.some(attended) && !c.errors.length &&
    c.after.every((a) => done.has(a) || inSeries.has(a));
  let anchor = nextCards.find((c) => eligible(c) && !fenced(c) && canAnchor(c));
  if (!anchor) {
    anchor = researchCards.find((c) => eligible(c));
    return anchor ? [anchor] : [];
  }
  const series = [anchor];
  const groups = [
    (c) => c.after.includes(anchor.card),
    (c) => (anchor.epic && c.epic === anchor.epic) || (anchor.theme && c.theme === anchor.theme),
    (c) => cc.components(c.component).some((x) => cc.components(anchor.component).includes(x)),
  ];
  const byGoal = (a, b) => (goal.includes(b.card) ? 1 : 0) - (goal.includes(a.card) ? 1 : 0);
  const anchorIsLarge = size(anchor) === 'large';
  let medium = size(anchor) === 'medium' ? 1 : 0;
  const full = () => series.length >= MAX_SERIES || anchorIsLarge || medium >= 2;
  for (const g of groups) {
    const pool = nextCards.filter((c) => !series.includes(c) && g(c)).sort(byGoal);
    for (const c of pool) {
      if (full()) return series;
      if (series.includes(c) || fenced(c) || !eligible(c, new Set(series.map((s) => s.card)))) continue;
      if (/split (it )?at pickup/i.test(c.sections.Approach || '')) return series;
      const s = size(c);
      if (s === 'large') continue;
      series.push(c);
      if (s === 'medium') medium++;
    }
  }
  return series;
}

function interrupted(claimed, { now, lastCommit, prBranches }) {
  const byBranch = new Map();
  for (const c of claimed) {
    const b = (c.headers.Branch || '').replace(/`/g, '').trim();
    if (!byBranch.has(b)) byBranch.set(b, []);
    byBranch.get(b).push(c);
  }
  const fresh = [], resume = [];
  for (const [branch, cards] of byBranch) {
    if (prBranches.has(branch)) continue;
    const times = [...cards.map((c) => Date.parse(c.headers.Claimed)), Date.parse(lastCommit(branch) || '')].filter((t) => !isNaN(t));
    const newest = Math.max(...times, 0);
    ((now - newest) / 6e4 < FRESH_MIN ? fresh : resume).push({ branch, cards });
  }
  return { fresh, resume };
}

const branchOf = (c) => (c.headers.Branch || '').replace(/`/g, '').trim();

function holdersOf(claimed, openPrs, freshSeries) {
  const comps = (cards) => new Set(cards.flatMap((c) => cc.components(c.component)));
  return [
    ...openPrs.map((p) => ({ branch: p.branch, pr: p.number, components: comps(claimed.filter((c) => branchOf(c) === p.branch)) })),
    ...freshSeries.map((f) => ({ branch: f.branch, pr: null, components: comps(f.cards) })),
  ];
}

function chainOf(branch, openPrs) {
  const byHead = new Map(openPrs.map((p) => [p.branch, p]));
  const chain = [branch];
  for (let p = byHead.get(branch); p && p.base !== 'main' && byHead.has(p.base) && !chain.includes(p.base); p = byHead.get(p.base)) chain.unshift(p.base);
  return chain;
}
const isRoot = (p, openPrs) => p.base === 'main' || !openPrs.some((q) => q.branch === p.base);

function stackTips(openPrs, holders) {
  return openPrs.filter((p) => !openPrs.some((q) => q.base === p.branch) && chainOf(p.branch, openPrs).length < MAX_STACK &&
    holders.some((h) => h.branch === p.branch && h.components.size));
}

const touches = (c, comps) => cc.components(c.component).some((x) => comps.has(x));

function chooseSeries({ nextCards, researchCards, done, goal = '', openPrs, holders, laneFiles = () => [] }) {
  const fencedBy = (hs) => (c) => !c.research && hs.some((h) => touches(c, h.components));
  const roots = openPrs.filter((p) => isRoot(p, openPrs)).length;
  let blocked = '';
  if (roots < MAX_ROOTS) {
    const series = pickSeries(nextCards, researchCards, { done, fenced: fencedBy(holders), goal });
    if (series.length && roots === MAX_ROOTS - 1) {
      const files = laneFiles();
      if (files.includes('<unknown>') || lanesOverlap([...new Set(series.flatMap((c) => c.lanes))], files)) blocked = `${roots} series PRs open and the next series shares their lanes`;
      else return { series, stackOn: null };
    } else if (series.length) return { series, stackOn: null };
  } else blocked = `${roots} series PRs open`;
  for (const tip of stackTips(openPrs, holders)) {
    const chain = new Set(chainOf(tip.branch, openPrs));
    const chainComps = new Set(holders.filter((h) => chain.has(h.branch)).flatMap((h) => [...h.components]));
    const series = pickSeries(nextCards, [], { done, goal, fenced: fencedBy(holders.filter((h) => !chain.has(h.branch))), canAnchor: (c) => touches(c, chainComps) });
    if (series.length) return { series, stackOn: { pr: tip.number, branch: tip.branch } };
  }
  return { series: [], stackOn: null, blocked };
}

const item = (c) => ({ card: c.card, path: c.path, component: c.component, lane: laneName(c.lanes), stale: c.stale, auto: c.auto });

function main(root, argv) {
  const sh = (cmd, args) => execFileSync(cmd, args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const gitq = (...a) => { try { return sh('git', a).trim(); } catch { return null; } };
  const out = (o) => { console.log(JSON.stringify({ series: [], stackOn: null, openPrs: [], fence: { limit: MAX_ROOTS, used: 0 }, ...o })); };
  const ctx = cc.makeCtx(root);
  const check = (p, t) => cc.checkCard(p, t, ctx);
  const named = argv.includes('--names') ? argv.slice(argv.indexOf('--names') + 1) : null;

  if (gitq('fetch', 'origin', '--quiet') === null) return out({ action: 'stop', reason: 'git fetch origin failed (network or auth)' });
  let prs = [];
  try { prs = listPrs({ cwd: root, fields: ['number', 'headRefName', 'baseRefName'] }); }
  catch (e) { return out({ action: 'stop', reason: `listing PRs failed: ${String(e.stderr || e.message).trim().split('\n')[0]}` }); }
  const stepPrs = prs.filter((p) => isStepPr(p.headRefName));
  const openPrs = stepPrs.map((p) => ({ number: p.number, branch: p.headRefName, base: p.baseRefName || 'main' }));
  const all = cc.boardCards(root, ['next', 'research', 'in-progress', 'done']);
  const done = new Set(all.filter((p) => p.startsWith(`${cc.BOARD}/done/`)).map((p) => path.posix.basename(p, '.md')));
  const claimed = all.filter((p) => p.startsWith(`${cc.BOARD}/in-progress/`)).map((p) => loadCard(root, p, check)).filter((c) => c.headers.Claimed && !done.has(c.card));

  if (named) {
    const want = named.map((n) => path.posix.basename(n.replace(/\\/g, '/'), '.md'));
    const pool = all.filter((p) => !p.startsWith(`${cc.BOARD}/done/`));
    const missing = want.filter((n) => !pool.some((p) => path.posix.basename(p, '.md') === n));
    if (missing.length) {
      const close = missing.map((n) => `${n}? ${pool.map((p) => path.posix.basename(p, '.md')).filter((c) => c.includes(n.split('-')[0])).slice(0, 3).join(', ')}`);
      return out({ action: 'stop', reason: `not found: ${close.join('; ')}`, openPrs });
    }
    let cards = want.map((n) => loadCard(root, pool.find((p) => path.posix.basename(p, '.md') === n), check));
    const human = cards.flatMap((c) => c.lanes).map(attended).find(Boolean);
    if (human) return out({ action: 'stop', reason: `needs ${human.needs}: run /board-attended <card>`, openPrs });
    const names = new Set(cards.map((c) => c.card));
    cards = cards.sort((a, b) => (a.after.includes(b.card) ? 1 : b.after.includes(a.card) ? -1 : 0));
    const notes = cards.flatMap((c) => c.after.filter((a) => !done.has(a) && !names.has(a)).map((a) => `${c.card} After ${a} not done`));
    const isClaimed = cards.every((c) => c.path.includes('/in-progress/'));
    const branch = isClaimed ? branchOf(cards[0]) : undefined;
    const holders = holdersOf(claimed, openPrs, []);
    const tip = isClaimed ? null : stackTips(openPrs, holders).find((t) => {
      const chain = new Set(chainOf(t.branch, openPrs));
      return cards.some((c) => holders.some((h) => chain.has(h.branch) && touches(c, h.components)));
    });
    return out({ action: isClaimed ? 'resume' : 'run', branch, reason: ['named', ...notes, ...cards.filter((c) => c.errors.length).map((c) => `${c.card}: ${c.errors.length} card_check errors`)].join('; '),
      series: cards.map(item), stackOn: isClaimed ? stackedOn(cards) : null, stackCandidate: tip ? { pr: tip.number, branch: tip.branch } : null,
      openPrs, fence: { limit: MAX_ROOTS, used: stepPrs.length } });
  }

  const dirty = sh('git', ['status', '--porcelain']).split('\n').filter(Boolean).map((l) => l.slice(3));
  if (dirty.length) return out({ action: 'stop', reason: `dirty tree: ${dirty.slice(0, 5).join(', ')}`, openPrs });

  const now = Date.now();
  const { fresh, resume } = interrupted(claimed, {
    now, prBranches: new Set(prs.map((p) => p.headRefName)),
    lastCommit: (b) => b && gitq('log', '-1', '--format=%cI', `origin/${b}`),
  });
  if (resume.length) return out({ action: 'resume', reason: `interrupted series on ${resume[0].branch}`, branch: resume[0].branch, series: resume[0].cards.map(item), stackOn: stackedOn(resume[0].cards), openPrs, fence: { limit: MAX_ROOTS, used: stepPrs.length } });
  if (gitq('merge-base', '--is-ancestor', 'HEAD', 'origin/main') === null) return out({ action: 'stop', reason: 'main diverged: HEAD is not an ancestor of origin/main', openPrs });

  const holders = holdersOf(claimed, openPrs, fresh);
  const fencedNow = (c) => !c.research && holders.some((h) => touches(c, h.components));
  const goalPath = path.join(root, 'docs/loops/board/goal.md');
  const goal = fs.existsSync(goalPath) && now - fs.statSync(goalPath).mtimeMs < 14 * 864e5 ? fs.readFileSync(goalPath, 'utf8') : '';
  const nextCards = tableCards(root, 'Next').map((p) => loadCard(root, p, check));
  const researchCards = tableCards(root, 'Research').map((p) => loadCard(root, p, check));
  const fence = { limit: MAX_ROOTS, used: openPrs.filter((p) => isRoot(p, openPrs)).length };
  const why = () => [...nextCards, ...researchCards].filter((c) => c.auto !== 'ready' || c.errors.length || fencedNow(c))
    .slice(0, 8).map((c) => `${c.card}: ${c.errors.length ? 'card_check error' : fencedNow(c) ? 'open-PR fence' : c.auto}`).join('; ');
  if (!nextCards.length && !researchCards.length) return out({ action: 'idle', reason: 'all_done: Next and Research are empty', openPrs, fence });

  const laneFiles = () => openPrs.filter((p) => isRoot(p, openPrs)).flatMap((p) => {
    try { return sh('gh', ['pr', 'diff', String(p.number), '--name-only']).split('\n').filter(Boolean); } catch { return ['<unknown>']; }
  });
  const { series, stackOn, blocked } = chooseSeries({ nextCards, researchCards, done, goal, openPrs, holders, laneFiles });
  if (!series.length) return out({ action: 'idle', reason: blocked ? `open-PR fence: ${blocked}, nothing to stack` : `no eligible card (${why()})`, openPrs, fence });
  const held = fresh.length ? `; fresh claim on ${fresh.map((f) => f.branch).join(', ')} held` : '';
  return out({ action: 'run', reason: `anchor ${series[0].card}${stackOn ? `, stacked on #${stackOn.pr}` : ''}${held}`, series: series.map(item), stackOn, openPrs, fence });
}

function stackedOn(cards) {
  const b = (cards[0].headers['Stacked on'] || '').replace(/`/g, '').trim();
  return b ? { branch: b } : null;
}

module.exports = { isStepPr, lanes, laneName, lanesOverlap, pickSeries, interrupted, size, tableCards, holdersOf, chainOf, stackTips, chooseSeries, MAX_STACK };
if (require.main === module) {
  let root = process.cwd();
  try { root = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim(); } catch { /* cwd */ }
  main(root, process.argv.slice(2));
}
