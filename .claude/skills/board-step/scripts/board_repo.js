const fs = require('fs');
const os = require('os');
const path = require('path');
const cc = require('./card_check.js');
const { run, git, tryGit, say, dirtyPaths, die } = require('./board_shell.js');
const { editFile } = require('./board_text.js');

const BOARD = 'docs/board';
const GUARD = path.resolve(__dirname, '../../../../scripts/board-step-guard.js');

function findCard(root, name) {
  name = path.posix.basename(name.replace(/\\/g, '/'), '.md');
  const hits = cc.boardCards(root, ['next', 'research', 'in-progress', 'suggested', 'someday', 'done']).filter((p) => path.posix.basename(p, '.md') === name);
  if (hits.length > 1) die(`${name}: ${hits.length} cards with that name (${hits.join(', ')})`);
  return hits[0] || null;
}
function placeOf(p) {
  const parts = p.slice(BOARD.length + 1).split('/');
  return { column: parts[0], rel: parts.slice(1).join('/'), theme: parts.length > 2 ? parts[1] : null };
}

function repointLinks(root, from, to, { skip = [] } = {}) {
  const base = path.posix.basename(from);
  const fixed = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
      const rel = `${dir}/${e.name}`;
      if (e.isDirectory()) walk(rel);
      else if (e.name.endsWith('.md') && !skip.includes(rel)) {
        const changed = editFile(path.join(root, rel), (t) => !t.includes(base) ? t : t.replace(/\]\(([^)#\s]+)(#[^)]*)?\)/g, (m, link, hash = '') =>
          path.posix.normalize(path.posix.join(path.posix.dirname(rel), link)) === from
            ? `](${path.posix.relative(path.posix.dirname(rel), to)}${hash})` : m));
        if (changed) fixed.push(rel);
      }
    }
  };
  walk('docs');
  return fixed;
}

function gitMv(root, from, to) {
  fs.mkdirSync(path.dirname(path.join(root, to)), { recursive: true });
  git(root, 'mv', from, to);
}

function repoRoot() {
  try { return git(process.cwd(), 'rev-parse', '--show-toplevel'); } catch { return die('not in a git repository'); }
}

function editsSafeToCarry(root, paths) {
  const files = dirtyPaths(root, ...paths).filter((f) => f.startsWith('docs/'));
  for (const f of files) {
    if (tryGit(root, 'diff', '--quiet', 'HEAD', 'origin/main', '--', f) === null) die(`${f} changed on main since your edit — re-verify against origin/main`);
  }
  return files;
}

function onMain(root, label, mutate, { carry = [] } = {}) {
  for (let attempt = 1; attempt <= 2; attempt++) {
    if (tryGit(root, 'fetch', 'origin', '--quiet') === null) die('git fetch origin failed (network or auth)');
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'board-'));
    try {
      git(root, 'worktree', 'add', '--detach', '--no-checkout', tmp, 'origin/main');
      git(tmp, 'sparse-checkout', 'set', 'docs');
      git(tmp, 'checkout', '--quiet');
      for (const f of carry) fs.copyFileSync(path.join(root, f), path.join(tmp, f));
      const message = mutate(tmp);
      git(tmp, 'add', '-A', 'docs');
      if (!message || tryGit(tmp, 'diff', '--cached', '--quiet') !== null) { say(`${label}: nothing to change on main`); return null; }
      git(tmp, 'commit', '--quiet', '-m', message);
      const { refusal } = require(GUARD);
      const why = refusal('git push origin HEAD:main', () => git(tmp, 'diff', '--name-only', 'origin/main...HEAD').split('\n').filter(Boolean));
      if (why) die(`guard: ${why}`);
      try {
        run('git', ['push', '--quiet', 'origin', 'HEAD:main'], tmp);
      } catch (e) {
        const err = String(e.stderr || e.message);
        if (/rejected|fetch first|non-fast-forward/i.test(err) && attempt === 1) { say(`${label}: main moved, redoing on the new origin/main`); continue; }
        die(`push to main failed (${/rejected|non-fast-forward/i.test(err) ? 'moved remote' : /auth|permission|403/i.test(err) ? 'auth' : 'network'}): ${err.trim().split('\n')[0]}`);
      }
      const sha = git(tmp, 'rev-parse', '--short', 'HEAD');
      tryGit(root, 'fetch', 'origin', '--quiet');
      if (carry.length) git(root, 'checkout', 'HEAD', '--', ...carry);
      say(`${label}: ${sha} "${message}" pushed to main`);
      return sha;
    } finally {
      tryGit(root, 'worktree', 'remove', '--force', tmp);
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }
  return die('push to main lost the race twice (moved remote)');
}

module.exports = { findCard, placeOf, repointLinks, gitMv, repoRoot, editsSafeToCarry, onMain };
