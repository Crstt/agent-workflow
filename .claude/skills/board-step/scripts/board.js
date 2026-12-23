#!/usr/bin/env node
// Usage: node board.js claim|restack|close|block|suggest|record|ci ...   docs/wiki/loop-scripts.md#board
const fs = require('fs');
const os = require('os');
const path = require('path');
const cc = require('./card_check.js');
const { config } = require('./config.js');
const { listPrs, feedback } = require('./prs.js');
const { run, git, tryGit, say, dirtyPaths, Stop, die } = require('./board_shell.js');
const { readText, writeText, editFile, setHeader, cellsOf, linkOf, removeRow, whatOf, addRow, dataRows } = require('./board_text.js');
const { findCard, placeOf, repointLinks, gitMv, repoRoot, editsSafeToCarry, onMain } = require('./board_repo.js');

const BOARD = 'docs/board';
const MAX_BRANCH = config.maxBranch;

function branchFor(cards, override) {
  if (override && !/^auto\/[\w./-]+$/.test(override)) die(`--branch ${override} must be auto/<name> (close and the fence expect it)`);
  if (override) return override.length > MAX_BRANCH ? die(`--branch ${override} is over ${MAX_BRANCH} chars`) : override;
  let slug = cards[0];
  while (`auto/${slug}`.length > MAX_BRANCH) slug = slug.includes('-') ? slug.slice(0, slug.lastIndexOf('-')) : slug.slice(0, MAX_BRANCH - 5);
  return `auto/${slug}`;
}

function claim(root, names, opts) {
  const branch = branchFor(names, opts.branch);
  tryGit(root, 'fetch', 'origin', '--quiet');
  const parent = opts.stackOn;
  if (parent && !tryGit(root, 'ls-remote', '--heads', 'origin', parent)) die(`--stack-on ${parent}: no such branch on origin`);
  const start = parent ? `origin/${parent}` : 'origin/main';
  const known = names.map((n) => findCard(root, n) || die(`${n}: no such card`));
  const carry = editsSafeToCarry(root, known);
  const dirty = dirtyPaths(root).filter((f) => !carry.includes(f));
  if (dirty.length) die(`dirty tree (${dirty.slice(0, 3).join(', ')}) — claim needs it clean apart from the cards`);
  const current = tryGit(root, 'rev-parse', '--abbrev-ref', 'HEAD');
  if (current !== branch && (tryGit(root, 'rev-parse', '--verify', '--quiet', `refs/heads/${branch}`) || tryGit(root, 'ls-remote', '--heads', 'origin', branch))) {
    const claimedHere = known.every((p) => placeOf(p).column === 'in-progress');
    if (!claimedHere) die(`branch ${branch} already exists — pass --branch`);
  }
  const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  onMain(root, 'claim', (dir) => {
    let readme = readText(path.join(dir, BOARD, 'README.md'));
    const done = [];
    for (const name of names) {
      const p = findCard(dir, name) || die(`${name}: not on origin/main`);
      const { column, rel, theme } = placeOf(p);
      if (column === 'in-progress') {
        const b = (readText(path.join(dir, p)).text.match(/^\*\*Branch:\*\*\s*(.*)$/m) || [])[1];
        if ((b || '').replace(/`/g, '').trim() !== branch) die(`${name} is already claimed on ${b}`);
        say(`${name}: already claimed on ${branch}`);
        continue;
      }
      if (!['next', 'research'].includes(column)) die(`${name} is in ${column}/ — only next/ and research/ cards are claimed`);
      const to = `${BOARD}/in-progress/${rel}`;
      gitMv(dir, p, to);
      editFile(path.join(dir, to), (t) => setHeader(setHeader(setHeader(setHeader(t, 'Column', 'in-progress'), 'Branch', branch), 'Claimed', now), 'Stacked on', parent || null, 'Branch'));
      const card = cc.parseCard(readText(path.join(dir, to)).text);
      let what = '';
      const index = theme ? `${BOARD}/${column}/${theme}/README.md` : null;
      if (index && fs.existsSync(path.join(dir, index))) {
        const idx = readText(path.join(dir, index));
        const r = removeRow(idx.text, path.posix.basename(p));
        if (r) {
          what = whatOf(r.cells);
          if (dataRows(r.text).length) writeText(path.join(dir, index), r.text, idx.eol);
          else {
            git(dir, 'rm', '--quiet', '-f', index);
            const m = removeRow(readme.text, `${column}/${theme}/README.md`);
            if (m) readme.text = m.text;
          }
        }
      } else {
        const r = removeRow(readme.text, `${column}/${rel}`);
        if (r) { readme.text = r.text; what = whatOf(r.cells); }
      }
      readme.text = addRow(readme.text, 'In progress', `| [${name}](in-progress/${rel}) | ${what || card.title} | ${card.headers.Component || ''} | ${cc.firstWord(card.headers.Auto)} |`);
      writeText(path.join(dir, BOARD, 'README.md'), readme.text, readme.eol);
      const fixed = repointLinks(dir, p, to, { skip: [`${BOARD}/README.md`] });
      readme = readText(path.join(dir, BOARD, 'README.md'));
      done.push(name);
      say(`${name}: ${column}/${rel} → in-progress/${rel}${fixed.length ? `, links fixed in ${fixed.length} file(s)` : ''}`);
    }
    if (!done.length) return null;
    return names.length === 1 ? `chore(board): claim ${names[0]}` : `chore(board): claim ${branch} series — ${names.join(', ')}`;
  }, { carry });
  if (current === branch) { say(`branch: ${branch} (already checked out)`); return; }
  if (tryGit(root, 'rev-parse', '--verify', '--quiet', `refs/heads/${branch}`)) { git(root, 'checkout', '--quiet', branch); say(`branch: ${branch} checked out (existing)`); return; }
  if (tryGit(root, 'ls-remote', '--heads', 'origin', branch)) { git(root, 'checkout', '--quiet', '-b', branch, `origin/${branch}`); say(`branch: ${branch} checked out from origin`); return; }
  git(root, 'checkout', '--quiet', '-b', branch, start);
  run('git', ['push', '--quiet', '-u', 'origin', 'HEAD'], root);
  say(`branch: ${branch} created from ${start} and pushed`);
}

function restackPlan(prs, stateOf) {
  const { isStepPr } = require('./select.js');
  const byHead = new Map(prs.map((p) => [p.headRefName, p]));
  const depth = (p, seen = 0) => (p.baseRefName === 'main' || !byHead.has(p.baseRefName) || seen > 5 ? 1 : 1 + depth(byHead.get(p.baseRefName), seen + 1));
  return prs.filter((p) => p.baseRefName !== 'main' && isStepPr(p.headRefName)).sort((a, b) => depth(a) - depth(b)).map((p) => {
    if (byHead.has(p.baseRefName)) return { pr: p.number, head: p.headRefName, base: p.baseRefName, retarget: false };
    const st = stateOf(p.baseRefName);
    return st === 'MERGED' ? { pr: p.number, head: p.headRefName, base: 'main', retarget: true } : { pr: p.number, head: p.headRefName, orphan: st === 'CLOSED' ? 'parent closed unmerged' : 'parent has no PR' };
  });
}

function mergeBase(root, head, base) {
  if (tryGit(root, 'merge-base', '--is-ancestor', `origin/${base}`, `origin/${head}`) !== null) return 'current';
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'restack-'));
  try {
    git(root, 'worktree', 'add', '--quiet', '--detach', tmp, `origin/${head}`);
    if (tryGit(tmp, 'merge', '--no-edit', '--quiet', '-m', `chore: merge ${base} into ${head}`, `origin/${base}`) === null) {
      tryGit(tmp, 'merge', '--abort');
      return 'conflict';
    }
    run('git', ['push', '--quiet', 'origin', `HEAD:refs/heads/${head}`], tmp);
    tryGit(root, 'fetch', 'origin', '--quiet');
    return 'merged';
  } finally {
    tryGit(root, 'worktree', 'remove', '--force', tmp);
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

function restack(root) {
  if (tryGit(root, 'fetch', 'origin', '--quiet') === null) die('git fetch origin failed (network or auth)');
  const gh = (...a) => run('gh', a, root);
  const prs = listPrs({ cwd: root, fields: ['number', 'headRefName', 'baseRefName'] });
  const stateOf = (b) => (listPrs({ cwd: root, state: 'all', head: b, fields: ['state'] })[0] || {}).state || null;
  const plan = restackPlan(prs, stateOf);
  if (!plan.length) return say('restack: no stacked PRs');
  for (const s of plan) {
    if (s.orphan) { say(`restack: #${s.pr} ${s.head} orphaned — ${s.orphan}`); continue; }
    if (s.retarget) {
      gh('pr', 'edit', String(s.pr), '--base', 'main');
      if (JSON.parse(gh('pr', 'view', String(s.pr), '--json', 'isDraft')).isDraft) gh('pr', 'ready', String(s.pr));
    }
    const result = mergeBase(root, s.head, s.base);
    if (result !== 'conflict') { say(`restack: #${s.pr} ${s.head} ${s.retarget ? 'retargeted to main, ' : ''}${result === 'merged' ? `merged ${s.base}` : `up to date with ${s.base}`}`); continue; }
    const sha = git(root, 'rev-parse', '--short', `origin/${s.base}`);
    const marker = `<!-- board-restack:${s.base}@${sha} -->`;
    const seen = feedback(s.pr, root).feedback.some((f) => f.body.includes(marker));
    if (!seen) gh('pr', 'comment', String(s.pr), '--body', `${marker}\nMerging \`${s.base}\` (${sha}) into this branch conflicts. Resolve it on the branch, then the next board-step run carries on.`);
    say(`restack: #${s.pr} ${s.head} conflict with ${s.base}@${sha} (${seen ? 'already reported' : 'new'})`);
  }
}

function originalColumn(dir, p) {
  const log = tryGit(dir, 'log', '-1', '--format=', '--name-status', '-M', '--diff-filter=R', 'HEAD', '--', p) || '';
  const from = (log.split('\n').find((l) => l.startsWith('R')) || '').split('\t')[1];
  return from && from.startsWith(`${BOARD}/`) ? placeOf(from).column : 'next';
}

function block(root, name, opts) {
  if (!opts.unclaim && !opts.reason) die('block needs --reason "..." or --unclaim');
  tryGit(root, 'fetch', 'origin', '--quiet');
  const local = findCard(root, name);
  const carry = local ? editsSafeToCarry(root, [local]) : [];
  onMain(root, 'block', (dir) => {
    const p = findCard(dir, name) || die(`${name}: not on origin/main`);
    const { column, rel, theme } = placeOf(p);
    const auto = (t) => opts.unclaim ? t : setHeader(t, 'Auto', `blocked — ${opts.reason}`);
    const branch = (t) => opts.unclaim ? setHeader(setHeader(t, 'Branch', null), 'Stacked on', null) : opts.branch ? setHeader(t, 'Branch', opts.branch) : t;
    let readme = readText(path.join(dir, BOARD, 'README.md'));
    if (column !== 'in-progress') {
      if (opts.unclaim) { say(`${name}: not claimed, nothing to unclaim`); return null; }
      editFile(path.join(dir, p), (t) => branch(auto(t)));
      for (const file of [theme && `${BOARD}/${column}/${theme}/README.md`, `${BOARD}/README.md`].filter(Boolean)) {
        if (!fs.existsSync(path.join(dir, file))) continue;
        const target = file.endsWith(`${theme}/README.md`) ? path.posix.basename(p) : `${column}/${rel}`;
        editFile(path.join(dir, file), (t) => t.split('\n').map((l) => {
          if (!l.startsWith('|') || linkOf(l) !== target) return l;
          const header = t.split('\n').find((h) => h.startsWith('|') && /\|\s*Auto\s*\|/.test(h));
          const i = header ? cellsOf(header).indexOf('Auto') : -1;
          if (i < 0) return l;
          const cells = cellsOf(l); cells[i] = 'blocked';
          return `| ${cells.join(' | ')} |`;
        }).join('\n'));
      }
      say(`${name}: ${column}/${rel} marked blocked (not claimed)`);
      return `docs(board): block ${name}`;
    }
    const col = originalColumn(dir, p);
    const to = `${BOARD}/${col}/${rel}`;
    gitMv(dir, p, to);
    editFile(path.join(dir, to), (t) => branch(auto(setHeader(setHeader(t, 'Claimed', null), 'Column', col))));
    const card = cc.parseCard(readText(path.join(dir, to)).text);
    const r = removeRow(readme.text, `in-progress/${rel}`);
    if (r) readme.text = r.text;
    const what = (r && whatOf(r.cells)) || card.title;
    const a = cc.firstWord(card.headers.Auto);
    if (theme) {
      const index = `${BOARD}/${col}/${theme}/README.md`;
      const row = `| [${name}](${path.posix.basename(rel)}) | ${what} | ${card.headers.Component || ''} | ${a} |`;
      if (fs.existsSync(path.join(dir, index))) editFile(path.join(dir, index), (t) => addRow(t, null, row));
      else {
        writeText(path.join(dir, index), `# Theme: ${theme}\n\n_Parent: [board](../../README.md)_\n\n| Card | What | Component | Auto |\n|---|---|---|---|\n${row}\n`);
        readme.text = addRow(readme.text, col === 'research' ? 'Research' : 'Next', col === 'research'
          ? `| [${theme}/](${col}/${theme}/README.md) | Theme: ${what} |` : `| [${theme}/](${col}/${theme}/README.md) | Theme, 1 card: ${what} | ${card.headers.Component || ''} | ${a} |`);
      }
    } else {
      readme.text = addRow(readme.text, col === 'research' ? 'Research' : 'Next', col === 'research'
        ? `| [${name}](${col}/${rel}) | ${what} |` : `| [${name}](${col}/${rel}) | ${what} | ${card.headers.Component || ''} | ${a} |`);
    }
    writeText(path.join(dir, BOARD, 'README.md'), readme.text, readme.eol);
    repointLinks(dir, p, to, { skip: [`${BOARD}/README.md`] });
    say(`${name}: in-progress/${rel} → ${col}/${rel}${opts.unclaim ? ' (unclaimed, Auto unchanged)' : ` (blocked — ${opts.reason})`}`);
    return opts.unclaim ? `docs(board): unclaim ${name}` : `docs(board): block ${name}`;
  }, { carry });
}

function suggest(root, files, opts) {
  if (!files.length) die('suggest needs --file <card.md>');
  const names = files.map((f) => path.basename(f, '.md'));
  onMain(root, 'suggest', (dir) => {
    let readme = readText(path.join(dir, BOARD, 'README.md'));
    const added = [];
    for (const f of files) {
      const name = path.basename(f, '.md');
      const existing = findCard(dir, name);
      if (existing) { say(`${name}: already on the board (${existing})`); continue; }
      const to = `${BOARD}/suggested/${name}.md`;
      fs.mkdirSync(path.join(dir, BOARD, 'suggested'), { recursive: true });
      const src = readText(path.resolve(f)).text;
      writeText(path.join(dir, to), setHeader(setHeader(src, 'Column', 'suggested'), 'Auto', 'suggested — not yet reviewed'));
      const ctx = cc.makeCtx(root);
      ctx.cardNames = new Set([...ctx.cardNames, ...names]);
      const r = cc.checkCard(to, readText(path.join(dir, to)).text, ctx);
      if (r.errors.length) die(`${name}: card_check errors — ${r.errors.join('; ')}`);
      const card = cc.parseCard(readText(path.join(dir, to)).text);
      readme.text = addRow(readme.text, 'Suggested', `| [${name}](suggested/${name}.md) | ${card.title} | ${card.headers.Kind || ''} | ${card.headers.Component || ''} | ${opts.by || 'board-step'} |`);
      added.push(name);
      say(`${name}: added to suggested/ with a README row`);
    }
    writeText(path.join(dir, BOARD, 'README.md'), readme.text, readme.eol);
    return added.length ? `docs(board): suggest ${added.join(', ')}` : null;
  });
}

function dropMergedCopies(dir) {
  for (const p of cc.boardCards(dir, ['in-progress'])) {
    if (!fs.existsSync(path.join(dir, p.replace('/in-progress/', '/done/')))) continue;
    git(dir, 'rm', '--quiet', '--force', p);
    say(`${path.posix.basename(p, '.md')}: dropped the in-progress/ copy, already in done/`);
  }
}

function moveMergedRowsToDone(dir) {
  const file = path.join(dir, BOARD, 'README.md');
  dropMergedCopies(dir);
  const moved = [];
  const entries = [];
  editFile(file, (text) => {
    const lines = text.split('\n');
    const start = lines.findIndex((l) => l.trim() === '## In progress');
    if (start < 0) return text;
    const end = lines.findIndex((l, i) => i > start && /^## /.test(l));
    for (let i = end - 1; i > start; i--) {
      const link = lines[i].startsWith('|') && linkOf(lines[i]);
      if (!link || !link.startsWith('in-progress/')) continue;
      const doneRel = link.replace(/^in-progress\//, 'done/');
      if (fs.existsSync(path.join(dir, BOARD, link)) || !fs.existsSync(path.join(dir, BOARD, doneRel))) continue;
      const cells = cellsOf(lines[i]);
      entries.unshift(`[${path.posix.basename(doneRel, '.md')}](${doneRel.replace(/^done\//, '')}) (${whatOf(cells)})`);
      moved.unshift(path.posix.basename(doneRel, '.md'));
      lines.splice(i, 1);
    }
    return entries.length ? lines.join('\n') : text;
  });
  if (!entries.length) return moved;
  editFile(path.join(dir, BOARD, 'done', 'README.md'), (text) => {
    const lines = text.split('\n');
    const ds = lines.findIndex((l) => l.trim() === '## Done');
    if (ds < 0) die('done/README.md has no "## Done" section');
    let de = lines.findIndex((l, i) => i > ds && /^(---|## )/.test(l));
    if (de < 0) de = lines.length;
    let last = de - 1;
    while (last > ds && !lines[last].trim()) last--;
    if (last > ds && !lines[last].endsWith(' ·')) lines[last] += ' ·';
    lines.splice(last + 1, 0, entries.map((e, i) => (i < entries.length - 1 ? `${e} ·` : e)).join('\n'));
    return lines.join('\n');
  });
  return moved;
}

function record(root, entryFile) {
  if (!entryFile) die('record needs --entry-file <f>');
  const entry = readText(path.resolve(entryFile)).text.trim();
  const head = entry.split('\n')[0];
  if (!head.startsWith('### ')) die('the entry must start with a "### <card> — <timestamp> — <outcome>" line');
  tryGit(root, 'fetch', 'origin', '--quiet');
  const carry = editsSafeToCarry(root, ['docs/loops/board/knowledge.md', 'docs/loops/board/knowledge']);
  onMain(root, 'record', (dir) => {
    const journal = path.join(dir, 'docs/loops/board/journal.md');
    const { text, eol } = fs.existsSync(journal) ? readText(journal) : { text: '', eol: '\n' };
    if (text.split('\n').includes(head)) say('journal: entry already recorded');
    else { writeText(journal, `${text.replace(/\n*$/, '')}\n\n${entry}\n`, eol); say(`journal: appended "${head.slice(4, 80)}"`); }
    const moved = moveMergedRowsToDone(dir);
    if (moved.length) say(`README: moved merged ${moved.join(', ')} from In progress to Done`);
    if (carry.length) say(`knowledge: ${carry.join(', ')}`);
    return `docs(board): record ${head.slice(4).split(' — ')[0]}`;
  }, { carry });
}

function boardProblems(dir) {
  try { run('node', [path.join(__dirname, 'readme_check.js')], dir); return []; } catch (e) {
    const lines = String(e.stdout || '').split('\n').map((l) => l.trim()).filter((l) => l && !/^(README|CARDS): ok/.test(l));
    if (!lines.length) throw e;
    return lines;
  }
}
function inheritedProblems(root) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'close-'));
  try {
    git(root, 'worktree', 'add', '--quiet', '--detach', tmp, git(root, 'merge-base', 'HEAD', 'origin/main'));
    return boardProblems(tmp);
  } finally {
    tryGit(root, 'worktree', 'remove', '--force', tmp);
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

function close(root, pairs, pr) {
  const branch = git(root, 'rev-parse', '--abbrev-ref', 'HEAD');
  if (!/^auto\//.test(branch)) die(`close runs on the series' auto/* branch, not ${branch}`);
  const closed = [];
  for (const { card: name, file } of pairs) {
    const p = findCard(root, name) || die(`${name}: no such card`);
    const { column, rel } = placeOf(p);
    if (column === 'done') { say(`${name}: already in done/`); continue; }
    if (column !== 'in-progress') die(`${name} is in ${column}/, not in-progress/`);
    if (!file) die(`${name}: needs --resolution-file`);
    const resolution = readText(path.resolve(file)).text.trim();
    const to = `${BOARD}/done/${rel}`;
    gitMv(root, p, to);
    editFile(path.join(root, to), (t) => {
      t = setHeader(setHeader(t, 'Claimed', null), 'Column', 'done');
      if (pr) t = setHeader(t, 'PR', `#${pr}`, 'Branch');
      const i = t.search(/^## Resolution\s*$/m);
      return i < 0 ? `${t.replace(/\n*$/, '')}\n\n---\n\n## Resolution\n\n${resolution}\n` : `${t.slice(0, i)}## Resolution\n\n${resolution}\n`;
    });
    const fixed = repointLinks(root, p, to, { skip: [`${BOARD}/README.md`] });
    closed.push(name);
    say(`${name}: in-progress/${rel} → done/${rel}${fixed.length ? `, links fixed in ${fixed.length} file(s)` : ''}`);
  }
  const readmeFile = path.join(root, BOARD, 'README.md');
  const readme = readText(readmeFile);
  const listed = new Set();
  for (const l of dataRows(readme.text)) listed.add(path.posix.join(BOARD, linkOf(l)));
  const nextDir = path.join(root, BOARD, 'next');
  const indexes = (fs.existsSync(nextDir) ? fs.readdirSync(nextDir, { withFileTypes: true }) : []).filter((e) => e.isDirectory()).map((e) => `${BOARD}/next/${e.name}/README.md`).filter((f) => fs.existsSync(path.join(root, f)));
  for (const idx of indexes) for (const l of dataRows(readText(path.join(root, idx)).text)) listed.add(path.posix.join(path.posix.dirname(idx), linkOf(l)));
  const added = [];
  for (const p of cc.boardCards(root, ['next'])) {
    if (listed.has(p)) continue;
    const { rel, theme } = placeOf(p);
    const card = cc.parseCard(readText(path.join(root, p)).text);
    const name = path.posix.basename(p, '.md');
    const index = theme && `${BOARD}/next/${theme}/README.md`;
    if (index && fs.existsSync(path.join(root, index))) editFile(path.join(root, index), (t) => addRow(t, null, `| [${name}](${path.posix.basename(p)}) | ${card.title} | ${card.headers.Component || ''} | ${cc.firstWord(card.headers.Auto)} |`));
    else readme.text = addRow(readme.text, 'Next', `| [${name}](next/${rel}) | ${card.title} | ${card.headers.Component || ''} | ${cc.firstWord(card.headers.Auto)} |`);
    added.push(name);
  }
  writeText(readmeFile, readme.text, readme.eol);
  if (added.length) say(`README: Next rows added for ${added.join(', ')}`);
  git(root, 'add', '-A', 'docs');
  if (tryGit(root, 'diff', '--cached', '--quiet') !== null) { say('close: nothing to commit'); return; }
  const problems = boardProblems(root);
  const inherited = problems.length ? new Set(inheritedProblems(root)) : new Set();
  const fresh = problems.filter((p) => !inherited.has(p));
  if (fresh.length) die(`readme_check failed — not committed:\n${fresh.join('\n')}`);
  say(problems.length ? `readme_check: ${problems.length} problem(s) already on main, left alone` : 'readme_check: ok');
  git(root, 'commit', '--quiet', '-m', `docs(board): close ${(closed.length ? closed : added).join(', ')}`);
  run('git', ['push', '--quiet', 'origin', 'HEAD'], root);
  say(`close: ${git(root, 'rev-parse', '--short', 'HEAD')} pushed to ${branch}`);
}

function ciVerdict(checks) {
  if (!checks.length) return 'none';
  if (checks.some((c) => ['fail', 'cancel'].includes(c.bucket))) return 'red';
  if (checks.some((c) => c.bucket === 'pending')) return 'pending';
  return 'green';
}

function ci(root, pr, minutes = 25) {
  if (!pr) die('ci needs a PR number');
  const deadline = Date.now() + minutes * 6e4;
  const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
  let checks = [], verdict = 'none', noneSince = Date.now();
  for (;;) {
    try { checks = JSON.parse(run('gh', ['pr', 'checks', String(pr), '--json', 'name,bucket,link'], root) || '[]'); }
    catch (e) { checks = (() => { try { return JSON.parse(e.stdout || '[]'); } catch { return []; } })(); }
    verdict = ciVerdict(checks);
    if (verdict === 'green' || verdict === 'red') break;
    if (verdict === 'none' && Date.now() - noneSince > 5 * 6e4) { say('CI timeout — no checks reported after 5 min'); process.exitCode = 1; return; }
    if (verdict !== 'none') noneSince = Date.now();
    if (Date.now() > deadline) break;
    sleep(30000);
  }
  if (verdict === 'green') { say(`CI green (${checks.length} checks)`); return; }
  const bad = checks.filter((c) => verdict === 'red' ? ['fail', 'cancel'].includes(c.bucket) : c.bucket === 'pending');
  say(`CI ${verdict === 'red' ? 'red' : 'timeout'}: ${bad.map((c) => c.name).join(', ')}`);
  for (const c of bad) if (c.link) say(`  ${c.name}: ${c.link}`);
  process.exitCode = 1;
}

function parseArgs(argv) {
  const opts = { positional: [], files: [], pairs: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--unclaim') opts.unclaim = true;
    else if (a === '--file') opts.files.push(argv[++i]);
    else if (a === '--resolution-file') {
      const last = opts.pairs[opts.pairs.length - 1];
      if (!last || last.file) die('--resolution-file must follow its card');
      last.file = argv[++i];
    } else if (a.startsWith('--')) opts[a.slice(2).replace(/-(\w)/g, (_, c) => c.toUpperCase())] = argv[++i];
    else { opts.positional.push(a); opts.pairs.push({ card: a }); }
  }
  return opts;
}

function main(argv) {
  const [cmd, ...rest] = argv;
  const opts = parseArgs(rest);
  const root = repoRoot();
  switch (cmd) {
    case 'claim': return opts.positional.length ? claim(root, opts.positional, opts) : die('claim <card...>');
    case 'close': return opts.pairs.length ? close(root, opts.pairs, opts.pr) : die('close <card> --resolution-file <f>');
    case 'block': return opts.positional.length === 1 ? block(root, opts.positional[0], opts) : die('block <card> --reason "..." | --unclaim');
    case 'suggest': return suggest(root, opts.files, opts);
    case 'record': return record(root, opts.entryFile);
    case 'ci': return ci(root, opts.positional[0], opts.timeout ? +opts.timeout : 25);
    case 'restack': return restack(root);
    default: return die('usage: board.js claim|close|block|suggest|record|ci|restack (docs/wiki/loop-scripts.md#board)');
  }
}

module.exports = { setHeader, removeRow, addRow, moveMergedRowsToDone, ciVerdict, branchFor, repointLinks, restackPlan, mergeBase };
if (require.main === module) {
  try { main(process.argv.slice(2)); } catch (e) {
    if (!(e instanceof Stop)) throw e;
    console.error(`board.js: ${e.message}`);
    process.exitCode = 1;
  }
}
