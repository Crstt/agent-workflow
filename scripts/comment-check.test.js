const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { newComments } = require('./comment-check.js');

const HISTORY = `/${'/'} this used to be slower\n`;

function repo(t, files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'comments-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'core.autocrlf=false', ...args], { cwd: root, encoding: 'utf8' }).trim();
  const write = (file, text) => {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), text);
  };
  const commit = () => { git('add', '-A'); git('commit', '-qm', 'x'); return git('rev-parse', 'HEAD'); };
  git('init', '-q', '-b', 'main');
  for (const [file, text] of Object.entries(files)) write(file, text);
  return { root, git, write, commit, base: commit() };
}

test('reports a comment added since the base, committed or not', (t) => {
  const r = repo(t, { 'src/a.js': 'f();\n' });
  r.write('src/a.js', `${HISTORY}f();\n`);
  r.commit();
  r.write('src/new.js', HISTORY);
  const found = newComments(r.root, r.base);
  assert.equal(found.length, 2);
  assert.match(found[0], /^src\/a\.js: .*history/);
  assert.match(found[1], /^src\/new\.js: /);
});

test('leaves alone comments that were there, even when moved to another file', (t) => {
  const r = repo(t, { 'src/a.js': `${HISTORY}f();\ng();\n` });
  r.write('src/a.js', 'g();\n');
  r.write('src/b.js', `${HISTORY}f();\n`);
  r.commit();
  assert.deepEqual(newComments(r.root, r.base), []);
});

test('ignores docs and commits that only the base branch has', (t) => {
  const r = repo(t, { 'src/a.js': 'f();\n' });
  r.git('checkout', '-qb', 'work');
  r.write('docs/x.js', HISTORY);
  r.commit();
  r.git('checkout', '-q', 'main');
  r.write('src/a.js', `${HISTORY}f();\n`);
  const main = r.commit();
  r.git('checkout', '-q', 'work');
  assert.deepEqual(newComments(r.root, main), []);
});

test('a first push has no base, so every file is new', (t) => {
  const r = repo(t, { 'src/a.js': HISTORY });
  assert.equal(newComments(r.root, '0'.repeat(40)).length, 1);
});
