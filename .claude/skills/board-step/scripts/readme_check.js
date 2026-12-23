#!/usr/bin/env node
// Usage: node readme_check.js [--self-test]   from the repo root   docs/wiki/loop-scripts.md#readme_check
const fs = require('fs');
const path = require('path');
const BOARD = 'docs/board';
const COLUMNS = { Suggested: 'suggested', Next: 'next', 'In progress': 'in-progress', Research: 'research' };
const lf = (s) => s.replace(/\r/g, '');
const firstWord = (s) => (s.trim().split(/\s+/)[0] || '');

function check(files, cards, doneCards = new Set(), doneIndex = '') {
  const out = [];
  const rows = [];
  for (const [file, text] of Object.entries(files)) {
    const theme = file !== 'README.md';
    for (const sec of theme ? ['\n' + text] : text.split(/^## /m).slice(1)) {
      const column = theme ? file.split('/')[0] : COLUMNS[sec.split('\n')[0].trim()];
      if (!column) continue;
      const tbl = sec.split('\n').filter((l) => l.startsWith('|'));
      const auto = tbl.length ? tbl[0].split(/(?<!\\)\|/).slice(1, -1).map((c) => c.trim()).indexOf('Auto') : -1;
      for (const l of tbl.slice(2)) {
        const cells = l.split(/(?<!\\)\|/).slice(1, -1).map((c) => c.trim());
        const m = l.match(/\]\(([^)]+)\)/);
        if (m) rows.push({ link: path.posix.join(path.posix.dirname(file), m[1]), column, auto: auto < 0 ? null : firstWord(cells[auto] || ''), src: file });
      }
    }
  }
  for (const [card, want] of Object.entries(cards)) {
    const mine = rows.filter((r) => r.link === card);
    if (mine.length !== 1) out.push(`${card}: ${mine.length} README rows (want 1)`);
    for (const r of mine) {
      if (r.column !== card.split('/')[0]) out.push(`${card}: row is in the ${r.column} table (${r.src})`);
      const index = path.posix.dirname(card) + '/README.md';
      const wantSrc = want !== null && index in files ? index : 'README.md';
      if (r.src !== wantSrc) out.push(`${card}: row is in ${r.src} (want ${wantSrc})`);
      if (want !== null && r.auto !== null && r.auto !== want) out.push(`${card}: Auto cell "${r.auto}" but card says "${want}"`);
    }
  }
  const merged = (l) => l.startsWith('in-progress/') && doneCards.has(l.replace(/^in-progress\//, 'done/'));
  for (const r of rows) if (!(r.link in cards) && !merged(r.link)) out.push(`${r.src}: row links ${r.link}, which is not a card in its column`);
  const done = (doneIndex.split(/^## Done$/m)[1] || '').split(/^(?:---|## )/m)[0].split('\n').filter((l) => l.trim());
  done.slice(0, -1).forEach((l) => { if (!l.endsWith(' ·')) out.push(`Done line missing trailing " ·": ${l.slice(0, 60)}`); });
  const seen = new Set();
  for (const l of done) {
    const link = (l.match(/\]\(([^)]+)\)/) || [])[1];
    if (link && seen.has(link)) out.push(`Done link appears twice: ${link}`);
    seen.add(link);
  }
  return out;
}

function selfTest() {
  const assert = require('assert');
  const readme = () => `## Next\n\n| Card | What | Component | Auto |\n|---|---|---|---|\n| [a](next/a.md) | x | Docs | ready |\n\n## Research\n`;
  const doneIdx = (done) => `# Done\n\n## Done\n\n${done}\n`;
  const cards = { 'next/a.md': 'ready' };
  assert.deepStrictEqual(check({ 'README.md': readme() }, cards, new Set(), doneIdx('[x](x.md) ·\n[y](y.md)')), []);
  assert.deepStrictEqual(check({ 'README.md': lf(readme().replace(/\n/g, '\r\n')) }, cards, new Set(), lf(doneIdx('[x](x.md) ·\n[y](y.md)').replace(/\n/g, '\r\n'))), []);
  const bad = check({ 'README.md': readme() }, cards, new Set(), doneIdx('[x](x.md)\n[x](x.md) ·\n[y](y.md)'));
  assert(bad.some((l) => l.startsWith('Done line missing')) && bad.some((l) => l.startsWith('Done link appears twice')), bad.join('\n'));
  assert(check({ 'README.md': readme() }, { ...cards, 'next/b.md': 'ready' }).some((l) => l.startsWith('next/b.md: 0')));
  assert(check({ 'README.md': readme() }, { 'next/a.md': 'manual' }).some((l) => l.includes('Auto cell')));
  const idx = '| Card | What | Auto |\n|---|---|---|\n| [c](c.md) | x | ready |\n';
  const main = readme().replace('## Research', '| [t/](next/t/README.md) | theme | ready |\n\n## Research');
  const themed = { 'next/t/README.md': null, 'next/t/c.md': 'ready' };
  assert.deepStrictEqual(check({ 'README.md': main, 'next/t/README.md': idx }, { ...cards, ...themed }), []);
  const moved = main.replace('| [t/]', '| [c](next/t/c.md) | x | Docs | ready |\n| [t/]');
  assert(check({ 'README.md': moved, 'next/t/README.md': idx }, { ...cards, ...themed }).some((l) => l.includes('want next/t/README.md')));
  const esc = readme().replace('| x |', '| a \\| b |');
  assert.deepStrictEqual(check({ 'README.md': esc }, cards), []);
  const ip = readme().replace('## Research', '## In progress\n\n| Card | What | Component | Auto |\n|---|---|---|---|\n| [m](in-progress/m.md) | x | Docs | ready |\n\n## Research');
  assert.deepStrictEqual(check({ 'README.md': ip }, cards, new Set(['done/m.md'])), []);
  assert(check({ 'README.md': ip }, cards).some((l) => l.includes('in-progress/m.md')));
  console.log('self-test: ok');
}

if (process.argv.includes('--self-test')) selfTest();
else {
  const read = (p) => lf(fs.readFileSync(path.join(BOARD, p), 'utf8'));
  const files = { 'README.md': read('README.md') };
  const cards = {};
  for (const col of Object.values(COLUMNS)) {
    if (!fs.existsSync(path.join(BOARD, col))) continue;
    for (const f of fs.readdirSync(path.join(BOARD, col), { recursive: true })) {
      const p = `${col}/${f.replace(/\\/g, '/')}`;
      if (!p.endsWith('.md')) continue;
      if (path.posix.basename(p) === 'README.md') { files[p] = read(p); cards[p] = null; }
      else cards[p] = firstWord((read(p).match(/^\*\*Auto:\*\*\s*(.*)$/m) || [, ''])[1]);
    }
  }
  const done = new Set();
  if (fs.existsSync(path.join(BOARD, 'done'))) {
    for (const f of fs.readdirSync(path.join(BOARD, 'done'), { recursive: true })) done.add(`done/${String(f).replace(/\\/g, '/')}`);
  }
  const doneIndex = fs.existsSync(path.join(BOARD, 'done/README.md')) ? read('done/README.md') : '';
  const problems = check(files, cards, done, doneIndex);
  console.log(problems.length ? problems.join('\n') : 'README: ok');
  const cardErrors = require('./card_check.js').run(process.cwd(), []).flatMap((r) => r.errors.map((e) => `card ${r.card}: ${e}`));
  console.log(cardErrors.length ? cardErrors.join('\n') : 'CARDS: ok (warnings: node .claude/skills/board-step/scripts/card_check.js)');
  process.exitCode = problems.length || cardErrors.length ? 1 : 0;
}
