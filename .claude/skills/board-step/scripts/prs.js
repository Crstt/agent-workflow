#!/usr/bin/env node
// Usage: node prs.js [--state open|merged|closed|all] [--prefix auto/pm-] [--head <branch>] [--fields a,b]
//        node prs.js --feedback <pr>   docs/wiki/loop-scripts.md#prs
const { execFileSync } = require('child_process');
const { config } = require('./config.js');

const LIMIT = '1000';
const DEFAULT_FIELDS = ['number', 'title', 'headRefName', 'state', 'url'];
const trustedLogins = (config.trustedLogins || [config.repo.split('/')[0]]).map((l) => l.toLowerCase());

const isTrusted = (author) => Boolean(author) && trustedLogins.includes(String(author.login).toLowerCase());
const isOurs = (pr) => pr.isCrossRepository === false && isTrusted(pr.author);

const gh = (cwd, ...args) => JSON.parse(execFileSync('gh', args, { cwd, encoding: 'utf8', maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'pipe'] }));

function listPrs({ cwd = process.cwd(), state = 'open', fields = DEFAULT_FIELDS, head, search } = {}) {
  const args = ['pr', 'list', '--state', state, '--limit', LIMIT, '--json', [...new Set([...fields, 'isCrossRepository', 'author'])].join(',')];
  if (head) args.push('--head', head);
  if (search) args.push('--search', search);
  return gh(cwd, ...args).filter(isOurs);
}

function trustedFeedback({ reviews, comments, inline }) {
  const all = [
    ...reviews.map((r) => ({ author: r.author, body: r.body, state: r.state })),
    ...comments.map((c) => ({ author: c.author, body: c.body })),
    ...inline.map((c) => ({ author: c.user, body: c.body, path: c.path })),
  ];
  const kept = all.filter((x) => isTrusted(x.author)).map((x) => ({ ...x, author: x.author.login }));
  return { feedback: kept, ignored: all.length - kept.length };
}

function feedback(pr, cwd = process.cwd()) {
  const { reviews, comments } = gh(cwd, 'pr', 'view', String(pr), '--json', 'reviews,comments');
  const inline = gh(cwd, 'api', '--paginate', '--slurp', `repos/{owner}/{repo}/pulls/${pr}/comments`).flat();
  return trustedFeedback({ reviews, comments, inline });
}

module.exports = { listPrs, feedback, isOurs, trustedFeedback };
if (require.main === module) {
  const arg = (name) => { const i = process.argv.indexOf(name); return i < 0 ? undefined : process.argv[i + 1]; };
  const prefix = arg('--prefix') || '';
  const fields = arg('--fields') ? [...arg('--fields').split(','), 'headRefName'] : DEFAULT_FIELDS;
  const result = arg('--feedback')
    ? feedback(arg('--feedback'))
    : listPrs({ state: arg('--state'), head: arg('--head'), fields }).filter((p) => p.headRefName.startsWith(prefix));
  console.log(JSON.stringify(result, null, 1));
}
