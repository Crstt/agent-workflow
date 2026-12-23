const fs = require('fs');
const { die } = require('./board_shell.js');

function readText(file) {
  const raw = fs.readFileSync(file, 'utf8');
  return { text: raw.replace(/\r\n/g, '\n'), eol: raw.includes('\r\n') ? '\r\n' : '\n' };
}
function writeText(file, text, eol = '\n') { fs.writeFileSync(file, eol === '\n' ? text : text.replace(/\n/g, eol)); }
function editFile(file, fn) {
  const { text, eol } = readText(file);
  const next = fn(text);
  if (next !== text) writeText(file, next, eol);
  return next !== text;
}

function setHeader(text, key, value, afterKey = 'After') {
  const re = new RegExp(`^\\*\\*${key}:\\*\\*.*$`, 'm');
  if (value === null) return text.replace(new RegExp(`^\\*\\*${key}:\\*\\*.*\\n`, 'm'), '');
  if (re.test(text)) return text.replace(re, `**${key}:** ${value}`);
  const anchor = new RegExp(`^\\*\\*${afterKey}:\\*\\*.*$`, 'm');
  const m = text.match(anchor) || text.match(/^\*\*Auto:\*\*.*$/m);
  return m ? text.replace(m[0], `${m[0]}\n**${key}:** ${value}`) : text;
}

const cellsOf = (line) => line.split(/(?<!\\)\|/).slice(1, -1).map((c) => c.trim());
const linkOf = (line) => (line.match(/\]\(([^)]+)\)/) || [])[1];

function removeRow(text, target) {
  const lines = text.split('\n');
  const i = lines.findIndex((l) => l.startsWith('|') && linkOf(l) === target);
  if (i < 0) return null;
  const cells = cellsOf(lines[i]);
  lines.splice(i, 1);
  return { text: lines.join('\n'), cells };
}
const whatOf = (cells) => cells[cells.findIndex((c) => /\]\(/.test(c)) + 1] || '';

function addRow(text, section, row) {
  const lines = text.split('\n');
  let start = 0, end = lines.length;
  if (section) {
    start = lines.findIndex((l) => l.trim() === `## ${section}`);
    if (start < 0) die(`README has no "## ${section}" section`);
    const nxt = lines.findIndex((l, i) => i > start && /^## /.test(l));
    end = nxt < 0 ? lines.length : nxt;
  }
  let last = -1;
  for (let i = start; i < end; i++) if (lines[i].startsWith('|')) last = i; else if (last >= 0) break;
  if (last < 0) die(`no table in ${section || 'the theme index'}`);
  lines.splice(last + 1, 0, row);
  return lines.join('\n');
}
const dataRows = (text) => text.split('\n').filter((l) => l.startsWith('|') && linkOf(l));

module.exports = { readText, writeText, editFile, setHeader, cellsOf, linkOf, removeRow, whatOf, addRow, dataRows };
