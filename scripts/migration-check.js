// Usage: node scripts/migration-check.js   fails on a migration the live code can't survive   docs/change-safety.md
const fs = require('fs');
const path = require('path');
const { ROOT, config } = require('../.claude/skills/board-step/scripts/config.js');

const BREAKS_LIVE_CODE = [
  [/\.dropColumns?\(|\bDROP\s+COLUMN\b/i, 'drops a column'],
  [/\.dropTable(IfExists)?\(|\bDROP\s+TABLE\b/i, 'drops a table'],
  [/\.rename(Column|Table)\(|\bRENAME\s+(COLUMN|TO)\b/i, 'renames a table or column'],
  [/\.alter\(\)|\bALTER\s+COLUMN\b/i, "alters a column's type or nullability"],
  [/\bADD\s+(COLUMN\s+)?(?![^;]*\bDEFAULT\b)[^;,]*\bNOT\s+NULL\b/i, 'adds a NOT NULL column with no default'],
];
const REWRITES_ROWS = /\.(update|del|delete|truncate)\(|\b(UPDATE\s+\w+\s+SET|DELETE\s+FROM|TRUNCATE)\b/i;
const COMMENT_LINE = /^\s*(\/\/|--|#).*$/gm;

const addsRequiredColumn = (body) => /alterTable\(/.test(body)
  && body.split('\n').some((l) => /\.notNullable\(\)/.test(l) && !/\.defaultTo\(/.test(l));

function findings(source) {
  const body = source.replace(COMMENT_LINE, '');
  const out = [];
  if (!/contract-migration:[ \t]*\S/.test(source)) {
    out.push(...BREAKS_LIVE_CODE.filter(([re]) => re.test(body)).map(([, what]) => what));
    if (addsRequiredColumn(body)) out.push('adds a NOT NULL column with no default');
  }
  if (!/data-migration:[ \t]*\S/.test(source) && REWRITES_ROWS.test(body)) out.push('rewrites or deletes rows');
  return out;
}

module.exports = { findings };
if (require.main === module) {
  const { dir, baseline } = config.migrations;
  const files = dir ? fs.readdirSync(path.join(ROOT, dir)).filter((f) => /\.(js|ts|sql|py)$/.test(f) && f > baseline).sort() : [];
  const problems = files.flatMap((f) => findings(fs.readFileSync(path.join(ROOT, dir, f), 'utf8')).map((p) => `${dir}/${f}: ${p}`));
  if (problems.length) console.error(`${problems.join('\n')}\nSplit it across two releases, or mark a planned step: docs/change-safety.md#rule-1--migrations-expand-then-contract`);
  else console.log(`MIGRATIONS: ok (${files.length} checked)`);
  process.exitCode = problems.length ? 1 : 0;
}
