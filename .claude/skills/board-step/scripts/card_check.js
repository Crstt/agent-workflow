#!/usr/bin/env node
// Usage: node card_check.js [--json] [card.md ...]   exit 1 on any ERROR   docs/wiki/loop-scripts.md#card_check
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { config, laneOfComponent, attended } = require('./config.js');

const BOARD = 'docs/board';
const OPEN_COLUMNS = ['next', 'research', 'suggested', 'in-progress'];
const lf = (s) => s.replace(/\r/g, '');
const git = (root, args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });

function parseCard(text) {
  const t = lf(text);
  const headers = {};
  for (const line of t.split('\n')) {
    if (/^(---|## )/.test(line)) break;
    const m = line.match(/^\*\*([\w ]+):\*\*\s*(.*)$/);
    if (m && !(m[1] in headers)) headers[m[1]] = m[2].trim();
  }
  const sections = {};
  for (const chunk of t.split(/^## /m).slice(1)) {
    const nl = chunk.indexOf('\n');
    const name = (nl < 0 ? chunk : chunk.slice(0, nl)).trim();
    if (!(name in sections)) sections[name] = (nl < 0 ? '' : chunk.slice(nl + 1)).replace(/\n---\s*$/, '').trim();
  }
  return { headers, sections, title: (t.match(/^# (.*)$/m) || [, ''])[1].trim() };
}

const firstWord = (s) => ((s || '').trim().split(/\s+/)[0] || '').toLowerCase();
const components = (s) => (s || '').split(/[\/,+&]| and /).map((c) => c.trim().toLowerCase()).filter(Boolean);

function afterNames(value) {
  const v = (value || '').trim();
  if (!v || /^none\b/i.test(v)) return [];
  const names = new Set();
  for (const m of v.matchAll(/\]\(([^)]+)\.md\)/g)) names.add(path.posix.basename(m[1]));
  for (const m of v.replace(/\]\([^)]*\)/g, ']').matchAll(/(?<![\w#/.:-])(BUG-\d+-[a-z0-9-]+|(?=[a-z0-9-]*[a-z])[a-z0-9]+(?:-[a-z0-9]+)+)(?![\w/-])/g)) names.add(m[1]);
  return [...names];
}

const REF = /(?<![\w/.:-])((?:\.{0,2}(?:\([\w,-]+\)|[\w-]*)\/)*[\w.-]+\.[A-Za-z][\w]*):(\d+)(?:[-–](\d+))?(?:[` ]*\(([^)\n]*)\))?/g;
const SYMBOL_REF = /`((?:\.{0,2}(?:\([\w,-]+\)|[\w-]*)\/)*[\w.-]+\.[A-Za-z]\w*) \(([A-Za-z_$][\w$.#]*(?:\(\))?)\)`/g;
const SYMBOL = /^[A-Za-z_$][\w$.#:]*(\(\))?$/;
function refs(text) {
  const body = lf(text).split(/^## Resolution/m)[0];
  const out = [];
  for (const m of body.matchAll(REF)) {
    const sym = m[4] && SYMBOL.test(m[4].trim().replace(/`/g, '')) ? m[4].trim().replace(/`/g, '') : null;
    out.push({ raw: m[0].replace(/[` ]*\(.*$/, ''), file: m[1], line: +m[2], end: +(m[3] || m[2]), symbol: sym });
  }
  for (const m of body.matchAll(SYMBOL_REF)) out.push({ raw: m[1], file: m[1], line: null, end: null, symbol: m[2] });
  return out;
}

function listFiles(root) {
  try { return git(root, ['ls-files']).split('\n').filter(Boolean); } catch { return []; }
}

function resolveFile(root, cardRel, file, files) {
  const tries = [file, path.posix.join(path.posix.dirname(cardRel), file),
    ...config.packageRoots.map((p) => `${p}/${file}`)];
  for (const t of tries) {
    const n = path.posix.normalize(t);
    if (!n.startsWith('..') && fs.existsSync(path.join(root, n)) && fs.statSync(path.join(root, n)).isFile()) return { path: n };
  }
  const hits = files.filter((f) => f === file || f.endsWith('/' + file.replace(/^(\.\.?\/)+/, '')));
  if (hits.length === 1) return { path: hits[0] };
  return hits.length ? { ambiguous: hits.length } : null;
}

function hasSymbol(lines, symbol) {
  const text = lines.join('\n');
  const s = symbol.replace(/\(\)$/, '');
  return [s, s.split(/[.#:]/).filter(Boolean).pop()].some((x) => x && text.includes(x));
}

const citedWindow = (lines, ref) => lines.slice(Math.max(0, ref.line - 11), ref.end + 10);

const NOT_LOCALLY_CHECKABLE = new RegExp(`\\b(${config.notLocallyCheckable})\\b`, 'i');

function checkCard(cardRel, text, ctx) {
  const { headers, sections } = parseCard(text);
  const errors = [], warnings = [];
  const column = cardRel.replace(/^docs\/board\//, '').split('/')[0];
  const auto = firstWord(headers.Auto);
  const ready = auto === 'ready';

  const doneWhen = sections['Done when'];
  if (column === 'next' && !(doneWhen && doneWhen.replace(/_\(.*?\)_/gs, '').trim())) errors.push('missing or empty ## Done when');
  if (ready && doneWhen && NOT_LOCALLY_CHECKABLE.test(doneWhen)) errors.push(`ready card's Done when needs "${doneWhen.match(NOT_LOCALLY_CHECKABLE)[0]}" (make it manual, or make Done when locally checkable)`);
  for (const component of components(headers.Component)) {
    const lane = laneOfComponent(component);
    if (!lane) errors.push(`Component "${component}" is in no lane of loop.config.json`);
    const human = attended(lane);
    if (ready && human && !cardRel.includes(`/next/${human.theme}/`)) errors.push(`ready card names ${component}, which needs ${human.needs} — split it into a next/${human.theme}/ card`);
  }

  for (const name of afterNames(headers.After)) if (!ctx.cardNames.has(name)) errors.push(`After names "${name}", which is no card under docs/board/`);

  const cited = new Set();
  for (const r of refs(text)) {
    const hit = resolveFile(ctx.root, cardRel, r.file, ctx.files);
    if (!hit) { errors.push(`${r.raw}: file not found`); continue; }
    if (hit.ambiguous) { warnings.push(`${r.raw}: ${hit.ambiguous} files match — write the full path`); continue; }
    cited.add(hit.path);
    const lines = lf(fs.readFileSync(path.join(ctx.root, hit.path), 'utf8')).split('\n');
    if (r.symbol) {
      if (!hasSymbol(lines, r.symbol)) errors.push(`${r.raw} (${r.symbol}): symbol not in ${hit.path}`);
      else if (r.line !== null && !hasSymbol(citedWindow(lines, r), r.symbol)) warnings.push(`${r.raw} (${r.symbol}): the symbol moved — drop the line number`);
      continue;
    }
    if (r.line < 1 || r.end > lines.length) errors.push(`${r.raw}: ${hit.path} has ${lines.length} lines`);
    else warnings.push(`${r.raw}: no (symbol) — write path (symbol)`);
  }

  let stale = false;
  const v = (headers.Verified || '').match(/\b([0-9a-f]{7,40})\b\s+(\d{4}-\d{2}-\d{2})/);
  if (!v) { warnings.push('no **Verified:** <sha> <date>'); stale = true; }
  else {
    const ageDays = (ctx.today - new Date(v[2] + 'T00:00:00Z')) / 864e5;
    const log = ctx.gitLog(v[1], [...cited]);
    if (log === null) { warnings.push(`Verified sha ${v[1]} is not in this repo`); stale = true; }
    else if (ageDays > 7) { warnings.push(`Verified ${v[2]} is ${Math.floor(ageDays)} days old`); stale = true; }
    else if (log.trim()) { warnings.push(`cited files changed since ${v[1]}: ${[...new Set(log.trim().split('\n'))].slice(0, 3).join(', ')}`); stale = true; }
  }
  for (const s of ['Evidence', 'Parity']) if (!(s in sections) && column !== 'research') warnings.push(`no ## ${s} (old format)`);
  return { card: cardRel, errors, warnings, stale, citedFiles: [...cited] };
}

function boardCards(root, columns = OPEN_COLUMNS) {
  const out = [];
  for (const col of columns) {
    const dir = path.join(root, BOARD, col);
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir, { recursive: true })) {
      const p = `${BOARD}/${col}/${String(f).replace(/\\/g, '/')}`;
      if (p.endsWith('.md') && !/\/(README|TEMPLATE)\.md$/.test(p)) out.push(p);
    }
  }
  return out;
}

function makeCtx(root, today = new Date()) {
  const all = boardCards(root, fs.existsSync(path.join(root, BOARD)) ? fs.readdirSync(path.join(root, BOARD)).filter((d) => fs.statSync(path.join(root, BOARD, d)).isDirectory()) : []);
  let base = 'origin/main';
  try { git(root, ['rev-parse', '--verify', '--quiet', base]); } catch { base = 'HEAD'; }
  return {
    root, today, files: listFiles(root),
    cardNames: new Set(all.map((p) => path.posix.basename(p, '.md'))),
    gitLog(sha, files) {
      try { git(root, ['cat-file', '-e', `${sha}^{commit}`]); } catch { return null; }
      if (!files.length) return '';
      try { return git(root, ['log', '--format=', '--name-only', `${sha}..${base}`, '--', ...files]); } catch { return null; }
    },
  };
}

function run(root, cards, ctx = makeCtx(root)) {
  const list = cards.length ? cards.map((c) => path.relative(root, path.resolve(root, c)).replace(/\\/g, '/')) : boardCards(root);
  return list.map((c) => checkCard(c, fs.readFileSync(path.join(root, c), 'utf8'), ctx));
}

module.exports = { parseCard, afterNames, refs, checkCard, boardCards, makeCtx, run, firstWord, components, lf, BOARD };

if (require.main === module) {
  const args = process.argv.slice(2);
  const json = args.includes('--json');
  let root = process.cwd();
  try { root = git(root, ['rev-parse', '--show-toplevel']).trim(); } catch { /* cwd */ }
  const results = run(root, args.filter((a) => a !== '--json'));
  if (json) console.log(JSON.stringify(results));
  else {
    for (const r of results) {
      for (const e of r.errors) console.log(`ERROR ${r.card}: ${e}`);
      for (const w of r.warnings) console.log(`WARN  ${r.card}: ${w}`);
      if (r.stale) console.log(`STALE ${r.card}`);
    }
    const e = results.reduce((n, r) => n + r.errors.length, 0);
    console.log(`CARDS: ${results.length} checked, ${e} errors, ${results.reduce((n, r) => n + r.warnings.length, 0)} warnings`);
  }
  process.exitCode = results.some((r) => r.errors.length) ? 1 : 0;
}
