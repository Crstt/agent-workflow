// PreToolUse hook: refuses destructive git and rm commands in unattended board-loop sessions. docs/guardrails.md#the-loop-guard
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const FORCE_REFSPEC = /git\s+push\b.*\s\+\S/;
const FORBIDDEN = [
  /git\s+push\b.*(--force|-f\b|--force-with-lease)/,
  FORCE_REFSPEC,
  /git\s+reset\s+--hard/,
  /git\s+stash\b/,
  /git\s+checkout\s+(--\s+\.|\.)(\s|$)/,
  /git\s+restore\s+(--\s+)?\./,
  /git\s+clean\s+-[a-z]*f/,
  /git\s+branch\s+-D\b/,
  /git\s+rebase\b/,
  /\brm\s+(-\S+\s+)*-[a-z]*r/i,
  /Remove-Item\b.*-Recurse/i,
];
const GIT_OPTIONS = /\bgit(\s+(-[Cc]\s+("[^"]*"|'[^']*'|\S+)|--[a-z-]+(=\S+)?))+(?=\s)/g;
const PUSH_DIR = /\bgit\s+-C\s+("[^"]*"|'[^']*'|\S+)\s[^;&|]*\bpush\b/;
const PUSH_TO_MAIN = /git\s+push\b[^;&|]*(:|\s(origin|https?:\S+)\s+)(refs\/heads\/)?main(?![\w./-])/;
const UNREADABLE_DIFF = ['<could not read the diff>'];

function refusal(raw, filesPushed = () => []) {
  const cmd = raw.replace(GIT_OPTIONS, 'git');
  if (FORBIDDEN.some((re) => re.test(cmd))) return 'mark the card blocked instead';
  if (PUSH_TO_MAIN.test(cmd)) {
    const code = filesPushed().filter((f) => !f.startsWith('docs/'));
    if (code.length) return `only docs/ goes straight to main; ${code.slice(0, 3).join(', ')} needs a PR`;
  }
  return null;
}

function changedFiles(cwd) {
  const run = (c) => execSync(c, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  try {
    return (run('git diff --name-only origin/main...HEAD') + run('git diff --name-only --cached')).split('\n').filter(Boolean);
  } catch { return UNREADABLE_DIFF; }
}

const pushDir = (cmd, cwd) => path.resolve(cwd, (cmd.match(PUSH_DIR)?.[1] ?? '.').replace(/^["']|["']$/g, ''));

const LOOP_SESSION = /<command-name>\/board-(step|retro|pm|audit|product|overnight)<\/command-name>|<scheduled-task name=\\"board-[a-z-]+\\"/;
const isLoopSession = (transcriptHead) => LOOP_SESSION.test(transcriptHead);

function main(raw) {
  let input, head;
  try {
    input = JSON.parse(raw);
    head = fs.readFileSync(input.transcript_path, 'utf8').split('\n').slice(0, 20).join('\n');
  } catch { return 0; }
  if (!isLoopSession(head)) return 0;
  const cmd = input.tool_input?.command ?? '';
  const why = refusal(cmd, () => changedFiles(pushDir(cmd, input.cwd)));
  if (!why) return 0;
  process.stderr.write(`board-step guard: refused \`${cmd.slice(0, 120)}\` — ${why}.\n`);
  return 2;
}

module.exports = { refusal, isLoopSession, pushDir };
if (require.main === module) {
  let raw = '';
  process.stdin.on('data', (c) => (raw += c));
  process.stdin.on('end', () => process.exit(main(raw)));
}
