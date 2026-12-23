const assert = require('assert');
const path = require('path');
const { refusal, isLoopSession, pushDir } = require('./board-step-guard');

const docs = () => ['docs/board/next/card.md', 'docs/loops/board/journal.md'];
const code = () => ['docs/board/README.md', 'backend/src/app.js'];

assert.equal(refusal('git push origin HEAD:main', docs), null);
assert.equal(refusal('git push -u origin HEAD', code), null);
assert.equal(refusal('git push origin abc123:refs/heads/auto/card', code), null);
assert.match(refusal('git push origin HEAD:main', code), /app\.js needs a PR/);
assert.match(refusal('git push origin HEAD:refs/heads/main', code), /needs a PR/);
assert.match(refusal('git push origin main', code), /needs a PR/);
assert.equal(refusal('git push -u origin main-nav-fix', code), null);
assert.ok(refusal('git push origin +HEAD:main', docs));
assert.ok(refusal('git push --force origin HEAD', docs));
assert.ok(refusal('git reset --hard origin/main'));
assert.ok(refusal('rm -rf node_modules'));
assert.equal(refusal('git status && npm test'), null);
assert.ok(refusal('git -C ../x push --force origin a'));
assert.ok(refusal('git -C "../my dir" reset --hard'));
assert.ok(refusal('git --no-pager -c a.b=c rebase main'));
assert.ok(refusal('rm -fr x'));
assert.match(refusal('git -C ../x push origin HEAD:main', code), /needs a PR/);
assert.equal(refusal('git -C ../x push -u origin HEAD', code), null);
assert.equal(refusal('rm -f notes.txt'), null);
assert.equal(pushDir('git -C ../x push origin HEAD:main', '/a/b'), path.resolve('/a/x'));
assert.equal(pushDir('git push origin HEAD:main', '/a/b'), path.resolve('/a/b'));

const scheduled = (name) => `{"content":"<scheduled-task name=\\"${name}\\" file=\\"x\\">"}`;
for (const t of ['step', 'retro', 'pm', 'audit', 'product', 'overnight', 'overnight-continue', 'attended']) {
  assert.ok(isLoopSession(scheduled(`board-${t}`)), `scheduled board-${t} is guarded`);
}
assert.ok(isLoopSession('<command-name>/board-overnight</command-name>'));
assert.ok(!isLoopSession('<command-name>/board-attended</command-name>'), 'a typed /board-attended has a human at the keyboard');
assert.ok(!isLoopSession(scheduled('trip-steps')));
assert.ok(!isLoopSession('please look at board-overnight'));
console.log('board-step-guard: ok');
