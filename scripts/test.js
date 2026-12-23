// Usage: node scripts/test.js   every harness test, one process per file, in parallel
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const testsIn = (dir) => fs.readdirSync(path.join(root, dir)).filter((f) => f.endsWith('.test.js')).map((f) => `${dir}/${f}`);
const files = [...testsIn('scripts'), ...testsIn('.claude/skills/board-step/scripts/__tests__')];
process.exitCode = spawnSync(process.execPath, ['--test', ...files], { cwd: root, stdio: 'inherit' }).status;
