#!/usr/bin/env node
// Usage: node sweep_check.js            `<thread id>\t<card | retro | pm>` per thread with an unapplied answer, or `SWEEP: nothing`
//        node sweep_check.js --intake   `INTAKE: pending` or `INTAKE: nothing`
// docs/wiki/loop-scripts.md#sweep_check
const fs = require('fs');
const path = require('path');
const cc = require('./card_check.js');
const { config } = require('./config.js');
const { api } = require('./discord.js');

const LOOPS = 'docs/loops/board';
const WEEK = 7 * 864e5;
const read = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '');

const hasUnappliedAnswer = (oldestFirst) => {
  const lastConfirmation = oldestFirst.findLastIndex((m) => m.author.bot && m.content.includes('→'));
  return oldestFirst.slice(lastConfirmation + 1).some((m) => !m.author.bot);
};

function threadsToRead(root) {
  const threads = cc.boardCards(root, ['next', 'research', 'someday', 'in-progress', 'suggested']).flatMap((card) => {
    const m = read(path.join(root, card)).match(/^\*\*Thread:\*\* (\d+)/m);
    return m ? [[m[1], path.posix.basename(card, '.md')]] : [];
  });
  for (const label of ['retro', 'pm']) {
    const ids = [...read(path.join(root, LOOPS, `${label}.md`)).matchAll(/Thread: (\d+)/g)];
    if (ids.length) threads.push([ids.at(-1)[1], label]);
  }
  return threads;
}

async function sweep(root) {
  const pending = [];
  for (const [id, label] of threadsToRead(root)) {
    try {
      const newestFirst = await api(`/channels/${id}/messages?limit=50`);
      if (hasUnappliedAnswer(newestFirst.reverse())) pending.push(`${id}\t${label}`);
    } catch (e) { console.error(`skip ${label}: ${e.message}`); }
  }
  console.log(pending.length ? pending.join('\n') : 'SWEEP: nothing');
}

async function intake(root) {
  const log = read(path.join(root, LOOPS, 'intake.md'));
  let pending = false;
  for (const [name, id] of Object.entries(config.discord.intake)) {
    const last = (log.match(new RegExp(`^${name} last: (\\d+)`, 'm')) || [])[1];
    const isNew = (m) => (last ? BigInt(m.id) > BigInt(last) : Date.parse(m.timestamp) > Date.now() - WEEK);
    pending ||= (await api(`/channels/${id}/messages?limit=50`)).some((m) => !m.author.bot && isNew(m));
  }
  console.log(pending ? 'INTAKE: pending' : 'INTAKE: nothing');
}

module.exports = { hasUnappliedAnswer, threadsToRead };
if (require.main === module) {
  const task = process.argv.includes('--intake') ? intake : sweep;
  task(process.cwd()).catch((e) => { console.error(`sweep_check: ${e.message}`); process.exitCode = 1; });
}
