#!/usr/bin/env node
// Usage: node live_check.mjs <spec.json>   prints LIVE pass|fail   docs/wiki/loop-scripts.md#live_check
import fs from 'node:fs';
import os from 'node:os';
import net from 'node:net';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { ROOT, config } = require('./config.js');

const PW_VERSION = '1.58.2';
const SETTLE_MS = 2500;
const TIMEOUT_MS = 15000;
const SERVER_START_MS = 90000;
const DEFAULT_VIEWPORTS = [[1440, 900], [390, 844]];
const isWindows = process.platform === 'win32';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const firstLine = (e) => String(e.message).split('\n')[0];
const servers = [];

function freePort() {
  return new Promise((res, rej) => {
    const s = net.createServer();
    s.listen(0, () => { const { port } = s.address(); s.close(() => res(port)); });
    s.on('error', rej);
  });
}

function stopServers() {
  for (const p of servers) {
    if (!p.pid || p.exitCode !== null) continue;
    try {
      if (isWindows) execFileSync('taskkill', ['/PID', String(p.pid), '/T', '/F'], { stdio: 'ignore' });
      else process.kill(-p.pid, 'SIGKILL');
    } catch { /* already gone */ }
  }
}
process.on('exit', stopServers);
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { stopServers(); process.exit(1); });

const fill = (value, vars) => value.replace(/\{([\w:]+)\}/g, (whole, key) => (key in vars ? String(vars[key]) : whole));
const fillAll = (obj = {}, vars) => Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, fill(v, vars)]));
const executable = (name) => (name === 'node' ? process.execPath : name);

function startServer(server, vars) {
  const [cmd, ...args] = server.command.map((c) => fill(c, vars));
  const p = spawn(executable(cmd), args, {
    cwd: path.join(ROOT, server.cwd),
    env: { ...process.env, ...fillAll(server.env, vars) },
    detached: !isWindows,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  p.log = '';
  p.on('error', (e) => { p.log += e.message; });
  p.stdout.on('data', (d) => { p.log += d; });
  p.stderr.on('data', (d) => { p.log += d; });
  servers.push(p);
  return p;
}

async function waitUntilUp(server, proc, vars) {
  const url = fill(server.ready, vars);
  const end = Date.now() + SERVER_START_MS;
  while (Date.now() < end) {
    if (proc.exitCode !== null) throw new Error(`${server.name} exited: ${proc.log.slice(-400)}`);
    try { if ((await fetch(url)).ok) return; } catch { /* not up yet */ }
    await sleep(500);
  }
  throw new Error(`${server.name} not up at ${url}: ${proc.log.slice(-400)}`);
}

function seedDatabase(seed, vars) {
  const [cmd, ...args] = seed.command.map((c) => fill(c, vars));
  try {
    execFileSync(executable(cmd), args, { cwd: path.join(ROOT, seed.cwd), env: { ...process.env, ...fillAll(seed.env, vars) }, stdio: 'pipe' });
  } catch (e) { throw new Error(`seed failed: ${String(e.stderr || e.message).slice(-400)}`); }
}

async function startApp(spec) {
  const live = config.liveCheck;
  if (!live) throw new Error('no liveCheck in loop.config.json, and the spec has no baseUrl');
  const vars = { scratch: fs.mkdtempSync(path.join(os.tmpdir(), 'live-')) };
  for (const s of live.servers) vars[`port:${s.name}`] = await freePort();
  for (const s of live.servers) await waitUntilUp(s, startServer(s, vars), vars);
  if (spec.seed && live.seed) seedDatabase(live.seed, vars);
  return fill(live.baseUrl, vars);
}

function npxCachedPlaywrights() {
  const cache = process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'npm-cache/_npx') : path.join(os.homedir(), '.npm/_npx');
  return (fs.existsSync(cache) ? fs.readdirSync(cache) : [])
    .map((d) => path.join(cache, d, 'node_modules/playwright-core'))
    .filter((p) => fs.existsSync(path.join(p, 'package.json')))
    .map((p) => ({ p, pinned: JSON.parse(fs.readFileSync(path.join(p, 'package.json'), 'utf8')).version === PW_VERSION, t: fs.statSync(p).mtimeMs }))
    .sort((a, b) => b.pinned - a.pinned || b.t - a.t)
    .map(({ p }) => () => require(p));
}

function firstThatLoads(loaders) {
  for (const load of loaders) {
    try { const m = load(); if (m.chromium) return m; } catch { /* try the next one */ }
  }
  return null;
}

function loadPlaywright() {
  const installed = ['.', ...config.packageRoots].flatMap((dir) => ['playwright', 'playwright-core']
    .map((name) => () => createRequire(path.join(ROOT, dir, 'package.json'))(name)));
  const chosen = process.env.PLAYWRIGHT_MODULE ? [() => require(process.env.PLAYWRIGHT_MODULE)] : [];
  const found = firstThatLoads([...chosen, ...installed, ...npxCachedPlaywrights()]);
  if (found) return found;
  try {
    execFileSync(isWindows ? 'npx.cmd' : 'npx', ['-y', `playwright-core@${PW_VERSION}`, '--version'], { stdio: 'ignore', shell: isWindows, timeout: 180000 });
  } catch { /* reported below */ }
  const downloaded = firstThatLoads(npxCachedPlaywrights());
  if (!downloaded) throw new Error('no playwright found: set PLAYWRIGHT_MODULE to a playwright(-core) package path');
  return downloaded;
}

async function launchBrowser(playwright) {
  const errors = [];
  for (const opts of [{}, { channel: 'chrome' }, { channel: 'msedge' }]) {
    try { return await playwright.chromium.launch({ headless: true, ...opts }); } catch (e) { errors.push(firstLine(e)); }
  }
  throw new Error(`no browser could start: ${errors.join(' | ')}`);
}

function controlsSmallerThan(min) {
  const controls = 'button, a[href], input:not([type=checkbox],[type=radio],[type=range]), select, [role=button], [role=menuitem], [role=tab]';
  return [...document.querySelectorAll(controls)]
    .filter((el) => { const c = getComputedStyle(el); return c.visibility !== 'hidden' && c.opacity !== '0'; })
    .map((el) => ({ el, r: el.getBoundingClientRect() }))
    .filter(({ r }) => Math.min(r.width, r.height) > 1 && Math.min(r.width, r.height) < min)
    .map(({ el, r }) => `${el.tagName.toLowerCase()} "${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 30)}" ${Math.round(r.width)}x${Math.round(r.height)}`);
}

const visibleText = (page, text) => page.getByText(text, { exact: false }).filter({ visible: true });

function stepRunners({ page, baseUrl, shots, label, files }) {
  const settle = () => page.waitForTimeout(SETTLE_MS);
  return {
    async goto(s) { await page.goto(new URL(s.goto, baseUrl).href, { waitUntil: 'domcontentloaded' }); await settle(); },
    async nav(s) { await page.getByRole('link', { name: s.nav }).filter({ visible: true }).first().click({ timeout: TIMEOUT_MS }); await settle(); },
    async click(s) { await page.locator(s.click).first().click({ timeout: TIMEOUT_MS }); await settle(); },
    async key(s) { await page.keyboard.press(s.key); await settle(); },
    async upload(s) { await page.locator(s.upload).first().setInputFiles(s.files); await settle(); },
    async fill(s) { await page.locator(s.fill).first().fill(String(s.value ?? ''), { timeout: TIMEOUT_MS }); },
    async expectText(s) { await visibleText(page, s.expectText).first().waitFor({ state: 'visible', timeout: TIMEOUT_MS }); await settle(); },
    async expectNoText(s) { return (await visibleText(page, s.expectNoText).count()) ? 'text is visible' : null; },
    async expectVisible(s) { await page.locator(s.expectVisible).first().waitFor({ state: 'visible', timeout: TIMEOUT_MS }); },
    async expectCount(s) { const n = await page.locator(s.expectCount).count(); return n === s.count ? null : `count ${n}, want ${s.count}`; },
    async expectMinSize(s) {
      const small = await page.evaluate(controlsSmallerThan, s.expectMinSize);
      return small.length ? `under ${s.expectMinSize}px: ${small.join('; ')}` : null;
    },
    async screenshot(s) {
      const file = path.join(shots, `${s.screenshot}-${label.replace(/ /g, '-')}.png`);
      await page.screenshot({ path: file, fullPage: !!s.fullPage });
      files.push(file);
    },
  };
}

async function runSteps(steps, ctx, failures) {
  const runners = stepRunners(ctx);
  for (const [i, step] of steps.entries()) {
    const kind = Object.keys(step).find((k) => k in runners);
    let problem;
    try { problem = kind ? await runners[kind](step) : 'unknown step'; } catch (e) { problem = firstLine(e); }
    if (problem) failures.push(`FAIL [${ctx.label}] step ${i + 1} ${JSON.stringify(step)}: ${problem}`);
  }
}

function blankScreenshots(files) {
  const script = path.join(ROOT, '.claude/skills/board-step/scripts/blank_check.py');
  let out = '';
  try {
    out = execFileSync(isWindows ? 'python' : 'python3', [script, ...files], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) { out = String(e.stdout || ''); }
  if (!out.trim()) return { failures: [], warnings: ['WARN blank_check did not run (needs Python with Pillow)'] };
  return { failures: out.split('\n').filter((l) => /^(BLANK|MISSING) /.test(l)).map((l) => `FAIL screenshot ${l.trim()}`), warnings: [] };
}

async function checkPage(browser, { spec, baseUrl, shots, files, size: [width, height], theme }, failures, warnings) {
  const label = `${width}x${height} ${theme}`;
  const context = await browser.newContext({ viewport: { width, height }, colorScheme: theme });
  const storage = fillAll(config.liveCheck?.localStorage, { theme });
  await context.addInitScript((entries) => { for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v); }, storage);
  const page = await context.newPage();
  page.on('pageerror', (e) => failures.push(`FAIL [${label}] page error: ${firstLine(e)}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon/.test(m.text())) warnings.push(`WARN [${label}] console: ${m.text().slice(0, 200)}`); });
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(SETTLE_MS);
  await runSteps(spec.steps || [], { page, baseUrl, shots, label, files }, failures);
  await context.close();
}

async function main() {
  if (!process.argv[2]) throw new Error('usage: live_check.mjs <spec.json>');
  const spec = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
  const themes = spec.theme === 'both' ? ['light', 'dark'] : [spec.theme || 'light'];
  const shots = spec.screensDir || path.join(ROOT, 'docs/loops/board/screens');
  fs.mkdirSync(shots, { recursive: true });
  const playwright = loadPlaywright();
  const baseUrl = spec.baseUrl || await startApp(spec);
  const browser = await launchBrowser(playwright);
  const failures = [], warnings = [], files = [];
  try {
    for (const size of spec.viewports || DEFAULT_VIEWPORTS) {
      for (const theme of themes) await checkPage(browser, { spec, baseUrl, shots, files, size, theme }, failures, warnings);
    }
  } finally { await browser.close(); }
  if (files.length) {
    const blank = blankScreenshots(files);
    failures.push(...blank.failures);
    warnings.push(...blank.warnings);
  }
  console.log(failures.length ? 'LIVE fail' : 'LIVE pass');
  for (const l of [...failures, ...[...new Set(warnings)].slice(0, 10)]) console.log(l);
  for (const f of files) console.log(`screenshot: ${f}`);
  process.exitCode = failures.length ? 1 : 0;
}

main().catch((e) => { console.log(`LIVE fail\nFAIL setup: ${e.message}`); process.exitCode = 1; }).finally(stopServers);
