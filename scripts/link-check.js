// Usage: node scripts/link-check.js   fails on dead relative links in Markdown and dead docs/ pointers in code
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const CODE = /\.(m?js|cjs|jsx|ts|tsx|py|sh|yml)$/;
const TEST = /(^|\/)(tests?|__tests__)\/|\.test\./;
const MD_LINK = /\]\((?!https?:|mailto:|<)([^)\s]+)\)/g;
const DOC_POINTER = /docs\/[\w./-]+\.md(?:#[\w-]+)?/g;

const withoutCode = (md) => md.replace(/^(`{3,}).*\n[\s\S]*?^\1`*$/gm, '').replace(/`[^`\n]*`/g, '');
const slug = (heading) => heading.trim().toLowerCase().replace(/[^\p{L}\p{N}\-_ ]+/gu, '').replace(/ /g, '-');
const headings = (md) => withoutFences(md).split('\n').filter((l) => /^#{1,6} /.test(l)).map((l) => slug(l.replace(/^#+ /, '')));
const withoutFences = (md) => md.replace(/^(`{3,}).*\n[\s\S]*?^\1`*$/gm, '');

function resolves(root, fromDir, ref) {
  const [file, anchor] = ref.split('#');
  const full = file ? path.join(root, fromDir, file) : null;
  if (full && !fs.existsSync(full)) return false;
  if (!anchor || !full || !full.endsWith('.md')) return true;
  return headings(fs.readFileSync(full, 'utf8')).includes(anchor);
}

function deadLinks(root, files) {
  return files.flatMap((f) => {
    const text = fs.readFileSync(path.join(root, f), 'utf8').replace(/\r\n/g, '\n');
    if (f.endsWith('.md')) {
      return [...withoutCode(text).matchAll(MD_LINK)].map((m) => m[1])
        .filter((ref) => !resolves(root, path.dirname(f), ref)).map((ref) => `${f}: ${ref}`);
    }
    if (!CODE.test(f) || TEST.test(f)) return [];
    return (text.match(DOC_POINTER) || []).filter((ref) => !resolves(root, '.', ref)).map((ref) => `${f}: ${ref}`);
  });
}

module.exports = { deadLinks, slug };
if (require.main === module) {
  const root = path.resolve(__dirname, '..');
  const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8' })
    .split('\n').filter((f) => f && fs.existsSync(path.join(root, f)));
  const dead = deadLinks(root, files);
  console.log(dead.length ? dead.join('\n') : `LINKS: ok (${files.length} files)`);
  process.exitCode = dead.length ? 1 : 0;
}
