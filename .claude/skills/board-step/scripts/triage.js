#!/usr/bin/env node
// Usage: node triage.js [--json]   docs/wiki/loop-scripts.md#triage
const fs = require('fs');
const path = require('path');
const cc = require('./card_check.js');

const ASKED = ['needs-decision', 'waiting', 'blocked'];

function triage(root, ctx = cc.makeCtx(root)) {
  const open = cc.boardCards(root, ['next', 'research', 'someday', 'in-progress', 'suggested']);
  const text = Object.fromEntries(open.map((c) => [c, fs.readFileSync(path.join(root, c), 'utf8')]));
  const hdr = (c) => cc.parseCard(text[c]).headers;
  const set = open.filter((c) => c.includes('/suggested/') || (ASKED.includes(cc.firstWord(hdr(c).Auto)) && !c.includes('/research/')));
  const cited = Object.fromEntries(open.map((c) => [c, cc.checkCard(c, text[c], ctx).citedFiles]));
  return set.map((c) => {
    const h = hdr(c);
    const asNext = c.replace('/suggested/', '/next/').replace('/someday/', '/next/');
    const promoted = text[c].replace(/^\*\*Auto:\*\*.*$/m, '**Auto:** ready');
    const r = cc.checkCard(asNext, promoted, ctx);
    const overlaps = open.filter((o) => o !== c && cited[o].some((f) => cited[c].includes(f)))
      .map((o) => ({ card: path.posix.basename(o, '.md'), files: cited[o].filter((f) => cited[c].includes(f)) }));
    return {
      card: path.posix.basename(c, '.md'), path: c, column: c.split('/')[2], auto: h.Auto || '',
      kind: h.Kind || '', component: h.Component || '', epic: h.Epic || '', after: cc.afterNames(h.After),
      stale: r.stale, errors: r.errors, overlaps, verify: r.stale || r.errors.length > 0,
    };
  });
}

module.exports = { triage };

if (require.main === module) {
  let root = process.cwd();
  try { root = require('child_process').execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim(); } catch { /* cwd */ }
  const rows = triage(root);
  if (process.argv.includes('--json')) console.log(JSON.stringify(rows, null, 1));
  else {
    for (const r of rows) {
      console.log(`${r.verify ? 'VERIFY' : 'FRESH '} ${r.column}\t${r.card}\t${r.kind || cc.firstWord(r.auto)}\t${r.component}`);
      for (const e of r.errors) console.log(`  error: ${e}`);
      for (const o of r.overlaps) console.log(`  overlaps ${o.card}: ${o.files.join(', ')}`);
    }
    console.log(`TRIAGE: ${rows.length} cards, ${rows.filter((r) => r.verify).length} to verify`);
  }
}
