// A team file's ticks and verdict in the terminal.
//   node yabu.js <team file>
// The exit code is 0 where the team works, 1 where it fails, and 2 where there is no verdict.

// Node ends with 1 on an error that nothing catches. This comes first, for the files below may not load.
if (require.main === module) {
  process.on('uncaughtException', error => {
    console.error(error);
    process.exitCode = 2;
  });
}

const fs = require('node:fs');
const path = require('node:path');
const YABU = require('./engine.js');
const PAGE = require('./page.js');

const DATA_FILE = path.join(__dirname, 'data.json');

// An Increase SPD as it stands in a cell: its percent and the turns left.
const short = ({ percent, turns }) => `+${percent}% ${turns}t`;

// A cell is what stands at its left edge and what stands at its right.
const atLeft = (text = '') => [text, ''];
const atRight = (value = '') => ['', `${value}`];

// Rows of cells lined up in columns.
function lineUp(rows) {
  const widths = rows[0].map((_, n) => Math.max(...rows.map(row => row[n].filter(Boolean).join(' ').length)));
  const line = row => row.map(([left, right], n) => left + right.padStart(widths[n] - left.length)).join(' | ');
  return rows.map(row => line(row).trimEnd());
}

// The ticks, headed by the names and, on a line of their own to keep the columns narrow, the speeds.
function table(data, team, judged) {
  const { heads, rows } = PAGE.ticksTable(data, team, judged), action = heads.pop();
  const head = part => [...heads.map(words => atRight(words[part])), atLeft(action[part])];
  const lines = lineUp([head(0), head(1), ...rows.map(({ tick, tm, haste, act }) => [
    atRight(tick), ...tm.map((value, i) => [haste[i] ? short(haste[i]) : '', value]), atLeft(act),
  ])]);
  const held = rows.flatMap(row => row.haste).find(Boolean);
  return held ? [...lines, `${short(held)}: ${PAGE.hasteText(held)}`] : lines;
}

// Whether a team works, and the lines to print: whose aura leads, its ticks, its verdict, and the speeds that work or the one
// that mends it.
function report(data, given) {
  const team = PAGE.tidy(data, given), judged = YABU.judge(data, team), speeds = PAGE.speedsOf(data, team, judged);
  const names = PAGE.labels(data, team), aura = `Aura: ${PAGE.leaderText(data, team, names, team.leader)}`;
  const verdict = PAGE.verdictLines(data, team, judged, speeds)
    .map(({ says, left = [] }) => says + left.map(({ name }) => name).join(', '));
  const works = names.flatMap((name, i) => {
    const text = PAGE.speedsText(judged.works, speeds[i]);
    return text ? [`${name}: ${text}`] : [];
  });
  const parts = [[aura], table(data, team, judged), verdict, works].filter(part => part.length);
  return { works: judged.works, lines: parts.flatMap((part, n) => n ? ['', ...part] : part).map(YABU.printable) };
}

// What a JSON file holds, or what is wrong with the file. Some editors on Windows put a byte order mark at its start.
function read(file) {
  try {
    return { held: JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\ufeff/, '')) };
  } catch (error) {
    return { wrong: `${file} ${error instanceof SyntaxError ? "isn't JSON" : "can't be read"}: ${error.message}` };
  }
}

function main(files) {
  function refuse(why) {
    console.error(YABU.printable(why));
    process.exitCode = 2;
  }
  if (files.length !== 1) return refuse('Usage: node yabu.js <team file>');
  const [data, team] = [DATA_FILE, files[0]].map(read), wrong = data.wrong ?? team.wrong;
  if (wrong) return refuse(wrong);
  const problem = YABU.problem(data.held, team.held);
  if (problem) return refuse(`${files[0]}: ${problem}`);
  const { works, lines } = report(data.held, team.held);
  console.log(lines.join('\n'));
  process.exitCode = works ? 0 : 1;
}

if (require.main === module) main(process.argv.slice(2));

module.exports = { report };
