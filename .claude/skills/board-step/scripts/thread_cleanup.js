#!/usr/bin/env node
// Usage: node thread_cleanup.js [--dry-run]   archives #claude and #pm threads whose linked PRs are all merged or closed
const { config } = require('./config.js');
const { api } = require('./discord.js');
const { listPrs } = require('./prs.js');

const dryRun = process.argv.includes('--dry-run');
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const PR_LINK = new RegExp(`github\\.com/${escapeRe(config.repo)}/pull/(\\d+)`, 'g');

const prStates = () => new Map(listPrs({ state: 'all', fields: ['number', 'state'] }).map((p) => [String(p.number), p.state]));

async function main() {
  const channels = [config.discord.channels.claude, config.discord.channels.pm].filter(Boolean);
  if (!channels.length) return console.log('CLEANUP: no channels configured');
  const states = prStates();
  const { guild_id: guild } = await api(`/channels/${channels[0]}`);
  const { threads } = await api(`/guilds/${guild}/threads/active`);
  let archived = 0;
  for (const t of threads.filter((x) => channels.includes(x.parent_id))) {
    try {
      const messages = await api(`/channels/${t.id}/messages?limit=100`);
      const prs = [...new Set(messages.flatMap((m) => [...m.content.matchAll(PR_LINK)].map((x) => x[1])))];
      if (!prs.length || !prs.every((n) => ['MERGED', 'CLOSED'].includes(states.get(n)))) continue;
      console.log(`${dryRun ? 'would archive' : 'archive'} ${t.id}\t${t.name}\t#${prs.join(' #')}`);
      if (dryRun) continue;
      await api(`/channels/${t.id}`, { method: 'PATCH', body: { archived: true } });
      archived++;
    } catch (e) { console.error(`skip ${t.id}: ${e.message}`); }
  }
  return console.log(`CLEANUP: ${dryRun ? 'dry run' : `${archived} archived`}`);
}

main().catch((e) => { console.error(`thread_cleanup: ${e.message}`); process.exitCode = 1; });
