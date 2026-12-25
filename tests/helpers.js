const assert = require('node:assert/strict');
const YABU = require('../engine.js');
const DATA = require('./made_up.json');

const near = (got, want, within = 1e-6) => assert.ok(Math.abs(got - want) < within, `${got}, not ${want}`);

// The slots picked before the reset, and after it.
const picks = (before = [], after = []) => [before, after].map(slots => slots.map(skill => ({ skill })));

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
// That team, or another, with a champion changed, or its speed.
const having = (n, change, of = T) =>
  ({ ...of, champions: of.champions.map((c, i) => i === n ? { ...c, ...change } : c) });
const at = (n, speed) => having(n, { speed });

// The made-up data, or other data, with some of its champions changed.
function dataWith(changes, of = DATA) {
  const data = structuredClone(of);
  for (const [name, change] of Object.entries(changes)) change(YABU.champion(data, name));
  return data;
}

// The made-up data with a Hitter whose A2 lands all 18 hits at once.
const ALL_AT_ONCE = dataWith({ Hitter: ({ forms: [{ skills }] }) => { skills[1].does[0].count = 18; } });

// What a reader sees of some HTML.
const plain = text => text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
  .replace(/&amp;/g, '&');
const text = html => plain(html.replace(/<[^>]*>/g, ''));

module.exports = { DATA, near, picks, own, team, T, having, at, dataWith, ALL_AT_ONCE, plain, text };
