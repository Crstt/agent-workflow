// Reads loop.config.json. Every key: docs/wiki/loop-config.md
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '../../../..');
const config = JSON.parse(fs.readFileSync(process.env.LOOP_CONFIG || path.join(ROOT, 'loop.config.json'), 'utf8'));

const laneEntries = Object.entries(config.lanes);
const laneOfComponent = (component) => (laneEntries.find(([, l]) => l.components.includes(component)) || [])[0];

function laneOfFile(file) {
  let best = null;
  for (const [name, lane] of laneEntries) {
    for (const prefix of lane.paths) {
      if (file.startsWith(prefix) && (!best || prefix.length > best.prefix.length)) best = { name, prefix };
    }
  }
  return best && best.name;
}

const attended = (lane) => (config.lanes[lane] || {}).attended || null;
const repoName = config.repo.split('/')[1];

module.exports = { ROOT, config, repoName, laneOfComponent, laneOfFile, attended };
