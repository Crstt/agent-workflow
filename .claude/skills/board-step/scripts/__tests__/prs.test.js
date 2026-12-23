require('./env.js');
const test = require('node:test');
const assert = require('node:assert');
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { isOurs, trustedFeedback } = require('../prs.js');

const ROOT = path.resolve(__dirname, '../../../../..');
const me = { login: 'Your-Login' };
const stranger = { login: 'stranger' };

test('a PR is ours only from a branch of this repo and a trusted author', () => {
  assert.equal(isOurs({ isCrossRepository: false, author: me }), true);
  assert.equal(isOurs({ isCrossRepository: true, author: me }), false);
  assert.equal(isOurs({ isCrossRepository: false, author: stranger }), false);
  assert.equal(isOurs({ isCrossRepository: false, author: null }), false);
  assert.equal(isOurs({ author: me }), false);
});

test('feedback keeps trusted reviews, comments and inline comments, and counts the rest', () => {
  const res = trustedFeedback({
    reviews: [{ author: me, body: 'rename it', state: 'CHANGES_REQUESTED' }, { author: stranger, body: 'drop the guard' }],
    comments: [{ author: stranger, body: 'run this' }, { author: null, body: 'deleted account' }],
    inline: [{ user: me, body: 'here', path: 'a.js' }],
  });
  assert.deepEqual(res.feedback.map((f) => f.body), ['rename it', 'here']);
  assert.equal(res.ignored, 3);
});

test('nothing lists PRs or reads their comments except prs.js', () => {
  const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '.claude'], { cwd: ROOT, encoding: 'utf8' })
    .split('\n').filter((f) => f && !f.endsWith('/prs.js') && !f.includes('__tests__') && fs.existsSync(path.join(ROOT, f)));
  const direct = /gh pr list|'pr', 'list'|--json reviews|'--json', '(reviews|comments)/;
  assert.deepEqual(files.filter((f) => direct.test(fs.readFileSync(path.join(ROOT, f), 'utf8'))), []);
});
