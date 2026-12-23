#!/usr/bin/env node
// Usage: node run_summary.js [--since <ISO>] [--task board-step|board-attended|all] [--json] [--root <dir>]   docs/wiki/loop-scripts.md#run_summary
const fs = require('fs');
const path = require('path');
const os = require('os');
const { repoName } = require('./config.js');

const TASKS = ['board-step', 'board-attended'];
const read = (f) => fs.readFileSync(f, 'utf8').split('\n').filter(Boolean)
  .map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
const k = (n) => (n > 1e6 ? `${(n / 1e6).toFixed(1)}M` : `${Math.round(n / 1e3)}k`);

function usage(lines) {
  const u = { out: 0, in: 0, cache: 0 };
  for (const x of lines) {
    const m = x.type === 'assistant' && x.message?.usage;
    if (!m) continue;
    u.out += m.output_tokens || 0;
    u.in += (m.input_tokens || 0) + (m.cache_creation_input_tokens || 0);
    u.cache += m.cache_read_input_tokens || 0;
  }
  return u;
}

function taskOf(head, tasks) {
  for (const t of tasks) {
    if (head.includes(`<scheduled-task name=\\"${t}\\"`) || head.includes(`<command-name>/${t}</command-name>`)) return t;
  }
  return null;
}

function summarize(file, lines, task) {
  const ts = lines.map((x) => x.timestamp).filter(Boolean).sort();
  const tools = {};
  const errors = [];
  let guard = 0;
  for (const x of lines) {
    if (x.isApiErrorMessage) errors.push(`API ${x.apiError || x.error}: ${(x.message?.content?.[0]?.text || '').slice(0, 100)}`);
    const c = x.message?.content;
    if (!Array.isArray(c)) continue;
    for (const b of c) {
      if (b.type === 'tool_use') { const n = b.name.split('__').pop(); tools[n] = (tools[n] || 0) + 1; }
      if (b.type === 'tool_result' && b.is_error) {
        const t = (typeof b.content === 'string' ? b.content : JSON.stringify(b.content)).replace(/\s+/g, ' ');
        if (t.includes('board-step guard')) guard++;
        errors.push(t.slice(0, 140));
      }
    }
  }
  const texts = lines.filter((x) => x.type === 'assistant')
    .flatMap((x) => (x.message.content || []).filter((b) => b.type === 'text').map((b) => b.text));
  const summary = texts.reverse().find((t) => /OUTCOME:/.test(t)) || '';
  const field = (name) => (summary.match(new RegExp(`${name}:\\s*(.*)`)) || [])[1]?.trim() || '?';

  const subDir = path.join(file.replace(/\.jsonl$/, ''), 'subagents');
  const agents = [];
  if (fs.existsSync(subDir)) {
    for (const m of fs.readdirSync(subDir).filter((n) => n.endsWith('.meta.json'))) {
      const meta = JSON.parse(fs.readFileSync(path.join(subDir, m), 'utf8'));
      const jl = path.join(subDir, m.replace('.meta.json', '.jsonl'));
      const u = fs.existsSync(jl) ? usage(read(jl)) : { out: 0, in: 0, cache: 0 };
      agents.push({ type: meta.agentType, model: meta.model || '?', description: meta.description, ...u });
    }
  }
  return {
    session: path.basename(file, '.jsonl'), task, start: ts[0], end: ts[ts.length - 1],
    minutes: Math.round((Date.parse(ts[ts.length - 1]) - Date.parse(ts[0])) / 60000),
    card: field('CARD'), outcome: field('OUTCOME'), live: field('(?:LIVE|Live)'), pr: field('PR'),
    ci: field('CI'), verify: field('Verify'), review: field('Review'), notes: field('NOTES'),
    tokens: usage(lines), tools, agents, errors, guard,
  };
}

function collect({ root, since, task }) {
  const tasks = task === 'all' ? TASKS : [task];
  const runs = [];
  if (!fs.existsSync(root)) return runs;
  for (const dir of fs.readdirSync(root).filter((d) => d.includes(repoName))) {
    const full = path.join(root, dir);
    for (const f of fs.readdirSync(full).filter((n) => n.endsWith('.jsonl'))) {
      const file = path.join(full, f);
      const t = taskOf(fs.readFileSync(file, 'utf8').split('\n').slice(0, 20).join('\n'), tasks);
      if (!t) continue;
      const lines = read(file);
      const first = lines.map((x) => x.timestamp).filter(Boolean).sort()[0];
      if (!first || first < since) continue;
      runs.push(summarize(file, lines, t));
    }
  }
  return runs.sort((a, b) => a.start.localeCompare(b.start));
}

function print(r) {
  const out = [];
  out.push(`## ${r.start.slice(0, 16)}Z ${r.session.slice(0, 8)} ${r.task} — ${r.minutes} min — CARD ${r.card} — OUTCOME ${r.outcome}`);
  out.push(`   tokens out ${k(r.tokens.out)} in ${k(r.tokens.in)} cache ${k(r.tokens.cache)} | LIVE ${r.live} | CI ${r.ci} | PR ${r.pr}`);
  out.push(`   tools ${Object.entries(r.tools).sort((a, b) => b[1] - a[1]).map(([n, c]) => `${n}×${c}`).join(' ')}`);
  r.agents.forEach((a) => out.push(`   agent ${a.type}/${a.model} "${a.description}" out ${k(a.out)} cache ${k(a.cache)}`));
  if (r.errors.length) out.push(`   errors ${r.errors.length}${r.guard ? ` (guard refusals ${r.guard})` : ''}: ${r.errors.slice(0, 4).join(' | ')}`);
  if (r.notes !== '?') out.push(`   notes ${r.notes}`);
  return out.join('\n');
}

module.exports = { collect, taskOf, usage };

if (require.main === module) {
  const arg = (name, dflt) => { const i = process.argv.indexOf(name); return i > -1 ? process.argv[i + 1] : dflt; };
  const opts = {
    root: arg('--root', path.join(os.homedir(), '.claude', 'projects')),
    since: arg('--since', '1970-01-01T00:00:00Z'),
    task: arg('--task', 'all'),
  };
  if (opts.task !== 'all' && !TASKS.includes(opts.task)) { console.error(`--task must be ${TASKS.join('|')}|all`); process.exit(2); }
  const runs = collect(opts);
  if (process.argv.includes('--json')) console.log(JSON.stringify(runs));
  else if (!runs.length) console.log(`no ${opts.task} runs since ${opts.since}`);
  else runs.forEach((r) => console.log(print(r)));
}
