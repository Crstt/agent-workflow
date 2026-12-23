const assert = require('assert');
const { execFileSync } = require('child_process');
const path = require('path');
const { findings } = require('./comment-guard');

const one = (after, before = '', ext = '.js') => findings(after, before, ext);

assert.equal(one('const a = 1;\nreturn a;').length, 0);
assert.match(one('// see (docs/board/done/ios/x.md)\nconst a = 1;')[0], /board card/);
assert.match(one('// Raised 2026-12-02 to 2975\nconst cap = 2975;')[0], /date/);
assert.match(one('x(); /' + '/ this used to be y')[0], /history/);
assert.match(one('// deliberately skips tenant_id\nq();')[0], /justifies/);
assert.match(one('// Mirrors the web chart bounds\nf();')[0], /mirror/);
assert.match(one('// a\n// b\n// c\n// d\nf();')[0], /4-line comment block/);
assert.equal(one('// a\n// b\n// c\nf();').length, 0);
assert.equal(one('/**\n * @openapi\n * /x:\n *   get:\n *     summary: 2026-01-01\n */').length, 0);
assert.equal(one('// eslint-disable-next-line no-console\nconsole.log(1);').length, 0);
assert.equal(one('// see docs/wiki/domain/billing.md#ledger\nf();').length, 0);
assert.equal(one('// deliberately old\nf();', '// deliberately old\ng();').length, 0, 'unchanged comments are not new');
assert.match(one('# for now skip it\nx = 1', '', '.py')[0], /justifies/);
assert.equal(one('url = "http://a.b/c"').length, 0);

const hook = (input) => {
  try {
    execFileSync('node', [path.join(__dirname, 'comment-guard.js')], { input: JSON.stringify(input), stdio: 'pipe' });
    return 0;
  } catch (e) {
    return e.status;
  }
};
const edit = (file, new_string) => ({ tool_name: 'Edit', tool_input: { file_path: file, old_string: '', new_string } });
assert.equal(hook(edit('/r/src/a.js', '// for now\nf();')), 2);
assert.equal(hook(edit('/r/src/a.js', 'f();')), 0);
assert.equal(hook(edit('/r/docs/a.md', '// for now')), 0);
assert.equal(hook(edit('/r/.claude/skills/x.js', '// for now')), 2);
assert.equal(hook({ tool_name: 'Edit', tool_input: {} }), 0);
assert.equal(hook('not json'), 0);
console.log('comment-guard: ok');
