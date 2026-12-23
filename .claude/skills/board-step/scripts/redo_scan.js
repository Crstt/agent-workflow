#!/usr/bin/env node
// Usage: node redo_scan.js [--since <ISO>] [--days 14] [--ref origin/main] [--json]   docs/wiki/loop-scripts.md#redo_scan
const { execFileSync } = require('child_process');

const git = (args, cwd) => execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 256 << 20 });
const MERGE_RE = /^Merge pull request #(\d+) from [^/\s]+\/(\S+)/;
const FIX_RE = /^fix(?:\(([^)]*)\))?!?:/;
const LOOP_BOOKKEEPING_SCOPE = /^(board|board-step|board-attended|retro)$/;
const SQUASH_RE = /\(#(\d+)\)$/;
const DAY = 864e5;

function parseHunks(diff) {
  const hunks = [];
  let file = null;
  for (const line of diff.split('\n')) {
    if (line.startsWith('--- ')) file = line === '--- /dev/null' ? null : line.slice(6);
    else if (file && line.startsWith('@@')) {
      const m = line.match(/^@@ -(\d+)(?:,(\d+))? /);
      if (m && !/^docs\/|\.md$/.test(file)) hunks.push({ file, start: +m[1], count: m[2] === undefined ? 1 : +m[2] });
    }
  }
  return hunks;
}

const WIRING = [
  /^\s*(\/\/|\/\*|\*|# )/,
  /^\s*(import\b|from\s+\S+\s+import\b)/,
  /^\s*((const|let|var)\b.*|\}\s*)=\s*require\([^)]*\)[.\w]*;?\s*$/,
  /^\s*[\w$]+(\s*,\s*[\w$]+)*\s*,\s*$/,
  /^\s*await migration\d+\.up\(/,
];
const BRACKETS = /^[\s{}()[\],;]*$/;

function parseBlame(porcelain, { insertion = false } = {}) {
  const skip = (code) => WIRING.some((re) => re.test(code)) || (!insertion && BRACKETS.test(code));
  const counts = {};
  let sha = null;
  for (const line of porcelain.split('\n')) {
    const m = line.match(/^([0-9a-f]{40}) \d+ \d+(?: \d+)?$/);
    if (m) sha = m[1];
    else if (line.startsWith('\t') && !skip(line.slice(1).replace(/\r$/, ''))) counts[sha] = (counts[sha] || 0) + 1;
  }
  return counts;
}

function ghBranch(pr, cwd) {
  try {
    return execFileSync('gh', ['pr', 'view', String(pr), '--json', 'headRefName', '-q', '.headRefName'], { cwd, encoding: 'utf8' }).trim();
  } catch { return null; }
}

function scan({ since, days = 14, ref = 'origin/main', cwd = process.cwd(), prBranch = ghBranch }) {
  const from = new Date(Date.parse(since) - days * DAY).toISOString();
  const merges = git(['log', ref, '--first-parent', '--merges', `--since=${from}`, '--format=%H%x09%P%x09%cI%x09%s'], cwd)
    .split('\n').filter(Boolean).map((l) => {
      const [sha, parents, date, subject] = l.split('\t');
      const m = subject.match(MERGE_RE);
      const [p1, p2] = parents.split(' ');
      return m && { pr: +m[1], branch: m[2], sha, p1, p2, date, loop: m[2].startsWith('auto/') };
    }).filter(Boolean);

  const commits = (args) => git(['log', ...args, '--format=%H%x09%cI%x09%s'], cwd).split('\n').filter(Boolean)
    .map((l) => { const [sha, date, subject] = l.split('\t'); return { sha, date, subject }; });

  const loopPrOfCommit = new Map();
  for (const pr of merges.filter((x) => x.loop)) {
    git(['rev-list', pr.p2, `^${pr.p1}`], cwd).split('\n').filter(Boolean).forEach((s) => loopPrOfCommit.set(s, pr));
  }
  for (const c of commits([ref, '--first-parent', '--no-merges', `--since=${from}`])) {
    const m = c.subject.match(SQUASH_RE);
    const branch = m && prBranch(+m[1], cwd);
    if (branch && branch.startsWith('auto/')) loopPrOfCommit.set(c.sha, { pr: +m[1], branch, sha: c.sha, date: c.date, loop: true });
  }

  const isFix = (c) => { const m = c.subject.match(FIX_RE); return m && !LOOP_BOOKKEEPING_SCOPE.test(m[1] || '') && !loopPrOfCommit.has(c.sha); };
  const fixes = commits([ref, '--first-parent', '--no-merges', `--since=${since}`]).filter(isFix);
  for (const pr of merges.filter((x) => !x.loop && x.date >= since)) {
    fixes.push(...commits(['--no-merges', pr.p2, `^${pr.p1}`]).filter(isFix));
  }

  const lengths = new Map();
  const fileLen = (rev, file) => {
    const key = `${rev}:${file}`;
    if (!lengths.has(key)) {
      try { lengths.set(key, git(['cat-file', '-p', key], cwd).split('\n').length - 1); } catch { lengths.set(key, 0); }
    }
    return lengths.get(key);
  };

  return fixes.map((fix) => {
    const parent = `${fix.sha}^`;
    const hits = new Map();
    for (const h of parseHunks(git(['diff', '-U0', '--no-color', parent, fix.sha], cwd))) {
      const len = fileLen(parent, h.file);
      const s = Math.max(1, h.start);
      const e = Math.min(len, h.count ? h.start + h.count - 1 : h.start + 1);
      if (!len || e < s) continue;
      const counts = parseBlame(git(['blame', '--porcelain', '-L', `${s},${e}`, parent, '--', h.file], cwd), { insertion: !h.count });
      for (const [sha, n] of Object.entries(counts)) {
        const pr = loopPrOfCommit.get(sha);
        const age = pr && Date.parse(fix.date) - Date.parse(pr.date);
        if (!pr || age < 0 || age > days * DAY) continue;
        const hit = hits.get(pr.pr) || { pr: pr.pr, branch: pr.branch, mergedAt: pr.date, hours: Math.round(age / 36e5), lines: 0, files: [] };
        hit.lines += n;
        if (!hit.files.includes(h.file)) hit.files.push(h.file);
        hits.set(pr.pr, hit);
      }
    }
    return { ...fix, redos: [...hits.values()] };
  });
}

module.exports = { scan, parseHunks, parseBlame };

if (require.main === module) {
  const arg = (name, dflt) => { const i = process.argv.indexOf(name); return i > -1 ? process.argv[i + 1] : dflt; };
  const since = arg('--since', new Date(Date.now() - 7 * DAY).toISOString());
  const fixes = scan({ since, days: +arg('--days', 14), ref: arg('--ref', 'origin/main') });
  if (process.argv.includes('--json')) { console.log(JSON.stringify(fixes)); process.exit(0); }
  const redos = fixes.filter((f) => f.redos.length);
  console.log(`REDO SCAN since ${since}: ${fixes.length} non-loop fix commits, ${redos.length} redo(s)`);
  for (const f of redos) {
    for (const r of f.redos) {
      console.log(`REDO #${r.pr} ${r.branch} (merged ${r.mergedAt.slice(0, 16)}) ← ${f.sha.slice(0, 8)} +${r.hours}h ${f.subject} — ${r.lines} line(s) in ${r.files.join(', ')}`);
    }
  }
}
