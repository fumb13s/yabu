const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const YABU = require('../engine.js');
const { DATA, near, team, having, saying, dataWith, ALL_AT_ONCE, FOR_ONE_EACH } = require('./helpers.js');
const CASES = require('./cases.json');

const all = fight => fight.ticks.flatMap(tick => tick.turns);
const teamOf = name => CASES.find(c => c.name === name).team;

// A case's turns are [place or "boss", tick, turn meter]; its slots [place, form, slot, the one on cooldown that it uses its A1
// for], one a turn, Extra Turns among them.
for (const { name, team: given, turns, slots, hits, uncounted } of CASES) {
  test(name, () => {
    const boss = given.champions.length;
    const fight = YABU.fight(DATA, given);
    const played = fight.ticks
      .map(({ who, tm }, i) => [who === boss ? 'boss' : who, i + 1, tm[who]])
      .filter(([who]) => who !== null)
      .slice(0, turns.length);
    assert.deepEqual(played.map(([who, tick]) => [who, tick]), turns.map(([who, tick]) => [who, tick]));
    played.forEach(([, , tm], i) => near(tm, turns[i][2], 0.051));
    if (slots) {
      assert.deepEqual(all(fight).slice(0, slots.length).map(t => [t.who, t.form, t.slot, t.waits]), slots);
    }
    if (hits !== undefined) assert.equal(fight.hits, hits);
    if (uncounted) assert.deepEqual(fight.uncounted, uncounted);
    assert.equal(fight.ticks.findIndex(tick => tick.who === boss), fight.ticks.length - 1);
    assert.deepEqual(fight.ticks.at(-1).turns, []);
  });
}

test('a tick shows turn meters and Increase SPD as they stand before anyone acts', () => {
  const { ticks } = YABU.fight(DATA, teamOf('Increase SPD'));
  const haste = turns => ({ percent: 30, turns });
  assert.deepEqual([ticks[0].who, ticks[0].turns], [null, []]);
  [105, 63, 2.1].forEach((tm, i) => near(ticks[2].tm[i], tm));
  assert.equal(ticks[2].tm.length, 3);
  assert.deepEqual(ticks[2].haste, [null, null]);
  assert.deepEqual(ticks[3].haste, [haste(2), haste(2)]);
  assert.deepEqual(ticks[4].haste, [haste(2), haste(2)]);
  assert.deepEqual(ticks[5].haste, [haste(2), haste(1)]);
  assert.deepEqual(ticks[6].haste, [haste(1), haste(1)]);
});

test('what makes exactly 100 on paper is a hair short of it, and takes one more tick', () => {
  const { ticks } = YABU.fight(DATA, team(['Lead', 500, 'A2']));  // 30 of its own fill, then 35 a tick
  assert.deepEqual(ticks.slice(2, 6).map(tick => tick.who), [0, null, null, 0]);
  assert.ok(ticks[4].tm[0] < 100);
  near(ticks[4].tm[0], 100);
  near(ticks[5].tm[0], 135);
});

test('which Increase SPD stays', () => {
  // What the first champion places, what the second then does, and what each of them is left with.
  for (const [held, placed, first, second] of [
    [[30, 2], [15, 3], [30, 2], [30, 1]],
    [[15, 3], [30, 1], [30, 1], [30, 1]],
    [[15, 3], [15, 2], [15, 3], [15, 2]],
    [[15, 2], [15, 3], [15, 3], [15, 3]],
    [[15, 2], [15, 2], [15, 2], [15, 2]],
  ]) {
    const set = ([percent, turns], slot) => ({ forms: [{ skills }] }) =>
      Object.assign(skills.find(s => s.slot === slot).does[0], { percent, turns });
    const data = dataWith({ Lead: set(held, 'A3'), Late: set(placed, 'A2') });
    const { ticks } = YABU.fight(data, teamOf('the stronger stays'));
    assert.deepEqual([ticks[2].who, ticks[3].who], [0, 1]);
    assert.deepEqual(ticks[4].haste, [first, second].map(([percent, turns]) => ({ percent, turns })));
  }
});

const hasteOn = (tick, fight) => fight.ticks[tick - 1].haste.map(held => held && [held.percent, held.turns]);

test('Increase SPD made longer', () => {
  // Placed on tick 3 for 2 turns, made longer on tick 4 by Long, whose turn it is.
  assert.deepEqual(hasteOn(5, YABU.fight(DATA, team(['Lead', 500, 'A3'], ['Long', 490, 'A2']))), [[30, 3], [30, 2]]);
  const { ticks } = YABU.fight(DATA, team(['Long', 500, 'A2']));
  assert.ok(ticks.every(({ haste: [held] }) => held === null));
});

test('Increase SPD shared, with the turns it has left', () => {
  const shared = (data, ...second) => hasteOn(7, YABU.fight(data, team(['Long', 500, 'A3', 'A4'], second)));
  assert.deepEqual(shared(DATA, 'Hitter', 300), [[30, 1], [30, 2]]);  // on tick 6 Long had 2 left, and that turn took one
  // With a turn between the two, for a skill that does nothing, Long has 1 left, which ends with that turn.
  const idle = dataWith({ Long: ({ forms: [{ skills }] }) => { skills[1].does = []; } });
  assert.deepEqual(hasteOn(10, YABU.fight(idle, team(['Long', 500, 'A3', 'A2', 'A4'], ['Hitter', 300]))), [null, [30, 1]]);
  // One who placed its own on tick 4 keeps it where it lasts longer.
  for (const [turns, left] of [[3, 3], [1, 2]]) {
    const data = dataWith({ Lead: ({ forms: [{ skills }] }) => { Object.assign(skills[2].does[0], { turns, to: 'self' }); } });
    assert.deepEqual(shared(data, 'Lead', 490, 'A3'), [[30, 1], [30, left]]);
  }
  const { ticks } = YABU.fight(DATA, team(['Long', 500, 'A4'], ['Hitter', 300]));
  assert.ok(ticks.every(({ haste }) => haste.every(held => held === null)));
});

test('the hits add up, and the 18th tells how far ahead of the boss it lands', () => {
  // The boss acts on tick 143. Hitter has a turn every 3 ticks, 47 in all, and its A2 on every 4th, from the first on.
  const fight = YABU.fight(DATA, team(['Hitter', 500, 'A2']));
  assert.deepEqual(all(fight).filter(t => t.hits).map(t => [t.hits, t.sum]),
    [3, 6, 9, 12, 15, 18, 21, 24, 27, 30, 33, 36].map(sum => [3, sum]));
  assert.equal(all(fight)[1].sum, 3);
  assert.equal(fight.hits, 36);
  assert.deepEqual(fight.by, [36]);
  near(fight.ahead, 105 - 44.1);  // on tick 63
});

test('the 18th hit in an Extra Turn counts from the turn meter of its tick', () => {
  // Hitter has landed 15 when Twin gets to its only turn, on tick 55.
  const fight = YABU.fight(DATA, team(['Hitter', 500, 'A2'], ['Twin', 26, 'Morph', 'A2']));
  assert.deepEqual([fight.hits, fight.by], [39, [36, 3]]);
  near(fight.ahead, 100.1 - 38.5);
});

test('with fewer than 18 hits there is no telling how far ahead', () => {
  assert.equal(YABU.fight(DATA, teamOf("the alt form's hits")).ahead, null);
});

test('champions who tie: the earlier in the list goes first, or the later', () => {
  const level = team(['Lead', 500], ['Hitter', 500], ['Reset', 500]);
  const [early, late] = [YABU.fight(DATA, level), YABU.fight(DATA, level, { late: true })];
  assert.deepEqual([early.ticks[2].who, late.ticks[2].who], [0, 2]);
  assert.ok(early.tied && late.tied);
});

test('turn meters that come to the same by different sums tie', () => {
  const level = team(['Lead', 480], ['Hitter', 240]);  // 100.8 each on tick 6
  assert.deepEqual([false, true].map(late => YABU.fight(DATA, level, { late }).ticks[5].who), [0, 1]);
});

test('no tie: nobody level, or level with the boss', () => {
  assert.equal(YABU.fight(DATA, teamOf('a tick a turn')).tied, false);
  const level = { ...team(['Lead', 340], ['Hitter', 340]), boss: 'Brutal' };
  assert.equal(YABU.fight(DATA, level).tied, false);
});

test('a second speed that is missing, and speeds in place of the listed ones', () => {
  const given = teamOf('the alt form');
  const twin = (speed, speed2) => ({ ...given, champions: [{ ...given.champions[0], speed, speed2 }] });
  assert.deepEqual(YABU.fight(DATA, twin(500)), YABU.fight(DATA, twin(500, 490)));
  assert.deepEqual(YABU.fight(DATA, twin(500, 485), { speeds: [520] }), YABU.fight(DATA, twin(520, 505)));
  assert.deepEqual(YABU.fight(DATA, twin(500), { speeds: [520] }), YABU.fight(DATA, twin(520, 510)));
});

test('a cooldown that nothing resets', () => {
  const fight = YABU.fight(DATA, team(['Reset', 500, 'A2'], ['Clock', 490, 'A3']));
  assert.deepEqual(all(fight).slice(0, 3).map(t => [t.who, t.slot, t.waits]),
    [[0, 'A2', null], [1, 'A3', null], [0, 'A1', 'A2']]);
});

test('a skill that cannot be used is passed over, and named only where nothing else says why it is the A1', () => {
  // Chief's A3 never can, nor its A4 without a Dwarf. Its A2 is ready every 3rd turn.
  const turns = (slots, starts) =>
    all(YABU.fight(DATA, saying(0, starts && { starts }, team(['Chief', 500, ...slots], ['Hitter', 100]))))
      .slice(0, 4).map(t => [t.slot, t.waits, t.barred]);
  const ready = ['A2', null, null], waiting = ['A1', 'A2', null], plain = ['A1', null, null];
  assert.deepEqual(turns(['A3', 'A4', 'A2']), [ready, waiting, waiting, ready]);
  assert.deepEqual(turns(['A4', 'A3']), Array(4).fill(['A1', null, 'A4']));

  // With the flag on it, it is named on the first turn, whatever comes instead.
  assert.deepEqual(turns(['A2'], 'A3'), [['A2', null, 'A3'], waiting, waiting, ready]);
  assert.deepEqual(turns(['A4'], 'A3'), [['A1', null, 'A3'], ...Array(3).fill(['A1', null, 'A4'])]);
  assert.deepEqual(turns([], 'A3'), [['A1', null, 'A3'], plain, plain, plain]);
});

test("an A1 that joins isn't its owner's first turn", () => {
  const after = ally => {
    const [band, own] = all(YABU.fight(DATA, saying(1, { starts: 'A3' }, team(['Band', 510, 'A2'], ally))));
    return [band.joined, own.who, own.slot];
  };
  assert.deepEqual(after(['Lead', 500, 'A2']), [[0, 1], 1, 'A3']);
  assert.deepEqual(after(['Twin', 500, 'Morph', 'A2']), [[0, 1], 1, 'A2']);  // the Metamorph
});

test('a skill that is there with others in the team', () => {
  const [tick] = YABU.fight(DATA, team(['Chief', 500, 'A4'], ['Kin', 100])).ticks.filter(({ turns }) => turns.length);
  assert.deepEqual(tick.turns.map(t => [t.who, t.slot, t.barred]), [[0, 'A4', null], [0, 'A1', null]]);
});

test('a boost that is there with others in the team', () => {
  const data = dataWith({ Taker: ({ forms: [{ passives: [boost] }] }) => { boost.needs = { allies: 1, names: ['Kin'] }; } });
  // The fill of 30 on tick 3 brings Taker, at 63 then, to 93, or with the boost to 108.
  for (const [name, tm] of [['Hitter', 114], ['Kin', 129]]) {
    near(YABU.fight(data, team(['Lead', 500, 'A2'], ['Taker', 300], [name, 100])).ticks[3].tm[1], tm);
  }
});

test("the first time a skill is used is that of its form, and an A1 in another skill's place or one that joins counts", () => {
  const data = dataWith({ Twin: ({ forms }) => {
    for (const { skills: [hit] } of forms) hit.does = [{ do: 'fill', part: 0.2, to: 'self', first: true }];
  } });
  // Twin's turn meter on each of its ticks, at 35 a tick, or 34.3 in the alt form.
  function turnMeters(wanted, slots, ...others) {
    const { ticks } = YABU.fight(data, team(['Twin', 500, ...slots], ...others));
    const got = ticks.filter(({ who }) => who === 0).map(({ tm: [own] }) => own);
    wanted.forEach((tm, i) => near(got[i], tm));
  }
  turnMeters([105, 125, 105], []);             // the second A1 fills nothing
  turnMeters([105, 105, 125, 105], ['A3']);    // on the second turn the A1 takes the place of A3
  turnMeters([105, 122.9, 102.9], ['Morph']);  // the alt form's fills in the Extra Turn
  // Band has the A1 join on tick 3, and no more before tick 12. Twin's turn is on tick 4.
  const band = ['Band', 510, 'A2'];
  turnMeters([160, 105, 105], [], band);
  turnMeters([160, 122.9, 102.9], ['Morph'], band);
});

test('a turn tells the ally its skill was used on, if it was used on one', () => {
  const gift = saying(0, { on: 1 }, team(['Gift', 500, 'A2'], ['Lead', 100]));
  assert.deepEqual(all(YABU.fight(DATA, gift)).slice(0, 2).map(t => [t.slot, t.on]), [['A2', 1], ['A1', null]]);

  // In each form it is that form's.
  const skills = [{ order: ['A3'], on: 1 }, { order: ['A2'], on: 2 }], three = team(['Twin', 500], ['Lead', 100], ['Lead', 100]);
  const on = morphs => all(YABU.fight(FOR_ONE_EACH, having(0, { skills, morphs }, three)))
    .slice(0, 2).map(t => [t.form, t.slot, t.on]);
  assert.deepEqual([on(false), on(true)], [[[0, 'A3', 1], [0, 'A1', null]], [[0, 'A2', null], [1, 'A2', 2]]]);
});

test('a reset reaches the form a champion is in', () => {
  const fight = YABU.fight(DATA, team(['Twin', 500, 'Morph', 'A2'], ['Reset', 350, 'A2']));
  assert.deepEqual(all(fight).slice(0, 4).map(t => [t.who, t.form, t.slot, t.waits]),
    [[0, 0, 'A2', null], [0, 1, 'A2', null], [1, 0, 'A2', null], [0, 1, 'A2', null]]);
});

test('once in the alt form, a champion stays there to the end of the fight', () => {
  // The boss acts on tick 143. Twin's turns come on tick 3 and every 3 ticks from then on, 47 in all, and an Extra Turn.
  const [first, ...later] = all(YABU.fight(DATA, team(['Twin', 500, 'Morph', 'A2'])));
  assert.deepEqual([first.form, first.slot, later.length], [0, 'A2', 47]);
  later.forEach(({ form, slot }, n) => assert.deepEqual([form, slot], [1, n % 3 ? 'A1' : 'A2'], `${n}`));
});

test('a first turn that an ally gives is the one of the Metamorph', () => {
  const { turns } = YABU.fight(DATA, ushering(['Twin', 100, 'Morph', 'A2'])).ticks[2];
  assert.deepEqual(turns.map(t => [t.who, t.form, t.slot]), [[0, 0, 'A2'], [1, 0, 'A2'], [1, 1, 'A2']]);
});

test("a turn that changes the form ends with the new form's passives", () => {
  const data = dataWith({ Twin: twin => twin.forms[1].passives.push({ at: 'turn end', part: 0.15, to: 'all' }) });
  const { ticks } = YABU.fight(data, team(['Twin', 500, 'Morph'], ['Hitter', 300]));
  near(ticks[3].tm[1], 63 + 15 + 15 + 21);  // the second 15 as the Extra Turn ends
});

test('Increase SPD stays through a Metamorph, with its turns', () => {
  const data = dataWith({ Lead: lead => { lead.forms[0].skills.find(s => s.slot === 'A3').does[0].turns = 3; } });
  const { ticks } = YABU.fight(data, team(['Lead', 500, 'A3'], ['Twin', 490, 'Morph']));
  assert.deepEqual(ticks[3].turns.map(t => [t.who, t.form, t.slot]), [[1, 0, 'A2'], [1, 1, 'A1']]);
  assert.deepEqual(ticks[4].haste[1], { percent: 30, turns: 1 });  // two of the three ran down in those turns
  near(ticks[4].tm[1], 480 * 1.3 * 0.07);
});

test('a fill for one champion, by a skill or a passive, fills nobody else', () => {
  // Host has the turn of tick 3. On tick 4 the three are at 35, 28 and 56, but for a fill of 20 that one of them got.
  const check = (change, on, filled) => {
    const data = dataWith({ Host: ({ forms: [form] }) => change(form) });
    const { ticks } = YABU.fight(data, saying(0, { on }, team(['Host', 500, 'A2'], ['Lead', 100], ['Hitter', 200])));
    [35, 28, 56].forEach((tm, i) => near(ticks[3].tm[i], i === filled ? tm + 20 : tm));
  };
  const bySkill = to => ({ skills: [, serve] }) => { serve.does = [{ do: 'fill', part: 0.2, to }]; };
  const byPassive = ({ skills: [, serve], passives }) => {
    serve.does = [];
    passives.push({ at: 'turn end', part: 0.2, to: 'self' });
  };
  for (const on of [0, 1, 2]) {
    check(bySkill('target'), on, on);
    check(bySkill('self'), on, 0);
    check(byPassive, on, 0);
  }
});

// The turn meters of Twin and Lead on tick 5, after a fill of 30 that Lead gives everyone on tick 4: with Twin in its base
// form, then with Twin in the alt form, since tick 3. Twin's passive boosts fills by a half in the base form, and by a fifth
// in the alt form.
const boosted = boosts => [[], ['Morph']].map(slots => {
  const data = dataWith({ Twin: ({ forms: [base, other] }) => {
    base.passives.push({ boosts, part: 0.5 });
    other.passives.push({ boosts, part: 0.2 });
  } });
  return YABU.fight(data, team(['Twin', 500, ...slots], ['Lead', 490, 'A2'])).ticks[4].tm.slice(0, 2);
});

test('a boost of what its holder receives is that of the form it is in', () => {
  const [base, other] = boosted('received');
  [35 + 45 + 35, 30 + 34.3].forEach((tm, i) => near(base[i], tm));
  [34.3 + 36 + 34.3, 30 + 34.3].forEach((tm, i) => near(other[i], tm));
});

test('a boost of what the team receives is that of the form its holder is in', () => {
  const [base, other] = boosted('team');
  [35 + 45 + 35, 45 + 34.3].forEach((tm, i) => near(base[i], tm));
  [34.3 + 36 + 34.3, 36 + 34.3].forEach((tm, i) => near(other[i], tm));
});

test('Extra Turns that wait together, and one that comes only where none does', () => {
  const turns = does => {
    const data = dataWith({ Lead: lead => { lead.forms[0].skills.find(s => s.slot === 'A4').does = does; } });
    return YABU.fight(data, team(['Lead', 500, 'A4'])).ticks[2].turns.length;
  };
  assert.equal(turns([{ do: 'extra' }, { do: 'extra' }]), 3);
  assert.equal(turns([{ do: 'extra' }, { do: 'extra', once: true }]), 2);
  assert.equal(turns([{ do: 'extra', once: true }]), 2);
});

// Usher with a skill used on the ally beside it, at 500, so that it has the turn of tick 3.
const ushering = (ally, slot = 'A2') => saying(0, { on: 1 }, team(['Usher', 500, slot], ally));

test("Extra Turns come in the order they were given, and one's own is none of another's", () => {
  const ally = { do: 'extra', to: 'target' }, own = { do: 'extra' }, once = { do: 'extra', once: true };
  for (const [does, turns] of [
    [[ally, own], [0, 1, 0]],
    [[own, ally], [0, 0, 1]],
    [[ally, once], [0, 1, 0]],
    [[ally, own, once], [0, 1, 0]],
  ]) {
    const data = dataWith({ Usher: ({ forms: [{ skills }] }) => { skills[1].does = does; } });
    assert.deepEqual(YABU.fight(data, ushering(['Hitter', 100])).ticks[2].turns.map(t => t.who), turns);
  }
});

test("an ally's Extra Turn is a turn as any other, and nobody ties for it", () => {
  const data = dataWith({ Long: ({ forms: [{ passives }] }) => { passives.push({ at: 'turn end', part: 0.15, to: 'self' }); } });
  const given = saying(1, { on: 0 }, team(['Long', 500, 'A3'], ['Usher', 490, 'A2']));
  const { ticks, tied } = YABU.fight(data, given);
  assert.deepEqual([ticks[3].who, ticks[3].turns.map(t => [t.who, t.slot, t.waits])], [1, [[1, 'A2', null], [0, 'A1', 'A3']]]);
  // Its turn meter went from 60.5 to 0, and to 15 at the end. Its Increase SPD had 2 turns left, as its A3 has now.
  near(ticks[4].tm[0], 15 + 45.5);
  assert.deepEqual(hasteOn(5, { ticks }), [[30, 1], null]);
  assert.deepEqual(all({ ticks }).filter(t => t.who === 0).slice(1, 4).map(t => t.waits), ['A3', 'A3', null]);
  assert.equal(tied, false);
});

test("the 18th hit in an ally's Extra Turn counts from the turn meter that gave the tick's turn", () => {
  const { hits, by, ahead } = YABU.fight(ALL_AT_ONCE, { ...ushering(['Hitter', 100, 'A2']), boss: 'Brutal' });
  assert.deepEqual([hits, by], [18, [0, 18]]);
  near(ahead, 105 - 71.4);  // Hitter is at 21 itself
});

const does = (name, slot, form = 0) => YABU.skillOf(YABU.champion(DATA, name).forms[form], slot).does;

test('what came in a turn', () => {
  const did = (given, data = DATA) => all(YABU.fight(data, given)).map(turn => turn.did);
  const [came, over] = did(team(['Shy', 500, 'A3']));
  assert.deepEqual([came, over], [does('Shy', 'A3'), []]);
  const [toOthers, toHitter] = does('Usher', 'A3');
  for (const [ally, effect] of [['Hitter', toHitter], ['Reset', toOthers]]) {
    assert.deepEqual(did(ushering([ally, 100], 'A3'))[0], [effect]);
  }
  assert.deepEqual(did(team(['Chief', 500, 'A2'], ['Hitter', 100]))[0], []);  // it needs two of them
  assert.deepEqual(did(team(['Glad', 500]))[0], []);                          // a passive's fill is none of a skill's

  // An effect is there once, however many critical hits it came for, and not at all without the box.
  const bite = crit => did(having(0, { crit }, team(['Twin', 500, 'Morph', 'A2']))).slice(0, 2);
  const [hits, fill] = does('Twin', 'A2', 1);
  assert.deepEqual([bite(true), bite(false)], [[does('Twin', 'A2'), [hits, fill]], [does('Twin', 'A2'), [hits]]]);

  const data = dataWith({ Usher: ({ forms: [{ skills }] }) => { skills[1].does = [{ do: 'extra' }, { do: 'extra', once: true }]; } });
  assert.deepEqual(did(ushering(['Hitter', 100]), data)[0], [{ do: 'extra' }]);

  // Those of the A1s that join are there too.
  const together = crit => did(having(1, { crit }, team(['Band', 500, 'A2'], ['Nick', 100])))[0];
  const [nick, itself] = does('Nick', 'A1');
  assert.deepEqual([together(true), together(false)], [true, false].map(crit =>
    [...does('Band', 'A2'), nick, ...(crit ? [itself] : [])]));
});

test('who joins', () => {
  const joined = (...others) => ['A2', 'A3', 'A4'].map(slot =>
    all(YABU.fight(DATA, team(['Band', 500, slot], ...others.map(name => [name, 100]))))[0].joined);
  assert.deepEqual(joined('Nick', 'Band', 'Hitter'), [[0, 1, 2, 3], [1, 2, 3], [1, 2]]);
  assert.deepEqual(joined(), [[0], [], []]);
});

// Band's first turn, on tick 3, and the only one: the boss has 119 on tick 5.
const joining = (own, ally = 'Nick') =>
  having(1, own, { ...team(['Band', 500, 'A2'], [ally, 100]), boss: 'Brutal' });

test("a joined A1 is that of the form its owner is in", () => {
  const data = dataWith({ Twin: ({ forms: [, { skills: [hit] }] }) => { hit.does = [{ do: 'hits', count: 2, part: 0.1 }]; } });
  const hits = (...slots) => YABU.fight(data, { ...team(['Twin', 500, ...slots], ['Band', 490, 'A2']), boss: 'Brutal' }).ticks[3]
    .turns.map(t => [t.who, t.hits]);
  assert.deepEqual([hits(), hits('Morph')], [[[1, 0]], [[1, 2]]]);
});

test('a joined A1 is no turn', () => {
  // Nick holds Increase SPD, has a skill on cooldown, and is filled at the end of each turn of its own.
  const data = dataWith({ Nick: ({ forms: [{ skills, passives }] }) => {
    skills.push({ slot: 'A2', name: 'Dash', cooldown: 3, aim: 'none', does: [{ do: 'haste', percent: 30, turns: 2, to: 'self' }] });
    passives.push({ at: 'turn end', part: 0.15, to: 'self' });
  } });
  const played = (...slots) => YABU.fight(data, team(['Nick', 500, 'A2'], ['Band', 490, ...slots])).ticks
    .map(({ who, tm, haste, turns }) => [who, tm, haste, turns.filter(t => t.who === 0)]);
  const [alone, together] = [played(), played('A2')];
  // Without crits its A1 only hits, so all that differs is the sum of the hits.
  const but = ticks => ticks.map(([who, tm, haste, turns]) => [who, tm, haste, turns.map(({ sum, ...turn }) => turn)]);
  assert.deepEqual(but(together), but(alone));
  assert.deepEqual(together.flatMap(([, , , turns]) => turns).slice(0, 4).map(t => [t.slot, t.waits]),
    [['A2', null], ['A1', 'A2'], ['A1', 'A2'], ['A2', null]]);
});

test('no join within a join', () => {
  const data = dataWith({ Nick: ({ forms: [{ skills: [nick] }] }) => { nick.does.push({ do: 'join', to: 'others' }); } });
  const [bands, nicks] = all(YABU.fight(data, team(['Band', 500, 'A2'], ['Nick', 300])));
  assert.deepEqual([bands.who, bands.joined, bands.hits, bands.did.map(e => e.do)], [0, [0, 1], 1, ['join', 'hits']]);
  assert.deepEqual([nicks.who, nicks.joined, nicks.hits, nicks.did.map(e => e.do)], [1, [0], 1, ['hits', 'join']]);
});

test("hits of a joined A1 are among the 18, and are its owner's", () => {
  const { hits, by, ticks } = YABU.fight(DATA, joining());
  assert.deepEqual([hits, by], [1, [0, 1]]);
  assert.deepEqual(all({ ticks }).map(t => [t.who, t.hits, t.sum]), [[0, 1, 1]]);
  const at = dataWith({ Nick: ({ forms: [{ skills: [nick] }] }) => { nick.does[0].count = 18; } });
  near(YABU.fight(at, joining()).ahead, 105 - 71.4);
});

test('a joined A1 is named as if its owner had used it', () => {
  const uncounted = (own, ally) => YABU.fight(DATA, joining(own, ally)).uncounted;
  const odds = { who: 1, source: 'Odds [P]', text: 'Now and then.', luck: 0.25 };
  assert.deepEqual(uncounted({}, 'Dice'), [odds, { who: 1, form: 0, slot: 'A1', text: 'Maybe an Extra Turn.', luck: 0.2 }]);
  assert.deepEqual(uncounted({ crit: false }), [{ who: 1, form: 0, slot: 'A1', text: 'Nicks.' }]);
  assert.deepEqual(uncounted({ crit: true }), []);
});

test('Increase SPD made longer or shared came only where somebody held it', () => {
  const did = (...slots) => all(YABU.fight(DATA, team(['Long', 500, ...slots], ['Hitter', 100]))).map(turn => turn.did);
  const [haste, longer, shared] = ['A3', 'A2', 'A4'].map(slot => does('Long', slot));
  assert.deepEqual(did('A3', 'A2', 'A4').slice(0, 3), [haste, longer, shared]);
  assert.deepEqual(did('A2', 'A4').slice(0, 2), [[], []]);
});

test('what reaches nobody did not come', () => {
  const did = (...given) => all(YABU.fight(DATA, team(...given))).map(turn => turn.did);
  assert.deepEqual(did(['Long', 500, 'A3', 'A4']).slice(0, 2), [does('Long', 'A3'), []]);  // nobody to share it with
  const alone = name => did([name, 500, 'A2'])[0];
  assert.deepEqual([alone('Reset'), alone('Cut')], [[], []]);
  assert.deepEqual(did(['Reset', 500, 'A2'], ['Hitter', 100])[0], does('Reset', 'A2'));

  const joins = (slot, ...others) => did(['Band', 500, slot], ...others.map(name => [name, 100]))[0];
  assert.deepEqual(['A2', 'A3', 'A4'].map(slot => joins(slot)), [does('Band', 'A2'), [], []]);
  assert.deepEqual([joins('A4', 'Hitter'), joins('A4', 'Band')], [[], does('Band', 'A4')]);

  // All but the ally it is used on is nobody, where that is its lone user.
  const host = saying(0, { on: 0 }, team(['Host', 500, 'A2']));
  assert.deepEqual(all(YABU.fight(DATA, host))[0].did, []);
});

test("an alt form's unsure passive is named only for a champion that morphs", () => {
  const data = dataWith({ Twin: twin => twin.forms[1].passives.push({ unsure: 'Howl [P]', text: 'Might.' }) });
  assert.deepEqual(YABU.fight(data, team(['Twin', 500])).uncounted, []);
  assert.deepEqual(YABU.fight(data, team(['Lead', 500], ['Twin', 490, 'Morph'])).uncounted,
    [{ who: 1, source: 'Howl [P]', text: 'Might.' }]);
  // Numbers in the alt form are kept for a champion that stays in its base form.
  const stays = having(0, { morphs: false }, team(['Twin', 500, 'Morph', 'A2']));
  assert.deepEqual(YABU.fight(data, stays).uncounted, []);
});

test('what is not sure is named once, however often it is used', () => {
  assert.equal(YABU.fight(DATA, team(['Luck', 500, 'A2'])).uncounted.length, 2);
});

test('what is down to luck, and what is left out on purpose', () => {
  const uncounted = (...others) => YABU.fight(DATA, team(['Dice', 500, 'A2'], ...others)).uncounted;
  const odds = { who: 0, source: 'Odds [P]', text: 'Now and then.', luck: 0.25 };
  const roll = { who: 0, form: 0, slot: 'A1', text: 'Maybe an Extra Turn.', luck: 0.2 };
  assert.deepEqual(uncounted(), [odds, roll]);
  assert.deepEqual(uncounted(['Kin', 100]), [odds, { who: 0, source: 'Grudge [P]', text: 'With a Dwarf.' }, roll]);
});

test('without 100% crit, what comes for critical hits is named only where it would come', () => {
  const data = dataWith({ Nick: ({ forms: [{ skills: [nick] }] }) => {
    nick.does[1].needs = { allies: 1, names: ['Kin'] };
  } });
  const uncounted = other => YABU.fight(data, team(['Nick', 500], [other, 100])).uncounted;
  assert.deepEqual(uncounted('Hitter'), []);
  assert.deepEqual(uncounted('Kin'), [{ who: 0, form: 0, slot: 'A1', text: 'Nicks.' }]);
});

test('a fight that goes on too long ends as if at the boss', () => {
  const many = YABU.fight(DATA, team(...Array(6).fill(['Lead', 700])));
  assert.deepEqual([all(many).length, many.ticks.length, many.ticks.at(-1).who], [200, 203, 6]);
  const slow = YABU.fight({ ...DATA, bosses: { Easy: 1 } }, team(['Lead', 100]));
  assert.deepEqual([slow.ticks.length, slow.ticks.at(-1).who, slow.ticks.at(-1).turns], [401, 1, []]);
});

test('a champion by its name', () => {
  assert.equal(YABU.champion(DATA, 'Twin').forms.length, 2);
  assert.equal(YABU.champion(DATA, 'Nobody'), undefined);
});

test('who counts as another in the team', () => {
  const kins = team(['Kin', 100], ['Kin', 100], ['Chief', 100]);
  for (const those of [{ faction: 'Dwarves' }, { names: ['Kin'] }]) {
    assert.deepEqual([2, 0].map(i => YABU.among(DATA, kins, i, those)), [[0, 1], [1]]);
  }
  assert.deepEqual(YABU.among(DATA, kins, 0, { names: ['Hitter', 'Chief'] }), [2]);
  const areThere = (i, allies) => YABU.areThere(DATA, kins, i, { allies, faction: 'Dwarves' });
  assert.deepEqual([areThere(2, 1), areThere(2, 2), areThere(2, 3), areThere(0, 2)], [true, true, false, false]);
});

test('what a champion is in its team', () => {
  const beside = (name, ...others) => YABU.member(DATA, team([name, 100], ...others.map(other => [other, 100])), 0);
  const chief = (...others) => beside('Chief', ...others).forms[0].skills;
  const [, { does: fill }] = YABU.champion(DATA, 'Chief').forms[0].skills;

  const [one, two] = [chief('Hitter'), chief('Hitter', 'Hitter')];
  assert.deepEqual([one[1].does, one[1].left], [[], fill]);
  assert.deepEqual([two[1].does, two[1].left], [fill, []]);
  assert.deepEqual([one, chief('Hitter', 'Kin')].map(skills => skills.map(s => s.usable)),
    [[true, true, false, false], [true, true, false, true]]);  // A3 never, A4 with a Kin

  const passives = (...others) => beside('Dice', ...others).forms[0].passives.map(p => p.unsure ?? p.partly);
  assert.deepEqual(passives('Hitter'), ['Odds [P]', 'Habit [P]']);
  assert.deepEqual(passives('Kin'), ['Odds [P]', 'Habit [P]', 'Grudge [P]']);

  // Where nothing hangs on the others, it is as in the file, in both forms.
  const twin = YABU.champion(DATA, 'Twin'), asItIs = skill => ({ ...skill, usable: true, left: [] });
  assert.deepEqual(beside('Twin'),
    { ...twin, forms: twin.forms.map(form => ({ ...form, skills: form.skills.map(asItIs) })) });
  // `member` leaves the file's own record as it was. Earlier tests have called it too, so a copy taken here wouldn't do.
  assert.deepEqual(DATA, JSON.parse(fs.readFileSync(require.resolve('./made_up.json'), 'utf8')));
});

test('speed with the aura', () => {
  const led = { ...team(['Lead', 480], ['Twin', 500]), leader: 0 };
  near(YABU.speed(DATA, led, 0, 0, 480), 500);
  near(YABU.speed(DATA, led, 1, 1, 490), 508);
  near(YABU.speed(DATA, { ...led, presence: 6 }, 1, 1, 490), 514.3);
  assert.equal(YABU.speed(DATA, { ...led, leader: null }, 0, 0, 480), 480);
  assert.equal(YABU.speed(DATA, { ...led, leader: 1 }, 0, 0, 480), 480);
  const flat = dataWith({ Lead: lead => { lead.aura = { flat: 30 }; } });
  near(YABU.speed(flat, led, 1, 1, 490), 520);
  near(YABU.speed(flat, { ...led, presence: 6 }, 1, 0, 500), 540.5);
});
