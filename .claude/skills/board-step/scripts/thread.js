#!/usr/bin/env node
// Usage: node thread.js "<title>" [claude|retro|pm|suggested]   prints the new thread's id
const { config } = require('./config.js');
const { api } = require('./discord.js');

const PUBLIC_THREAD = 11;
const TITLE_CAP = 100;
const WEEK_IN_MINUTES = 10080;

async function main([title, channelName = 'claude']) {
  if (!title) throw new Error('usage: thread.js "<title>" [channel]');
  const channel = config.discord.channels[channelName];
  if (!channel) throw new Error(`no channel "${channelName}" in loop.config.json → discord.channels`);
  const { id } = await api(`/channels/${channel}/threads`, {
    method: 'POST',
    body: { name: [...title].slice(0, TITLE_CAP).join(''), type: PUBLIC_THREAD, auto_archive_duration: WEEK_IN_MINUTES },
  });
  const user = config.discord.mentionUserId;
  if (user) {
    // Discord pushes a bot-made thread to nobody until a member is mentioned in it.
    await api(`/channels/${id}/messages`, { method: 'POST', body: { content: `<@${user}>`, allowed_mentions: { users: [user] } } })
      .catch((e) => console.error(`mention failed: ${e.message}`));
  }
  console.log(id);
}

main(process.argv.slice(2)).catch((e) => { console.error(`thread.js: ${e.message}`); process.exitCode = 1; });
