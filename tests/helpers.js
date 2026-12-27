const { after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const YABU = require('../engine.js');
const GAME = require('../data.json');
const { presets } = require('../build.js');
const DATA = require('./made_up.json');

const PRESETS = presets(), { 'fast-lyssandra': LYSSANDRA, 'slow-nekmo': NEKMO } = PRESETS;

// A folder for the files of a test, which is gone after the tests, and what puts one there and gives its name.
function scratch() {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'yabu-'));
  after(() => fs.rmSync(folder, { recursive: true }));
  function written(name, content) {
    fs.writeFileSync(path.join(folder, name), content);
    return name;
  }
  return { folder, written };
}

const near = (got, want, within = 1e-6) => assert.ok(Math.abs(got - want) < within, `${got}, not ${want}`);

// The skills of a champion by its name: some slots, numbered from 1 up. With 'Morph' among them it morphs, and those after that
// are of its alt form.
function numbered(name, ...slots) {
  const { forms } = YABU.champion(DATA, name) ?? YABU.champion(GAME, name) ?? { forms: [{}] };
  const at = slots.indexOf('Morph'), base = at < 0 ? slots : slots.slice(0, at), alt = at < 0 ? [] : slots.slice(at + 1);
  return { skills: [base, alt].slice(0, forms.length).map(order => ({ order })), ...(at >= 0 && { morphs: true }) };
}

// A team's champion, with no gear but what is given.
const own = (name, speed, slots, gear) =>
  ({ name, speed, supersonic: false, journal: 0, gems: 0, crit: false, ...numbered(name, ...slots), ...gear });

// A team on Easy, with no aura and no gear: each champion's name, its speed and its slots, as for `numbered`.
const team = (...champions) => ({
  boss: 'Easy', leader: null, presence: 0,
  champions: champions.map(([name, speed, ...slots]) => own(name, speed, slots)),
});

// 18 hits land, the last one 5.5 ahead of the boss.
const T = {
  boss: 'Brutal', leader: 0, presence: 6,
  champions: [
    own('Fast', 333, ['A3', 'A2'], { supersonic: true, journal: 5, gems: 1 }),
    ...[330, 327, 324].map(speed => own('Hits', speed, ['A3'])),
    own('Second', 304, ['A3'], { supersonic: true, journal: 4, gems: 1 }),
    own('Clock', 289, ['A3'], { supersonic: true, journal: 4, gems: 1 }),
  ],
};
// That team, or another, with a champion changed, or its speed, or the speeds of all.
const having = (n, change, of = T) =>
  ({ ...of, champions: of.champions.map((c, i) => i === n ? { ...c, ...change } : c) });
const at = (n, speed, of) => having(n, { speed }, of);
const paced = (speeds, of) => speeds.reduce((moved, speed, i) => at(i, speed, moved), of);
// The same with more said of a champion's skills in its base form: `starts`, the slot with the flag, or `on`, the place of the
// champion its skill for one ally is used on.
const saying = (n, more, of = T) => {
  const { skills: [base, ...rest] } = of.champions[n];
  return having(n, { skills: [{ ...base, ...more }, ...rest] }, of);
};
// T with a Gift for the first hitter, its skill used on the ally at a place.
const gift = on => saying(1, { on }, having(1, { name: 'Gift', ...numbered('Gift', 'A2') }));

// Fast and Clock tie on tick 9. With Fast first 15 hits land, for two hitters have a second turn; with Clock first, 12.
const TIE = paced([340, 356, 353, 350, 345, 340], having(0, { journal: 0 }, { ...T, leader: null }));
// All three are at 147 on tick 3, the boss at 71.4. The reset gives each hitter who went before it a second use before the
// boss's turn on tick 7: three uses in all, or four. With the reset first, there is nothing to reset yet: two.
const TIE_OF_THREE = { ...team(['Hitter', 700, 'A2'], ['Reset', 700, 'A2'], ['Hitter', 700, 'A2']), boss: 'Brutal' };

// The made-up data, or other data, with some of its champions changed.
function dataWith(changes, of = DATA) {
  const data = structuredClone(of);
  for (const [name, change] of Object.entries(changes)) change(YABU.champion(data, name));
  return data;
}

// The made-up data with a Hitter whose A2 lands that many hits at once.
const hitting = count => dataWith({ Hitter: ({ forms: [{ skills }] }) => { skills[1].does[0].count = count; } });
const ALL_AT_ONCE = hitting(18);
// The made-up data with a skill for another ally in each of Twin's forms, its A3 and its A2.
const FOR_ONE_EACH = dataWith({ Twin: ({ forms: [{ skills: [, , rest] }, { skills: [, bite] }] }) => {
  for (const skill of [rest, bite]) skill.aim = 'other ally';
} });

// What a reader sees of some HTML.
const plain = text => text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
  .replace(/&amp;/g, '&');
const text = html => plain(html.replace(/<[^>]*>/g, ''));

module.exports = {
  PRESETS, LYSSANDRA, NEKMO, scratch,
  DATA, near, numbered, own, team, T, having, at, paced, saying, gift, TIE, TIE_OF_THREE, dataWith, hitting, ALL_AT_ONCE,
  FOR_ONE_EACH, plain, text,
};
