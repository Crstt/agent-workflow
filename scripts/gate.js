// Usage: node scripts/gate.js <lane> ... | --changed [<base>] | --all   docs/guardrails.md#the-lane-gate
const { execFileSync, spawnSync } = require('child_process');
const { ROOT, config, laneOfFile } = require('../.claude/skills/board-step/scripts/config.js');

const lanesOf = (files) => [...new Set(files.map(laneOfFile).filter(Boolean))];

function changedFiles(base) {
  const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);
  return [...git('diff', '--name-only', `${base}...HEAD`), ...git('diff', '--name-only', 'HEAD'), ...git('ls-files', '--others', '--exclude-standard')];
}

function lanesFrom(args) {
  if (args[0] === '--all') return Object.keys(config.lanes);
  if (args[0] === '--changed') return lanesOf(changedFiles(args[1] || 'origin/main'));
  const unknown = args.filter((lane) => !config.lanes[lane]);
  if (!args.length || unknown.length) throw new Error(`lanes: ${Object.keys(config.lanes).join(', ')}${unknown.length ? ` (not ${unknown.join(', ')})` : ''}`);
  return args;
}

function runGate(lane) {
  for (const command of config.lanes[lane].gate) {
    console.log(`[${lane}] ${command}`);
    if (spawnSync(command, { cwd: ROOT, shell: true, stdio: 'inherit' }).status !== 0) return `${lane}: ${command}`;
  }
  return null;
}

module.exports = { lanesOf };
if (require.main === module) {
  const lanes = lanesFrom(process.argv.slice(2));
  const failed = lanes.map(runGate).filter(Boolean);
  console.log(failed.length ? `GATE fail\n${failed.join('\n')}` : `GATE pass (${lanes.join(', ') || 'no lane touched'})`);
  process.exitCode = failed.length ? 1 : 0;
}
