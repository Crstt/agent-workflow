const { execFileSync } = require('child_process');

const run = (cmd, args, cwd, input) => execFileSync(cmd, args, { cwd, encoding: 'utf8', input, stdio: [input ? 'pipe' : 'ignore', 'pipe', 'pipe'] });
const git = (cwd, ...args) => run('git', args, cwd).trim();
const tryGit = (cwd, ...args) => { try { return git(cwd, ...args); } catch { return null; } };
const say = (s) => console.log(s);
const dirtyPaths = (cwd, ...paths) => run('git', ['status', '--porcelain', '--', ...paths], cwd).split('\n').filter(Boolean).map((l) => l.slice(3).replace(/"/g, ''));
class Stop extends Error {}
const die = (msg) => { throw new Stop(msg); };

module.exports = { run, git, tryGit, say, dirtyPaths, Stop, die };
