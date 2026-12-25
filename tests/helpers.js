const assert = require('node:assert/strict');
const YABU = require('../engine.js');
const DATA = require('./made_up.json');

const near = (got, want, within = 1e-6) => assert.ok(Math.abs(got - want) < within, `${got}, not ${want}`);

// The slots picked before the reset, and after it.
const picks = (before = [], after = []) => [before, after].map(slots => slots.map(skill => ({ skill })));
// Picks of A3: how many before the reset, and how many after it.
const manyPicks = (...counts) => picks(...counts.map(count => Array(count).fill('A3')));

// A team's champion, with no gear but what is given.
const own = (name, speed, skills, gear) =>
  ({ name, speed, supersonic: false, journal: 0, gems: 0, crit: false, skills, ...gear });

// A team on Easy, with no aura and no gear: each champion's name, its speed and the slots picked for it.
const team = (...champions) => ({
  boss: 'Easy', leader: null, presence: 0,
  champions: champions.map(([name, speed, ...slots]) => own(name, speed, picks(slots))),
});

// 18 hits land, the last one 5.5 ahead of the boss.
const T = {
  boss: 'Brutal', leader: 0, presence: 6,
  champions: [
    own('Fast', 333, picks(['A3', 'A2'], ['A3', 'A2']), { supersonic: true, journal: 5, gems: 1 }),
    ...[330, 327, 324].map(speed => own('Hits', speed, picks(['A3'], ['A3']))),
    own('Second', 304, picks(['A3']), { supersonic: true, journal: 4, gems: 1 }),
    own('Clock', 289, picks(['A3']), { supersonic: true, journal: 4, gems: 1 }),
  ],
};
// That team, or another, with a champion changed, or its speed, or the speeds of all.
const having = (n, change, of = T) =>
  ({ ...of, champions: of.champions.map((c, i) => i === n ? { ...c, ...change } : c) });
const at = (n, speed, of) => having(n, { speed }, of);
const paced = (speeds, of) => speeds.reduce((moved, speed, i) => at(i, speed, moved), of);
// T with a Gift for the first hitter, its skill used on the ally at a place.
const gift = on => having(1, { name: 'Gift', skills: [[{ skill: 'A2', on }], []] });

// Fast and Clock tie on tick 9. With Fast first 15 hits land, for two hitters have a second turn; with Clock first, 12.
const TIE = paced([340, 356, 353, 350, 345, 340], having(0, { journal: 0 }, { ...T, leader: null }));
// All three are at 147 on tick 3, the boss at 71.4. The reset gives each hitter who went before it a second use before the
// boss's turn on tick 7: three uses in all, or four. With the reset first, there is nothing to reset yet: two.
const TIE_OF_THREE = {
  ...team(['Hitter', 700, 'A2', 'A2'], ['Reset', 700, 'A2'], ['Hitter', 700, 'A2', 'A2']), boss: 'Brutal',
};

// The made-up data, or other data, with some of its champions changed.
function dataWith(changes, of = DATA) {
  const data = structuredClone(of);
  for (const [name, change] of Object.entries(changes)) change(YABU.champion(data, name));
  return data;
}

// The made-up data with a Hitter whose A2 lands that many hits at once.
const hitting = count => dataWith({ Hitter: ({ forms: [{ skills }] }) => { skills[1].does[0].count = count; } });
const ALL_AT_ONCE = hitting(18);

// What a reader sees of some HTML.
const plain = text => text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
  .replace(/&amp;/g, '&');
const text = html => plain(html.replace(/<[^>]*>/g, ''));

module.exports = {
  DATA, near, picks, manyPicks, own, team, T, having, at, paced, gift, TIE, TIE_OF_THREE, dataWith, hitting, ALL_AT_ONCE,
  plain, text,
};
