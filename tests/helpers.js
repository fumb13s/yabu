const assert = require('node:assert/strict');
const YABU = require('../engine.js');
const DATA = require('./made_up.json');

const near = (got, want, within = 1e-6) => assert.ok(Math.abs(got - want) < within, `${got}, not ${want}`);

// The slots picked before the reset, and after it.
const picks = (before, after = []) => [before, after].map(slots => slots.map(skill => ({ skill })));

// A team's champion, with no gear but what is given.
const own = (name, speed, skills, gear) =>
  ({ name, speed, supersonic: false, journal: 0, gems: 0, crit: false, skills, ...gear });

// A team on Easy, with no aura and no gear: each champion's name, its speed and the slots picked for it.
const team = (...champions) => ({
  boss: 'Easy', leader: null, presence: 0,
  champions: champions.map(([name, speed, ...slots]) => own(name, speed, picks(slots))),
});

// The made-up data with some of its champions changed.
function dataWith(changes) {
  const data = structuredClone(DATA);
  for (const [name, change] of Object.entries(changes)) change(YABU.champion(data, name));
  return data;
}

module.exports = { DATA, near, picks, own, team, dataWith };
