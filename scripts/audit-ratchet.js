// Usage: node scripts/audit-ratchet.js [<package dir> ...]   docs/guardrails.md#ratchets
const { execSync } = require('child_process');
const { config } = require('../.claude/skills/board-step/scripts/config.js');

const baseline = config.auditBaseline;
const dirs = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(baseline);

function highAndCritical(dir) {
  let out;
  try {
    out = execSync('npm audit --omit=dev --json', { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
  } catch (e) { out = e.stdout; }
  const { high, critical } = JSON.parse(out).metadata.vulnerabilities;
  return high + critical;
}

for (const dir of dirs) {
  if (!(dir in baseline)) throw new Error(`no baseline for "${dir}" in loop.config.json → auditBaseline`);
  const found = highAndCritical(dir);
  console.log(`${dir}: ${found} high/critical (baseline ${baseline[dir]})`);
  if (found > baseline[dir]) {
    console.error(`${dir}: ${found - baseline[dir]} new — run \`npm audit --omit=dev\` there.`);
    process.exitCode = 1;
  } else if (found < baseline[dir]) console.log(`${dir}: lower its auditBaseline to ${found}.`);
}
