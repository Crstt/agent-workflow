// Usage: node scripts/bundle-budget.mjs   after the build, from the frontend package
import { readdirSync, statSync } from 'node:fs';
import process from 'node:process';

const BUDGET_KB = { total: 2000, largestChunk: 500 };

const dir = new URL('../dist/assets/', import.meta.url);
const chunks = readdirSync(dir)
  .filter((f) => f.endsWith('.js'))
  .map((f) => ({ f, kb: statSync(new URL(f, dir)).size / 1024 }))
  .sort((a, b) => b.kb - a.kb);
if (!chunks.length) throw new Error('no JS in dist/assets — run `npm run build` first');

const total = chunks.reduce((s, c) => s + c.kb, 0);
const over = [
  total > BUDGET_KB.total && `total ${total.toFixed(0)} kB > ${BUDGET_KB.total} kB`,
  chunks[0].kb > BUDGET_KB.largestChunk && `${chunks[0].f} ${chunks[0].kb.toFixed(0)} kB > ${BUDGET_KB.largestChunk} kB`,
].filter(Boolean);

console.log(`bundle: ${total.toFixed(0)} kB JS in ${chunks.length} chunks; largest ${chunks[0].f} ${chunks[0].kb.toFixed(0)} kB`);
if (over.length) {
  console.error(`bundle over budget: ${over.join('; ')}. Lazy-load the new code, or raise BUDGET_KB in scripts/bundle-budget.mjs on purpose.`);
  process.exit(1);
}
