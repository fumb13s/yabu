// What data.json has to hold for the engine, whoever is in it: a guard for the file's next version.
const test = require('node:test');
const assert = require('node:assert/strict');
const YABU = require('../engine.js');
const GAME = require('../data.json');
const { own } = require('./helpers.js');

// Checks every champion, and names each that fails, with the first thing wrong with it.
function eachChampion(check) {
  const wrong = [];
  for (const champion of GAME.champions) {
    try {
      check(champion);
    } catch (error) {
      wrong.push(`${champion.name}: ${error.message}`);
    }
  }
  assert.deepEqual(wrong, []);
}

// A boss half as fast as the slowest there is, so that a Metamorph back comes off its cooldown before the fight ends.
const SLOW = { ...GAME, bosses: { Easy: 60 } };
const GEAR = { supersonic: true, journal: 6, gems: 1, crit: true };

// Plays a team in which a champion uses a skill of a form, the other one by its Metamorph. A second champion of the same
// name is there for the skills that go to an ally.
function use({ name, forms }, form, skill) {
  const slot = `${skill.slot}${form ? ' in the other form' : ''}`;
  const pick = { skill: skill.slot, on: YABU.allies(skill, 0, 2)?.at(-1) };
  const picked = form ? [{ skill: forms[0].skills.find(YABU.isMorph)?.slot }, pick] : [pick];
  const champions = [picked, []].map(before => own(name, 700, [before, []], GEAR));
  const given = { boss: 'Easy', leader: 0, presence: 6, champions };
  const problem = YABU.problem(SLOW, given);
  assert.ok(problem === null, `${slot}: ${problem}`);

  const { ticks, hits } = YABU.fight(SLOW, given), { tm } = ticks.at(-1);
  assert.ok([hits, ...ticks.flatMap(tick => tick.tm)].every(Number.isFinite), `${slot} gives what is no number`);
  assert.ok(ticks.some(({ turns }) => turns.some(t => t.who === 0 && t.form === form && t.slot === skill.slot)),
    `${slot} is never used`);
  assert.ok(Math.max(...tm) - tm.at(-1) < 1e-5, `${slot}: the fight is cut off before the boss's turn`);
}

test('every skill can be picked, and is used in a fight that goes on to the end', () => {
  eachChampion(champion => champion.forms.forEach(({ skills }, form) => {
    for (const skill of skills) use(champion, form, skill);
  }));
});

test('no A1 is used on an ally: it stands in for other skills, and nobody picks an ally for it then', () => {
  eachChampion(({ forms }) => {
    for (const form of forms) assert.ok(!YABU.allies(YABU.skillOf(form, 'A1'), 0, 2), 'an A1 used on an ally');
  });
});

const isPart = value => Number.isFinite(value) && value > 0;
const isWholeFrom = (least, value) => YABU.isWhole(value, least, Infinity);
const isText = value => typeof value === 'string' && value.trim() !== '';

// The numbers of what a skill does. With others, or with none, the engine would mostly play on.
const NUMBERS = {
  fill: e => isPart(e.part),
  hits: e => isWholeFrom(1, e.count) && isPart(e.part),
  haste: e => [15, 30].includes(e.percent) && isWholeFrom(1, e.turns),
  cut: e => e.turns === null || isWholeFrom(1, e.turns),
};

test('every form has a speed, every skill a cooldown, and all that a skill does its numbers', () => {
  eachChampion(({ forms }) => {
    for (const { speed, skills } of forms) {
      assert.ok(isWholeFrom(1, speed), `the base speed ${speed}`);
      for (const { slot, cooldown, does } of skills) {
        assert.ok(isWholeFrom(0, cooldown), `${slot} has the cooldown ${cooldown}`);
        const wrong = does.find(e => NUMBERS[e.do]?.(e) === false);
        assert.ok(!wrong, `${slot} has a number wrong or missing, ${JSON.stringify(wrong)}`);
      }
    }
  });
});

test('every aura and boost for one affinity or faction is for one that a champion has', () => {
  eachChampion(champion => {
    const { aura, forms } = champion;
    assert.ok(aura !== undefined, 'neither an aura nor null for none');
    for (const kind of ['affinity', 'faction']) {
      assert.ok(isText(champion[kind]), `no ${kind}`);
      for (const gift of [aura ?? {}, ...forms.flatMap(form => form.passives)]) {
        const known = !(kind in gift) || GAME.champions.some(other => other[kind] === gift[kind]);
        assert.ok(known, `no champion has the ${kind} ${gift[kind]}`);
      }
    }
  });
});

// The four kinds of passive.
const KINDS = [
  p => p.at === 'turn end' && isPart(p.part) && ['all', 'others', 'self'].includes(p.to),
  p => p.boosts === 'received' && isPart(p.part),
  p => p.boosts === 'team' && isPart(p.part),
  p => isText(p.unsure) && isText(p.text),
];

test('every passive is one of the kinds the engine knows', () => {
  eachChampion(({ forms }) => {
    for (const passive of forms.flatMap(form => form.passives)) {
      assert.ok(KINDS.filter(is => is(passive)).length === 1, `a passive of no kind, ${JSON.stringify(passive)}`);
    }
  });
});

test('a skill that can be named as not counted has a name and a text', () => {
  eachChampion(({ forms }) => {
    for (const { slot, name, text, unsure, does } of forms.flatMap(form => form.skills)) {
      if (unsure || does.some(e => e.crits)) assert.ok(isText(name) && isText(text), `${slot} has no name or no text`);
    }
  });
});

const repeated = list => list.filter((value, i) => list.indexOf(value) !== i);

test('every name is there once', () => {
  assert.deepEqual(repeated(GAME.champions.map(({ name }) => name)), []);
});

test('every slot is there once in a form', () => {
  eachChampion(({ forms }) => {
    for (const { skills } of forms) {
      const twice = repeated(skills.map(({ slot }) => slot));
      assert.ok(!twice.length, `more than one skill in ${twice}`);
    }
  });
});
