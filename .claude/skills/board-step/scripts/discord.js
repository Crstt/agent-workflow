const fs = require('fs');
const os = require('os');
const path = require('path');

const ENV_FILE = path.join(os.homedir(), '.claude/channels/discord/.env');

function token() {
  const env = fs.existsSync(ENV_FILE) ? fs.readFileSync(ENV_FILE, 'utf8') : '';
  const value = (env.match(/^DISCORD_BOT_TOKEN=(.*)$/m) || [])[1]?.trim().replace(/^["']|["']$/g, '');
  if (!value) throw new Error('DISCORD_BOT_TOKEN missing from ~/.claude/channels/discord/.env');
  return value;
}

async function api(url, { method = 'GET', body } = {}) {
  const res = await fetch(`https://discord.com/api/v10${url}`, {
    method,
    headers: { Authorization: `Bot ${token()}`, 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${method} ${url}: HTTP ${res.status}`);
  return res.status === 204 ? null : res.json();
}

module.exports = { api };
