// Usage: node scripts/comment-check.js [<base>]   the comment guard over everything changed since <base> (default origin/main)
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { findings, isChecked } = require('./comment-guard.js');

const EMPTY_TREE = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';
const NO_COMMIT = /^0+$/;

function newComments(root, base) {
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 });
  const list = (...args) => git(...args, '-z').split('\0').filter((f) => f && isChecked(f));
  const from = NO_COMMIT.test(base) ? EMPTY_TREE : git('merge-base', base, 'HEAD').trim();
  const changedOrRemoved = list('diff', '--name-only', '--no-renames', '--diff-filter=MD', from);
  const present = [
    ...list('diff', '--name-only', '--no-renames', '--diff-filter=AM', from),
    ...list('ls-files', '--others', '--exclude-standard'),
  ];
  const before = changedOrRemoved.map((f) => git('show', `${from}:${f}`)).join('\n').replace(/\r\n/g, '\n');
  return present.flatMap((f) => {
    const after = fs.readFileSync(path.join(root, f), 'utf8').replace(/\r\n/g, '\n');
    return findings(after, before, path.extname(f)).map((problem) => `${f}: ${problem}`);
  });
}

module.exports = { newComments };
if (require.main === module) {
  const problems = newComments(path.resolve(__dirname, '..'), process.argv[2] || 'origin/main');
  if (problems.length) console.error(`${problems.join('\n')}\nWhat may stay, and where the rest goes: docs/coding-rules.md#comments`);
  else console.log('COMMENTS: ok');
  process.exitCode = problems.length ? 1 : 0;
}
