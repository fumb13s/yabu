const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const YABU = require('../engine.js');
const PAGE = require('../page.js');
const { report } = require('../yabu.js');
const GAME = require('../data.json');
const TEAM = require('./team.json');
const { DATA, numbered, team, T, having, at, saying, gift, TIE, dataWith, text } = require('./helpers.js');

const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'yabu-'));
test.after(() => fs.rmSync(folder, { recursive: true }));

const inRepo = name => path.join(__dirname, '..', name);

// Runs a script in a folder that isn't the repo's.
function runScript(script, ...files) {
  const { status, stdout, stderr } = spawnSync(process.execPath, [script, ...files], { cwd: folder, encoding: 'utf8' });
  return { status, stdout, stderr };
}
const run = (...files) => runScript(inRepo('yabu.js'), ...files);

// A file in that folder, by its name.
function written(name, content) {
  fs.writeFileSync(path.join(folder, name), content);
  return name;
}

const cellsOf = line => `${line} `.split(' | ').map(cell => cell.trim());
// What heads the columns, which is over two lines: a name, then its speeds.
const headsOf = ([names, speeds]) => cellsOf(names).map((name, n) => `${name} ${cellsOf(speeds)[n]}`.trim());

test('a team that works', () => {
  const { status, stdout, stderr } = run(path.join(__dirname, 'team.json'));
  assert.deepEqual([status, stderr], [0, '']);
  const [aura, blank, ...lines] = stdout.split('\n');
  assert.deepEqual([aura, blank], ['Aura: Nekmo Thaar 19%', '']);
  assert.deepEqual(headsOf(lines), ['Tick', 'Nekmo Thaar 333 (359.7)', 'Gnut 1 330 (355.4)', 'Gnut 2 327 (352.4)',
    'Gnut 3 324 (349.4)', 'Arbiter 304 (332.2)', 'Prince Kymar 289 (315.4)', 'Boss 340', 'Action']);
  assert.equal(lines.filter(line => /^ *\d+ \|/.test(line)).length, 14);
  assert.deepEqual([cellsOf(lines[15]).at(0), cellsOf(lines[15]).at(-1)], ['14', "the boss's first turn"]);
  assert.deepEqual(lines.slice(-9), [
    'Works: all 18 HP% hits land before the boss moves, the last one 5.5 ahead of it',
    '',
    'Nekmo Thaar: works at 331–544',
    'Gnut 1: works at 314–456',
    'Gnut 2: works at 314–456',
    'Gnut 3: works at 314–456',
    'Arbiter: works at 151–315',
    'Prince Kymar: works at 130–317',
    '',
  ]);
});

test('a team that fails, and the one speed that mends it', () => {
  const { status, stdout, stderr } = run(written('slow.json', JSON.stringify(having(3, { speed: 300 }, TEAM))));
  assert.deepEqual([status, stderr], [1, '']);
  assert.ok(stdout.includes('\nFails: 15 of 18 HP% hits before the boss moves (Gnut 3 lands 3 of 6)\n'));
  assert.ok(stdout.endsWith('\n\nGnut 3: fixed at 314\n'));
});

test('a byte order mark at the start of a file changes nothing', () => {
  const json = JSON.stringify(TEAM);
  assert.deepEqual(run(written('marked.json', `\ufeff${json}`)), run(written('plain.json', json)));
});

test('the table, lined up, and the verdict of a team that nothing mends', () => {
  const two = { ...team(['Lead', 700, 'A3'], ['Hits', 500, 'A3']), boss: 'Brutal' };
  assert.deepEqual(report(DATA, two), { works: false, lines: [
    'Aura: none',
    '',
    'Tick |          Lead |          Hits |  Boss | Action',
    '     |   700 (700.0) |   500 (500.0) |   340 |',
    '   1 |          49.0 |          35.0 |  23.8 |',
    '   2 |          98.0 |          70.0 |  47.6 |',
    '   3 |         147.0 |         105.0 |  71.4 | Lead A3: Increase SPD',
    '   4 | +30% 2t  63.7 | +30% 2t 150.5 |  95.2 | Hits A3: 3 hits (3 of 18)',
    '   5 | +30% 2t 127.4 | +30% 1t  45.5 | 119.0 | Lead A1 (A3 on cooldown)',
    "   6 | +30% 1t  63.7 | +30% 1t  91.0 | 142.8 | the boss's first turn",
    '+30% 2t: Increase SPD 30%, 2 more turns',
    '',
    'Fails: 3 of 18 HP% hits before the boss moves (Hits lands 3 of 6)',
  ] });
});

test("the words are the page's", () => {
  const luck = team(['Luck', 500, 'A2'], ['Dice', 400], ['Luck', 400]);
  const [usher, band, chief, twin] = [['Usher', 'A2'], ['Band', 'A2'], ['Chief', 'A3'], ['Twin', 'Morph', 'A2']]
    .map(([name, ...slots]) => having(1, { name, ...numbered(name, ...slots) }));
  const flagged = saying(1, { starts: 'A4' }, chief);
  for (const given of [T, at(1, 314), at(3, 300), TIE, luck, gift(3), saying(1, { on: 2 }, usher), band, chief, flagged,
    having(1, { speed2: 320 }, twin)]) {
    const judged = YABU.judge(DATA, given), { works, lines: [aura, , ...lines] } = report(DATA, given);
    assert.equal(works, judged.works);
    const [, leader] = PAGE.fightHtml(DATA, given).match(/<select data-do="leader">.*? selected>([^<]*)</);
    assert.equal(aura, `Aura: ${leader}`);

    const verdict = PAGE.verdictHtml(DATA, given, judged).split('</div>').map(text).filter(Boolean);
    const start = lines.indexOf(verdict[0]);
    assert.deepEqual(lines.slice(start, start + verdict.length), verdict);

    // Cell by cell, but for Increase SPD, which the page has an icon for.
    const [heads, ...rows] = PAGE.ticksHtml(DATA, given, judged).replace(/<b>\d+<\/b>/g, '').split('</tr>').slice(0, -1)
      .map(row => row.split(/<\/t[hd]>/).slice(0, -1).map(text));
    assert.deepEqual(headsOf(lines), heads);
    const printed = lines.slice(2, 2 + rows.length).map(line => line.replace(/\+\d+% \dt/g, ''));
    assert.deepEqual(printed.map(cellsOf), rows);
  }
});

test('a second speed counts where it does on the page: only where the base speeds differ', () => {
  const same = dataWith({ Twin: ({ forms: [first, second] }) => { second.speed = first.speed; } });
  const lines = (data, speed2) => report(data, having(0, { speed2 }, team(['Twin', 300, 'Morph', 'A2']))).lines;
  assert.notDeepEqual(lines(DATA, 100), lines(DATA, 300));
  assert.deepEqual(lines(same, 100), lines(same, 300));
});

test('a leader without an aura gives way to one who has it, as on the page, and the first line says who leads', () => {
  const says = leader => report(DATA, { ...having(5, { name: 'Lead', ...numbered('Lead') }), leader }).lines[0];
  assert.deepEqual([0, 5, 1, null].map(says), ['Aura: Fast 19%', 'Aura: Lead 20%', 'Aura: Lead 20%', 'Aura: none']);
  assert.deepEqual(report(DATA, { ...T, leader: 1 }), report(DATA, T));
  assert.notDeepEqual(report(DATA, { ...T, leader: null }), report(DATA, T));
});

test('no control character gets to the terminal', () => {
  const name = 'Luck\u001b[2J\n\r\u009b\u202e';
  const data = dataWith({ Luck: luck => {
    Object.assign(luck, { name, short: name });
    luck.forms[0].passives[0].unsure = name;
  } });
  const { lines: [, , ...lines] } = report(data, team([name, 500, 'A2']));
  assert.ok(headsOf(lines)[1].startsWith('Luck?[2J???? 500') && lines.some(line => line.startsWith('Not counted')));
  for (const line of lines) assert.doesNotMatch(line, /\p{C}/u);
});

test('what cannot be played: one line on why, and nothing else', () => {
  const slow = having(1, { speed: 0 }, TEAM), nobody = having(1, { name: '\u001b[2J\n' }, TEAM);
  for (const [files, says] of [
    [[], 'Usage: node yabu.js <team file>'],
    [['a.json', 'b.json'], 'Usage: node yabu.js <team file>'],
    [['missing.json'], "missing.json can't be read"],
    [['.'], ". can't be read"],
    [[written('empty.json', '')], "empty.json isn't JSON"],
    [[written('cut.json', JSON.stringify(TEAM, null, 2).slice(0, -20))], "cut.json isn't JSON"],
    [[written('odd.json', '\u001b[2J\n{')], "odd.json isn't JSON"],
    [[written('null.json', 'null')], "null.json: This isn't a team"],
    [[written('slow.json', JSON.stringify(slow))],
      'slow.json: Champion 2 (Gnut): the speed has to be a whole number from 1 to 700'],
    [[written('nobody.json', JSON.stringify(nobody))],
      `nobody.json: Champion 2: YABU doesn't have "?[2J?" at the moment. ${YABU.whoIsIn(GAME)}\n`],
  ]) {
    const { status, stdout, stderr } = run(...files);
    assert.deepEqual([status, stdout], [2, ''], says);
    assert.match(stderr, /^\P{C}+\n$/u);
    assert.ok(stderr.startsWith(says), stderr);
  }
});

test("an error in the command itself isn't taken for a team that fails", () => {
  const copied = name => written(name, fs.readFileSync(inRepo(name)));
  const command = copied('yabu.js'), file = written('team.json', JSON.stringify(TEAM));
  const alone = runScript(command, file);
  assert.deepEqual([alone.status, alone.stdout], [2, '']);
  assert.match(alone.stderr, /Cannot find module '\.\/engine\.js'/);

  copied('engine.js');
  copied('page.js');
  written('data.json', '{}');
  const noData = runScript(command, file);
  assert.deepEqual([noData.status, noData.stdout], [2, '']);
  assert.match(noData.stderr, /^TypeError: .+\n[^]*engine\.js:\d+/);  // what went wrong, and where
});
