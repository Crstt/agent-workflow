// PostToolUse hook: flags new comments outside the keep list. Exit 2 shows the message to the agent. docs/coding-rules.md#comments
const path = require('path');
const { execFileSync } = require('child_process');

const JS = new Set(['.js', '.jsx', '.mjs', '.cjs', '.ts', '.tsx']);
const PY = new Set(['.py']);
const SKIP_DIRS = /(^|\/)(node_modules|docs|dist|build|coverage|ios|android)\//;
const MAX_BLOCK = 3;

const CHECKS = [
  [/docs\/board\//, 'links a board card (cards move; put the context in docs/wiki/ or the PR)'],
  [/\b(19|20)\d\d-[01]\d(-[0-3]\d)?\b/, 'carries a date (history belongs in git and the PR)'],
  [
    /\b(used to|previously|no longer|formerly|originally|was (changed|renamed|moved|added|removed|raised)|BUG-\d+)\b/i,
    'narrates history',
  ],
  [
    /\b(deliberately|intentionally|on purpose|for now|do not remove|don't remove|safe to (skip|ignore)|temporar(y|ily)|hack)\b/i,
    'justifies our own code (fix the code, or encode the constraint as a test)',
  ],
  [/\b(mirrors?|kept in sync with|keep in sync)\b/i, 'says which code mirrors this (a shared module or a test should)'],
];
const KEEP_BLOCK = /@openapi|@swagger|@license|copyright|SPDX-License-Identifier/i;

function commentText(line, ext) {
  const t = line.trim();
  if (JS.has(ext)) {
    if (/^(\/\/|\/\*|\*|\{\s*\/\*)/.test(t)) return t;
    const m = line.match(/\s\/\/\s(.*)$/);
    return m ? m[1] : null;
  }
  if (PY.has(ext)) {
    if (t.startsWith('#') && !t.startsWith('#!')) return t;
    const m = line.match(/\s{2}#\s(.*)$/);
    return m ? m[1] : null;
  }
  return null;
}

function findings(after, before, ext) {
  const existing = new Set(before.split('\n').map((l) => l.trim()).filter(Boolean));
  const lines = after.split('\n');
  const out = [];
  let block = [];
  const flush = () => {
    if (!block.length) return;
    const text = block.map((b) => b.text).join('\n');
    if (!KEEP_BLOCK.test(text)) {
      for (const b of block) {
        for (const [re, why] of CHECKS) if (re.test(b.text)) out.push(`"${b.text.slice(0, 90)}" — ${why}`);
      }
      if (block.length > MAX_BLOCK) out.push(`a ${block.length}-line comment block starting "${block[0].text.slice(0, 60)}" — an essay, not a keep-list comment`);
    }
    block = [];
  };
  for (const line of lines) {
    const text = commentText(line, ext);
    if (text !== null && !existing.has(line.trim())) block.push({ text });
    else flush();
  }
  flush();
  return out;
}

function priorContent(file) {
  try {
    const root = execFileSync('git', ['-C', path.dirname(file), 'rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
    return execFileSync('git', ['-C', root, 'show', `HEAD:${path.relative(root, file)}`], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
  } catch {
    return '';
  }
}

const isChecked = (file) => (JS.has(path.extname(file)) || PY.has(path.extname(file))) && !SKIP_DIRS.test(file);

function pairs(toolName, input) {
  if (toolName === 'Write') return [[input.content || '', priorContent(input.file_path)]];
  if (toolName === 'MultiEdit') return (input.edits || []).map((e) => [e.new_string || '', e.old_string || '']);
  return [[input.new_string || '', input.old_string || '']];
}

function main(raw) {
  const { tool_name: toolName, tool_input: input = {} } = JSON.parse(raw);
  const file = input.file_path || '';
  const ext = path.extname(file);
  if (!isChecked(file.split(path.sep).join('/'))) return 0;
  const found = pairs(toolName, input).flatMap(([after, before]) => findings(after, before, ext));
  if (!found.length) return 0;
  const list = found.slice(0, 8).map((f) => `- ${f}`).join('\n');
  process.stderr.write(
    `comment-guard: ${path.basename(file)} gained comments outside the keep list (docs/coding-rules.md → Comments):\n${list}\n` +
      'Delete them; put reasons in a better name, a test, docs/wiki/ or the PR description. ' +
      'Keep one only if it is a license header, an external-dependency constraint, a public API doc or a docs/wiki/ pointer.\n'
  );
  return 2;
}

module.exports = { findings, isChecked };

if (require.main === module) {
  let raw = '';
  process.stdin.on('data', (c) => (raw += c));
  process.stdin.on('end', () => {
    try {
      process.exit(main(raw));
    } catch {
      process.exit(0);
    }
  });
}
