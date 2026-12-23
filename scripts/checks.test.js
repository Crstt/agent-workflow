require('../.claude/skills/board-step/scripts/__tests__/env.js');
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { findings } = require('./migration-check.js');
const { deadLinks } = require('./link-check.js');
const { lanesOf } = require('./gate.js');

test('migration-check passes additive migrations', () => {
  assert.deepStrictEqual(findings("knex.schema.alterTable('users', (t) => { t.text('currency').notNullable().defaultTo('USD'); });"), []);
  assert.deepStrictEqual(findings("ALTER TABLE users ADD COLUMN currency text NOT NULL DEFAULT 'USD';"), []);
  assert.deepStrictEqual(findings('CREATE TABLE notes (id int PRIMARY KEY, body text NOT NULL);'), []);
});

test('migration-check flags changes the live code cannot survive', () => {
  assert.deepStrictEqual(findings("t.dropColumn('a'); t.renameColumn('b', 'c');"), ['drops a column', 'renames a table or column']);
  assert.deepStrictEqual(findings("knex.schema.alterTable('u', (t) => { t.text('x').notNullable(); });"), ['adds a NOT NULL column with no default']);
  assert.deepStrictEqual(findings('ALTER TABLE u ADD COLUMN x text NOT NULL;'), ['adds a NOT NULL column with no default']);
  assert.deepStrictEqual(findings("await knex('orders').update({ a: 1 });"), ['rewrites or deletes rows']);
});

test('migration-check accepts a planned step with a reason', () => {
  assert.deepStrictEqual(findings("// contract-migration: unused since release 12\nt.dropColumn('a');"), []);
  assert.deepStrictEqual(findings('-- data-migration: trims a prefix; backed up first\nUPDATE orders SET a = 1;'), []);
  assert.deepStrictEqual(findings("// contract-migration:\nt.dropColumn('a');"), ['drops a column']);
});

test('link-check reports dead files, anchors and code pointers only', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'links-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const files = {
    'docs/a.md': '# A\n## Rule 1 — expand, then contract\n[ok](b.md) [anchor](b.md#some-part) [web](https://x.y) `[code](no.md)`\n[gone](c.md) [bad](b.md#nope)\n',
    'docs/b.md': '# B\n## Some part\n',
    'src/x.js': '// docs/a.md#rule-1--expand-then-contract\n// docs/missing.md\n',
  };
  for (const [f, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true });
    fs.writeFileSync(path.join(root, f), text);
  }
  assert.deepStrictEqual(deadLinks(root, Object.keys(files)), ['docs/a.md: c.md', 'docs/a.md: b.md#nope', 'src/x.js: docs/missing.md']);
});

test('deliberately red', () => assert.fail('testing the merge rules'));

test('a file belongs to the lane with the longest matching path', () => {
  assert.deepStrictEqual(lanesOf(['backend/src/a.js', 'backend/worker/b.py', 'README.md']), ['backend', 'worker']);
});
