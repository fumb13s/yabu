const test = require('node:test');
const assert = require('node:assert/strict');
const YABU = require('../engine.js');
const PAGE = require('../page.js');
const LOOK = require('../look.js');
const GAME = require('../data.json');
const {
  PRESETS, LYSSANDRA, NEKMO,
  DATA, numbered, own, team, T, having, at, paced, saying, gift, TIE, TIE_OF_THREE, dataWith, hitting, ALL_AT_ONCE,
  FOR_ONE_EACH, plain, text,
} = require('./helpers.js');
const { browser } = require('./browser.js');
const { source } = require('../build.js');

const count = (html, what) => html.split(what).length - 1;
// The tooltips some HTML holds.
const tips = html => [...html.matchAll(/data-tip="([^"]*)"/g)].map(([, tip]) => plain(tip));
const rowsOf = html => html.split('<tr').slice(1);
// The slots with a number, for each form.
const ordersOf = champion => champion.skills.map(({ order }) => order);

const verdict = (data, given) => PAGE.verdictHtml(data, given, YABU.judge(data, given));
const ticks = (data, given) => PAGE.ticksHtml(data, given, YABU.judge(data, given));

test('short names, numbered where two would read the same', () => {
  assert.deepEqual(PAGE.labels(DATA, T), ['Fast', 'Hits 1', 'Hits 2', 'Hits 3', 'Second', 'Clock']);
  const alike = dataWith({ Hitter: hitter => { hitter.short = 'Hits'; } });  // two champions, one short name
  assert.deepEqual(PAGE.labels(alike, team(['Hits', 100], ['Hitter', 100])), ['Hits 1', 'Hits 2']);
});

// A champion as it comes into the first place of a team, beside others.
const fresh = (data, name, speed, ...others) =>
  PAGE.fresh(data, team(['Hits', speed], ...others.map(other => [other, 100])), 0, name);

test('a champion comes with no gear and a 1 on its best skill', () => {
  assert.deepEqual(fresh(DATA, 'Hits', 330), own('Hits', 330, ['A3'], { crit: true }));
  assert.deepEqual(fresh(DATA, 'Second', 304), own('Second', 304, ['A3']));
  for (const [name, slots] of [
    ['Fast', ['A3']],
    ['Cut', ['A2']],
    ['Lead', ['A2']],        // neither Increase SPD nor an Extra Turn alone
    ['Late', []],
    ['Gift', []],            // it fills one ally's alone, and here is one
    ['Nick', []],            // its A1 has HP% hits, and can't have a number
  ]) assert.deepEqual(fresh(DATA, name, 300, 'Hits'), own(name, 300, slots, { crit: name === 'Hits' }), name);

  const filling = change => ordersOf(fresh(dataWith({ Late: ({ forms: [{ skills }] }) => {
    skills[1].does = [{ do: 'fill', part: 0.2, ...change }];
  } }), 'Late', 300, 'Hits'));
  assert.deepEqual(filling({ to: 'others' }), [['A2']]);
  assert.deepEqual(filling({ to: 'all', crits: 1 }), [[]]);  // it fills only where every hit is critical
  const slower = dataWith({ Nimble: ({ forms: [{ skills }] }) => { skills[2].does = []; } });
  assert.deepEqual(ordersOf(fresh(slower, 'Nimble', 300, 'Hits')), [[]]);  // it cuts no cooldown but its own
});

test('a champion comes morphing where only its alt form has such a skill', () => {
  // Twin with HP% hits on some skills of its base form, and of its alt form.
  const twin = (...hitting) => {
    const { skills, morphs } = fresh(dataWith({ Twin: ({ forms }) => forms.forEach(({ skills }, form) => {
      for (const skill of skills.filter(skill => !YABU.isMorph(skill))) {
        skill.does = hitting[form].includes(skill.slot) ? [{ do: 'hits', count: 1, part: 0.1 }] : [];
      }
    }) }), 'Twin', 300);
    return [skills.map(({ order }) => order), morphs];
  };
  assert.deepEqual(fresh(DATA, 'Twin', 300), own('Twin', 300, ['Morph', 'A2'], { crit: true, speed2: 290 }));
  assert.deepEqual(twin([], ['A2']), [[[], ['A2']], true]);
  assert.deepEqual(twin(['A3'], ['A2']), [[['A3'], []], undefined]);
  assert.deepEqual(twin([], []), [[[], []], undefined]);
  // The A1 is such a skill too, though it gets no number.
  assert.deepEqual(twin(['A1'], ['A2']), [[[], []], undefined]);
  assert.deepEqual(twin([], ['A1']), [[[], []], true]);
});

test('the best skill of a champion that comes is one that does something in the team it comes into', () => {
  const best = (...others) => ordersOf(fresh(DATA, 'Chief', 300, ...others));
  assert.deepEqual([best(), best('Hitter'), best('Hitter', 'Hitter')], [[[]], [[]], [['A2']]]);
  // In the place of one of the two it needs, it is without them.
  assert.deepEqual(ordersOf(PAGE.fresh(DATA, team(['Hitter', 300], ['Hitter', 300]), 1, 'Chief')), [[]]);
  const waking = dataWith({ Chief: ({ forms: [{ skills }] }) => {
    skills[2].does = [{ do: 'fill', part: 0.3, to: 'all' }];
  } });
  assert.deepEqual([[], ['Hitter', 'Hitter']].map(others => ordersOf(fresh(waking, 'Chief', 300, ...others))),
    [[[]], [['A2']]]);  // its A3 can't be used
});

test("an alt form's speed comes by the difference, and only where there is one", () => {
  assert.deepEqual([300, 5, 700].map(speed => fresh(DATA, 'Twin', speed).speed2), [290, 1, 690]);
  assert.ok(!('speed2' in fresh(DATA, 'Hits', 300)));
  assert.ok(!('speed2' in fresh(GAME, 'Arne the White', 300)));  // 115 in both
  assert.equal(fresh(GAME, 'Frolni the Mechanist', 695).speed2, 700);
});

// A team after clicks on its first champion's skills: 'number' or 'flag' with a slot, or 'morph'.
const clicked = (data, given, ...clicks) =>
  clicks.reduce((now, [what, slot]) => PAGE.change(data, now, { do: what, i: '0', slot }), given);
const skillsAfter = (data, given, ...clicks) => clicked(data, given, ...clicks).champions[0].skills;

test('a click gives a skill the next number, and one on a number takes it, with those after it moving up', () => {
  const long = team(['Long', 300]), before = structuredClone(long);
  const after = (...slots) => skillsAfter(DATA, long, ...slots.map(slot => ['number', slot]));
  for (const [clicks, order] of [
    [['A3'], ['A3']],
    [['A3', 'A2', 'A4'], ['A3', 'A2', 'A4']],
    [['A3', 'A2', 'A4', 'A3'], ['A2', 'A4']],
    [['A3', 'A2', 'A4', 'A2', 'A2'], ['A3', 'A4', 'A2']],
    [['A3', 'A3'], []],
    [['A1'], []],                // which can't have one
  ]) assert.deepEqual(after(...clicks), [{ order }], `${clicks}`);
  assert.deepEqual(long, before);
});

test('a click sets the flag on a skill, whichever had it, or clears it, and the numbers stay', () => {
  const long = team(['Long', 300, 'A3', 'A2']), order = ['A3', 'A2'];
  const after = (...slots) => skillsAfter(DATA, long, ...slots.map(slot => ['flag', slot]));
  assert.deepEqual(after('A2'), [{ order, starts: 'A2' }]);
  assert.deepEqual(after('A2', 'A4'), [{ order, starts: 'A4' }]);  // which has no number
  assert.deepEqual(after('A2', 'A1'), [{ order, starts: 'A1' }]);
  assert.deepEqual(after('A2', 'A2'), [{ order }]);
  assert.deepEqual(skillsAfter(DATA, long, ['flag', 'A3'], ['number', 'A3']), [{ order: ['A2'], starts: 'A3' }]);
});

test('Morph switches the form whose skills are clicked, and each form keeps what it has', () => {
  const base = saying(0, { starts: 'A1' }, team(['Twin', 300, 'A3']));
  const morphed = clicked(DATA, base, ['morph']);
  assert.deepEqual(morphed, having(0, { morphs: true }, base));
  assert.deepEqual(clicked(DATA, morphed, ['morph']), base);

  const [first] = base.champions[0].skills;
  assert.deepEqual(skillsAfter(DATA, morphed, ['number', 'A2']), [first, { order: ['A2'] }]);
  const back = clicked(DATA, morphed, ['number', 'A2'], ['morph']);
  assert.deepEqual(back, having(0, { skills: [first, { order: ['A2'] }] }, base));
  assert.deepEqual(skillsAfter(DATA, back, ['number', 'A3'], ['morph'], ['number', 'A2']),
    [{ order: [], starts: 'A1' }, { order: [] }]);
  // Its Metamorph has neither a number nor the flag.
  assert.deepEqual(clicked(DATA, base, ['number', 'A2'], ['flag', 'A2'], ['morph'], ['number', 'A3']), morphed);
});

test('a skill for one ally goes to the first it can go to, or to the one chosen since', () => {
  // The last skill of each of these two is for another ally.
  const forOne = ({ forms: [{ skills }] }) =>
    Object.assign(skills.at(-1), { aim: 'other ally', does: [{ do: 'cut', turns: null, to: 'target' }] });
  const data = dataWith({ Cut: forOne, Lead: forOne });
  assert.deepEqual([0, 2].map(i => PAGE.fresh(data, T, i, 'Cut').skills),
    [[{ order: ['A2'], on: 1 }], [{ order: ['A2'], on: 0 }]]);
  assert.deepEqual(fresh(data, 'Cut', 300).skills, [{ order: [] }]);  // alone, it has nobody
  assert.deepEqual([fresh(data, 'Lead', 300, 'Hits').skills, fresh(data, 'Lead', 300).skills],
    [[{ order: ['A4'], on: 1 }], [{ order: ['A2'] }]]);               // alone, it has its A2, which fills everyone

  const giver = team(['Gift', 300], ['Hits', 300], ['Hits', 300]);
  assert.deepEqual(skillsAfter(DATA, giver, ['number', 'A2']), [{ order: ['A2'], on: 1 }]);
  assert.deepEqual(skillsAfter(DATA, giver, ['flag', 'A2']), [{ order: [], starts: 'A2', on: 1 }]);
  assert.deepEqual(skillsAfter(DATA, team(['Host', 300]), ['number', 'A2']), [{ order: ['A2'], on: 0 }]);  // itself
  assert.deepEqual(skillsAfter(DATA, team(['Gift', 300]), ['number', 'A2']), [{ order: [] }]);
  const chosen = PAGE.change(DATA, clicked(DATA, giver, ['number', 'A2']), { do: 'on', i: '0' }, '2');
  assert.deepEqual(skillsAfter(DATA, chosen, ['number', 'A2'], ['flag', 'A2'], ['number', 'A2']),
    [{ order: ['A2'], starts: 'A2', on: 2 }]);

  // Each form has its own.
  const twin = clicked(FOR_ONE_EACH, team(['Twin', 300], ['Hits', 300], ['Hits', 300]),
    ['number', 'A3'], ['morph'], ['number', 'A2']);
  assert.deepEqual(PAGE.change(FOR_ONE_EACH, twin, { do: 'on', i: '0' }, '2').champions[0].skills,
    [{ order: ['A3'], on: 1 }, { order: ['A2'], on: 2 }]);
});

test('a skill that cannot be used gets no number and no flag, and keeps those from before a teammate went until a click', () => {
  const alone = team(['Chief', 300], ['Hits', 300]);
  for (const slot of ['A3', 'A4']) for (const what of ['number', 'flag']) {
    assert.deepEqual(clicked(DATA, alone, [what, slot]), alone, `${what} ${slot}`);
  }

  const pact = clicked(DATA, team(['Chief', 300], ['Kin', 300]), ['number', 'A4'], ['number', 'A2'], ['flag', 'A4']);
  assert.deepEqual(pact.champions[0].skills, [{ order: ['A4', 'A2'], starts: 'A4' }]);
  const without = PAGE.change(DATA, pact, { do: 'name', i: 1 }, 'Hits');
  assert.deepEqual(without.champions[0], pact.champions[0]);
  assert.equal(YABU.problem(DATA, without), null);
  const turns = YABU.judge(DATA, without).ticks.flatMap(tick => tick.turns).filter(turn => turn.who === 0);
  assert.deepEqual(turns.slice(0, 2).map(turn => [turn.slot, turn.barred, turn.waits]),
    [['A2', 'A4', null], ['A1', null, 'A2']]);

  for (const again of [[], [['number', 'A4']]]) {  // which does nothing any more
    assert.deepEqual(skillsAfter(DATA, without, ['number', 'A4'], ...again), [{ order: ['A2'], starts: 'A4' }]);
  }
  assert.deepEqual(skillsAfter(DATA, without, ['flag', 'A4']), [{ order: ['A4', 'A2'] }]);
  assert.deepEqual(skillsAfter(DATA, without, ['flag', 'A4'], ['flag', 'A4']), [{ order: ['A4', 'A2'] }]);
});

// Whether some HTML, or some lines, are without what a value that isn't there leaves.
const isWhole = drawn => !/undefined|NaN|null|\[object/.test(drawn);

test('whatever is clicked, the team can be played', () => {
  // The champion clicked on is at place 1. Between the clicks others come to place 0 or 2, in turn.
  function clickAbout(data, start, { name, forms }, comes) {
    let given = PAGE.change(data, start, { do: 'name', i: 1 }, name);
    const had = new Set();      // what had a number, and what the flag, by its form
    const isShown = () => given.champions[1].morphs ? 1 : 0;
    for (let step = 0; step < 60; step++) {
      const { skills } = forms[isShown()], { slot } = skills[Math.floor(step / 3) % skills.length];
      const what = step % 20 === 10 && forms[1] ? 'morph' : step % 3 || isShown() ? 'number' : 'flag';
      given = PAGE.change(data, given, { do: what, i: 1, slot });
      given.champions[1].skills.forEach(({ order, starts }, form) => {
        for (const slot of order) had.add(`${form} ${slot} number`);
        had.add(`${form} ${starts} flag`);
      });
      if (step % 5 === 1 && given.champions[1].skills[isShown()].on !== undefined) {
        given = PAGE.change(data, given, { do: 'on', i: 1 }, `${start.champions.length - 1}`);
      }
      if (step % 4 === 1) given = PAGE.change(data, given, { do: 'name', i: step % 8 === 1 ? 0 : 2 }, comes());
      const says = `${given.champions.map(own => own.name)}: ${JSON.stringify(given.champions[1])}`;
      assert.equal(YABU.problem(data, given), null, says);
      if (data === DATA) assert.ok(isWhole(PAGE.teamHtml(data, given) + ticks(data, given)), says);
    }
    forms.forEach(({ skills }, form) => {
      for (const skill of skills.filter(({ needs }) => !needs)) {
        const canHave = !skill.never && !YABU.isMorph(skill), called = `${name}: ${form} ${skill.slot}`;
        assert.equal(had.has(`${form} ${skill.slot} number`), canHave && skill.slot !== 'A1', called);
        assert.equal(had.has(`${form} ${skill.slot} flag`), canHave && !form, called);
      }
    });
  }
  function inTurn(names, next = 0) {
    return () => names[next++ % names.length];
  }
  const isOdd = ({ forms }) => forms.length > 1 || forms[0].skills.some(s => /ally/.test(s.aim) || s.never || s.needs);
  for (const [data, start, wanted] of [[GAME, LYSSANDRA, isOdd], [DATA, T, () => true]]) {
    const comes = inTurn(data.champions.map(({ name }) => name));
    for (const champion of data.champions.filter(wanted)) clickAbout(data, start, champion, comes);
  }
});

test('a champion alone in a team is drawn whole, whatever it does with others', () => {
  // Each skill with a number and the flag, as far as it can have them.
  for (const { name, forms } of DATA.champions) forms.forEach(({ skills }, form) => {
    for (const { slot } of skills) {
      const alone = team([name, 500, ...(form ? ['Morph'] : [])]);
      const given = PAGE.tidy(DATA, clicked(DATA, alone, ['number', slot], ...(form ? [] : [['flag', slot]])));
      const drawn = [PAGE.fightHtml, PAGE.teamHtml, verdict, ticks].map(draw => draw(DATA, given)).join('');
      assert.ok(isWhole(drawn), `${name} ${form} ${slot}`);
    }
  });
});

test('what each control does', () => {
  const change = (control, value, of = T) => PAGE.change(DATA, of, control, value);
  assert.equal(change({ do: 'boss' }, 'Easy').boss, 'Easy');
  assert.equal(change({ do: 'leader' }, '').leader, null);
  assert.equal(change({ do: 'leader' }, '0', { ...T, leader: null }).leader, 0);
  assert.equal(change({ do: 'presence' }, '3').presence, 3);
  assert.deepEqual(change({ do: 'supersonic', i: '1' }, true), having(1, { supersonic: true }));
  assert.deepEqual(change({ do: 'crit', i: '1' }, true), having(1, { crit: true }));
  assert.deepEqual(change({ do: 'journal', i: '1' }, '6'), having(1, { journal: 6 }));
  assert.deepEqual(change({ do: 'number', i: '1', slot: 'A3' }), having(1, { skills: [{ order: [] }] }));
  assert.deepEqual(change({ do: 'flag', i: '1', slot: 'A3' }), saying(1, { starts: 'A3' }));
  assert.deepEqual(change({ do: 'on', i: '1' }, '4', gift(0)), gift(4));
  const twin = having(1, { name: 'Twin', ...numbered('Twin') });
  assert.deepEqual(change({ do: 'morph', i: '1' }, undefined, twin), having(1, { morphs: true }, twin));
});

test('a speed counts only as a whole number from 1 to 700', () => {
  const typed = value => PAGE.change(DATA, T, { do: 'speed', i: '1' }, value);
  for (const [value, speed] of [['1', 1], ['47', 47], ['700', 700]]) assert.deepEqual(typed(value), at(1, speed));
  for (const value of ['', ' ', '0', '701', '-5', '330.5', 'x', 'Infinity']) assert.equal(typed(value), null, value);
});

test('the second speed moves with the first, and alone', () => {
  const twin = having(1, { name: 'Twin', speed: 300, speed2: 270, ...numbered('Twin') });
  const speeds = (what, value) => {
    const { speed, speed2 } = PAGE.change(DATA, twin, { do: what, i: '1' }, value).champions[1];
    return [speed, speed2];
  };
  assert.deepEqual([speeds('speed', '310'), speeds('speed', '3')], [[310, 280], [3, 1]]);
  assert.deepEqual(speeds('speed2', '333'), [300, 333]);
});

test('a champion swapped for another: its own defaults, the old speed', () => {
  const swap = (i, name) => PAGE.change(DATA, T, { do: 'name', i }, name);
  assert.deepEqual(swap(1, 'Hitter'), having(1, PAGE.fresh(DATA, T, 1, 'Hitter')));  // it has no A3
  assert.deepEqual(ordersOf(swap(0, 'Glad').champions[0]), [[]]);
  assert.equal(swap(0, 'Glad').champions[0].journal, 0);
  assert.equal(swap(0, 'Fast'), T);  // the same one keeps its gear and its numbers
  assert.equal(swap(0, 'Nobody'), null);
});

test('who leads after a swap', () => {
  // Fast's aura gives 19%, Lead's 20%, and Mage's 15% to Magic alone. Nobody else here has one.
  const strong = dataWith({ Mage: ({ aura }) => { aura.part = 0.5; } });
  const flat = dataWith({ Mage: mage => { mage.aura = { flat: 30 }; } });
  for (const [names, leader, i, name, next, data = DATA] of [
    // Who leads and stays goes on leading.
    [['Fast', 'Lead'], 0, 1, 'Hits', 0],
    [['Fast', 'Hits'], 0, 1, 'Lead', 0],
    // Without it, the aura that gives the team the most speed in all, the first of those that give as much. Whoever comes in
    // for the leader has no claim of its own.
    [['Lead', 'Fast', 'Hits'], 0, 0, 'Mage', 1],
    [['Hits', 'Fast', 'Lead'], 2, 2, 'Fast', 1],
    [['Fast', 'Fast'], 0, 0, 'Lead', 0],
    [['Hits', 'Fast', 'Mage', 'Lead'], 1, 1, 'Hits', 3],
    [['Hits', 'Fast', 'Mage', 'Lead'], 1, 1, 'Hits', 3, strong],
    [['Hits', 'Fast', 'Mage', 'Lead'], 1, 1, 'Hits', 2, flat],
    [['Hits', 'Lead', 'Lead', 'Fast'], 3, 3, 'Hits', 1],
    [['Fast', 'Hits'], 0, 0, 'Hits', null],
    // "None" is the user's choice only where somebody could lead.
    [['Hits', 'Glad'], null, 1, 'Lead', 1],
    [['Hits', 'Glad'], null, 1, 'Hits', null],
    [['Fast', 'Hits'], null, 1, 'Lead', null],
    [['Fast', 'Hits'], null, 0, 'Lead', null],
  ]) {
    const given = { ...team(...names.map(name => [name, 300])), leader };
    assert.equal(PAGE.change(data, given, { do: 'name', i }, name).leader, next, `${names}, ${i} is now ${name}`);
  }
});

test('names as they are typed', () => {
  const found = typed => PAGE.named(GAME, typed)?.name;
  assert.equal(found('gnut'), 'Gnut');
  assert.equal(found(" ash'nar  dragonsoul"), 'Ash’nar Dragonsoul');
  assert.equal(found('lyssan'), 'Lyssandra');            // only one has that in its name
  assert.deepEqual([found('the'), found(''), found('Nobody')], [undefined, undefined, undefined]);

  // One's whole name, though another has it in theirs, and comes first.
  const data = dataWith({ Fast: fast => { fast.name = 'Hits the First'; } });
  assert.deepEqual(['hits', 'hits t'].map(typed => PAGE.named(data, typed)?.name), ['Hits', 'Hits the First']);
});

test('the gems: the one clicked lights up or greys out', () => {
  const after = (gems, lone, n, journal = 0) => {
    const next = PAGE.gemClick({ gems, journal }, n, lone);
    return [next.gems, next.lone];
  };
  assert.deepEqual([after(0, 0, 0), after(0, 0, 1)], [[1, 0], [1, 1]]);
  assert.deepEqual([after(1, 1, 0), after(1, 1, 1)], [[2, 0], [0, 0]]);
  assert.deepEqual([after(2, 0, 0), after(2, 0, 1)], [[1, 1], [1, 0]]);
});

test('a second gem is blocked beside a Journal', () => {
  assert.deepEqual(PAGE.gemClick({ gems: 1, journal: 3 }, 1, 0), { gems: 1, lone: 0 });
  assert.deepEqual(PAGE.gemClick({ gems: 1, journal: 3 }, 0, 0), { gems: 0, lone: 0 });
  const two = having(1, { gems: 2 });
  assert.equal(PAGE.change(DATA, two, { do: 'journal', i: 1 }, '2').champions[1].gems, 1);
  assert.equal(PAGE.change(DATA, two, { do: 'journal', i: 1 }, '0').champions[1].gems, 2);
  const [, fast, hits] = rowsOf(PAGE.teamHtml(DATA, T));
  assert.equal(count(fast, 'role="checkbox" aria-checked="true"'), 1);
  assert.ok(/aria-disabled="true"[^>]*room for one/.test(fast));
  assert.ok(!hits.includes('aria-disabled'));
});

test('the verdict, and who falls short', () => {
  assert.ok(text(verdict(DATA, T)).startsWith(
    'Works: all 18 HP% hits land before the boss moves, the last one 5.5 ahead of it'));
  assert.equal(text(verdict(DATA, at(3, 300))), 'Fails: 15 of 18 HP% hits before the boss moves (Hits 3 lands 3 of 6)');
  assert.equal(text(verdict(DATA, team(['Lead', 100]))), 'Fails: 0 of 18 HP% hits before the boss moves');  // nobody has any
  const two = team(['Hitter', 500, 'A2'], ['Hitter', 100, 'A2']);
  assert.equal(text(verdict(DATA, { ...two, boss: 'Brutal' })),
    'Fails: 3 of 18 HP% hits before the boss moves (Hitter 1 lands 3 of 6, Hitter 2 lands 0 of 6)');
  const close = { ...YABU.judge(DATA, T), ahead: 0.01 };
  assert.ok(text(PAGE.verdictHtml(DATA, T, close)).includes('the last one less than 0.1 ahead of it'));
  // By which the one is green and the other red.
  assert.deepEqual([T, at(3, 300)].map(given => verdict(DATA, given).match(/^<div class="([^"]*)"/)[1]),
    ['verdict works', 'verdict fails']);
});

test('what is not counted, with its text to read', () => {
  assert.ok(!verdict(DATA, T).includes('Not counted'));
  const html = verdict(DATA, team(['Luck', 500, 'A2'], ['Luck', 400]));
  assert.ok(text(html).includes(
    "Not counted, may change the turns: Luck 1's Aura [P], Luck 2's Aura [P], Luck 1's A2"));
  const aura = "Can't be worked out, so not counted: Perhaps.";
  assert.deepEqual(tips(html), [aura, aura, "Does something that can't be worked out, so not counted: Maybe."]);
  const twin = verdict(DATA, team(['Twin', 500, 'Morph', 'A2']));
  assert.ok(text(twin).endsWith("Not counted, may change the turns: Twin's A2 in the alt form"));
  assert.deepEqual(tips(twin), ["What critical hits bring isn't counted without 100% crit: Bites."]);
});

test('a name under the verdict says why in the words of the skill\'s own tooltip, each reason and the text once', () => {
  const data = dataWith({ Nick: ({ forms: [{ skills: [nick] }] }) => {
    nick.luck = 0.15;
    nick.does[1].needs = { allies: 1, names: ['Kin'] };
  } });
  const says = (crit, ...beside) => {
    const own = tips(verdict(data, having(0, { crit }, team(['Nick', 500], ...beside.map(name => [name, 100])))));
    assert.ok(skillTip(data, 'Nick', 'A1', { beside, crit }).endsWith(`\n${own[0]}`));
    return own;
  };
  const luck = 'Down to luck, a chance of 15% with all skill books, so not counted';
  assert.deepEqual(says(false, 'Kin'), [`${luck}\nWhat critical hits bring isn't counted without 100% crit: Nicks.`]);
  // With the box checked, or where nothing comes for critical hits, luck alone is left.
  assert.deepEqual([says(true, 'Kin'), says(false, 'Hits')], Array(2).fill([`${luck}: Nicks.`]));
});

test('what is down to luck stands first and in amber, apart from what else is not counted', () => {
  // The lines under the verdict, each with its colour's class.
  const notes = given => [...verdict(DATA, given).matchAll(/<div class="([a-z]+)">(.*?)<\/div>/g)]
    .map(([, kind, html]) => [kind, text(html), tips(html)]);
  const luck = "Down to luck, not counted: Dice's Odds [P] (25%), Dice's A1 (20%)";
  // The game's text can name the chance without books.
  const why = ['Down to luck, a chance of 25%, so not counted: Now and then.',
    'Down to luck, a chance of 20% with all skill books, so not counted: Maybe an Extra Turn.'];
  assert.deepEqual(notes(team(['Dice', 500, 'A2'])), [['fix', luck, why]]);
  assert.deepEqual(notes(team(['Dice', 500, 'A2'], ['Kin', 100])), [['fix', luck, why],
    ['note', "Not counted, may change the turns: Dice's Grudge [P]", ["Can't be worked out, so not counted: With a Dwarf."]]]);
  // An A1 that joins is its owner's.
  assert.ok(notes({ ...team(['Band', 500, 'A2'], ['Dice', 100]), boss: 'Brutal' })[0][1].endsWith("Dice's A1 (20%)"));
});

// The line on a tie, where there is one.
const tieNote = (given, data = DATA) =>
  verdict(data, given).match(/<div class="note">([^<]* tie on [^<]*)<\/div>/)?.[1];

test('a tie that costs a failing team hits: who ties, who goes first, and what another order can land', () => {
  assert.equal(tieNote(TIE), 'Fast and Clock tie on tick 9, and the verdict counts the worse order: Clock first. ' +
    'With Fast first, up to 15 hits land. 1 more speed for Fast, or 1 less for Clock, helps.');
  assert.equal(tieNote(at(0, 341, TIE)), undefined);

  const three = paced([690, 690, 690], TIE_OF_THREE);
  assert.equal(tieNote(three, hitting(4)), 'Hitter 1, Reset and Hitter 2 tie on tick 3, and the verdict counts the worst ' +
    'order: Reset first. With Hitter 1 first, up to 12 hits land. ' +
    '1 more speed for Hitter 1, or 1 less for both Reset and Hitter 2, helps.');
  const four = { ...three, champions: [...three.champions, three.champions[0]] };
  assert.match(tieNote(four, hitting(3)), /, or 1 less for each of Reset, Hitter 2 and Hitter 3, helps\.$/);

  // Hitter and Cut are level on tick 4, and the boss acts on tick 5.
  const last = { ...team(['Lead', 500, 'A2'], ['Hitter', 252, 'A2'], ['Cut', 252]), boss: 'Brutal' };
  for (const [each, most] of [[1, '1 hit can land'], [17, 'up to 17 hits land'], [18, 'all 18 hits can land'],
    [19, 'all 18 hits can land']]) {
    assert.ok(tieNote(last, hitting(each)).includes(` With Hitter first, ${most}. 1 more speed for Hitter, or `), most);
  }
});

test('the line on a tie names only changes of speed that bring more hits', () => {
  // At 340 Prince Kymar is level with the boss on tick 6, which then goes first.
  const six = paced([332, 341, 332, 331, 331, 341], { ...LYSSANDRA, leader: null });
  const harmed = [{ journal: 0 }, { gems: 1 }, {}, {}, { journal: 3 }, { supersonic: true }]
    .reduce((of, gear, i) => having(i, gear, of), six);
  const hits = (data, ...teams) => teams.map(given => YABU.judge(data, given).hits);
  assert.deepEqual(hits(GAME, harmed, at(1, 342, harmed), at(5, 340, harmed)), [9, 12, 3]);
  assert.equal(tieNote(harmed, GAME), 'Gnut 1 and Prince Kymar tie on tick 5, and the verdict counts the worse order: ' +
    'Prince Kymar first. With Gnut 1 first, up to 12 hits land. 1 more speed for Gnut 1 helps.');

  // Hitter 1 is at 700 already.
  assert.ok(tieNote(TIE_OF_THREE, hitting(4)).endsWith(' hits land. 1 less speed for both Reset and Hitter 2 helps.'));

  const neither = { ...team(['Clock', 625, 'A3'], ['Fast', 625, 'A3'], ['Hits', 625, 'A3']), boss: 'Brutal' };
  assert.deepEqual(hits(DATA, neither, at(1, 626, neither), paced([624, 625, 624], neither)), [3, 3, 3]);
  assert.equal(tieNote(neither), 'Clock, Fast and Hits tie on tick 3, and the verdict counts the worst order: Clock first. ' +
    'With Fast first, up to 6 hits land.');
});

test('who stands at the edge of what works', () => {
  const said = 'The game lists speeds without their fraction, so this can go either way.';
  const edge = given => text(verdict(DATA, given)).match(/At the edge of what works: .*/)?.[0];
  assert.equal(edge(T), undefined);
  assert.equal(edge(at(1, 314)), `At the edge of what works: Hits 1. ${said}`);
  assert.equal(edge(at(1, 456)), `At the edge of what works: Hits 1, Clock. ${said}`);  // then Clock can't be any slower
  assert.equal(edge(at(3, 300)), undefined);  // a team that fails

  // A lone hitter works from 11 up. 700 is the most there is, and no edge.
  const alone = speed => verdict(ALL_AT_ONCE, team(['Hitter', speed, 'A2']));
  assert.deepEqual([11, 12, 700].map(speed => alone(speed).includes('At the edge')), [true, false, false]);
  assert.ok(!verdict(ALL_AT_ONCE, team(['Hitter', 500, 'A2'], ['Late', 1])).includes('At the edge'));  // nor is 1 one
});

test('the speeds that work, or the one that mends', () => {
  assert.deepEqual([[314, 456], [314, null], [314, 314]].map(range => text(PAGE.worksHtml(true, range))),
    ['314–456', '314+', '314']);
  assert.deepEqual([314, null].map(speed => text(PAGE.worksHtml(false, speed))), ['fixed at 314', '']);

  // The column's head says "works at". Without a head, the words say it themselves.
  assert.ok(PAGE.teamHtml(DATA, T).includes('>works at</span></th>'));
  assert.deepEqual([PAGE.speedsText(true, [314, 456]), PAGE.speedsText(false, 314), PAGE.speedsText(false, null)],
    ['works at 314–456', 'fixed at 314', '']);
});

test('the ticks', () => {
  const html = ticks(DATA, T), [head, ...rows] = rowsOf(html);
  assert.equal(rows.length, 14);
  assert.ok(text(head).includes('Hits 1 330 (355.4)') && text(head).includes('Boss 340'));
  // A name can be cut short, but not the number after it.
  assert.ok(head.includes('<b><span>Hits</span> 1</b>') && head.includes('<b><span>Fast</span></b>'));
  assert.equal(count(head, '<th'), 9);
  for (const row of rows) assert.equal(count(row, '<td'), 9);
  assert.equal(count(html, '<tr class="boss"'), 1);
  assert.ok(rows.at(-1).includes('class="boss"') && text(rows.at(-1)).includes("the boss's first turn"));

  const acts = YABU.judge(DATA, T).ticks.map(({ who }) => who !== null && who !== 6);
  assert.deepEqual(rows.map(row => count(row, 'class="goes"')), acts.map(Number));
  assert.ok(text(html).includes('Hits 1 A3: 3 hits (3 of 18)'));
  assert.ok(text(html).includes('Fast A3, A2: fill, Increase SPD'));
  assert.ok(text(html).includes('Clock A3: reset, fill'));
});

test("a cell's turn meter, and the Increase SPD it holds", () => {
  const { haste15, haste30 } = DATA.images;
  const rows = rowsOf(ticks(DATA, team(['Lead', 500, 'A3'], ['Late', 290, 'A2'])));
  assert.ok(!rows[3].includes(haste30) && rows[4].includes(haste30) && !rows[4].includes(haste15));
  assert.ok(tips(rows[4]).includes('Increase SPD 30%, 2 more turns'));
  assert.ok(tips(rows[7]).includes('Increase SPD 30%, 1 more turn'));
  assert.ok(rowsOf(ticks(DATA, team(['Late', 500, 'A2'])))[4].includes(haste15));
  assert.ok(text(rows[1]).includes('35.0'));

  // A hair short of 100 gives no turn, so it doesn't read as 100.
  const exact = rowsOf(ticks(DATA, team(['Lead', 500, 'A2'])));
  assert.ok(text(exact[5]).includes('99.9') && !text(exact[5]).includes('100.0'));
});

const isOff = row => /class="[^"]*\boff\b/.test(row);

test('a skill still on cooldown that the A1 is used for is named, in red', () => {
  // Lead has a turn every 3 ticks, 47 of them before the boss's on tick 143, and its A2 on every 5th, from the first on.
  const off = rowsOf(ticks(DATA, team(['Lead', 500, 'A2']))).filter(isOff);
  assert.equal(off.length, 37);
  assert.ok(off.every(row => text(row).endsWith('Lead A1 (A2 on cooldown)')));
  assert.ok(!rowsOf(ticks(DATA, team(['Lead', 500]))).some(isOff));  // with no number the A1 is no substitute
});

// What acts on each tick on which a champion does, in words, and whether that is in red.
const actsOf = (given, data = DATA) => PAGE.ticksTable(data, given, YABU.judge(data, given)).rows
  .filter(({ act }) => act).slice(0, -1).map(({ act }) => act);

test('a skill that cannot be used is named, in red, where it has the flag or no number is any better', () => {
  // Its first two turns, and whether each is in red. What its A2 does needs two Hitters.
  const chief = (slots, more) => rowsOf(ticks(DATA, saying(0, more, team(['Chief', 500, ...slots], ['Hitter', 100]))))
    .filter(row => row.includes('class="goes"')).slice(0, 2).map(row => [text(row).match(/Chief.*$/)[0], isOff(row)]);
  const waits = ['Chief A1 (A2 on cooldown)', true];
  assert.deepEqual(chief(['A4', 'A3']), Array(2).fill(["Chief A1 (A4 can't be used)", true]));
  assert.deepEqual(chief(['A3', 'A2']), [['Chief A2', false], waits]);
  assert.deepEqual(chief(['A2'], { starts: 'A3' }), [["Chief A2 (A3 can't be used)", true], waits]);
  assert.deepEqual(chief([], { starts: 'A3' }), [["Chief A1 (A3 can't be used)", true], ['Chief A1', false]]);
});

test('what a turn did, in words', () => {
  const said = (given, data) => actsOf(given, data)[0];
  assert.equal(said(team(['Cut', 500, 'A2'], ['Hits', 100])), 'Cut A2: cooldowns cut by 2');
  assert.equal(said(team(['Cut', 500, 'A2'])), 'Cut A2');  // there is nobody else
  const twin = crit => having(0, { crit }, team(['Twin', 500, 'Morph', 'A2']));
  assert.equal(said(twin(true)), 'Twin Morph, A2: fill, 3 hits (3 of 18)');
  assert.equal(said(twin(false)), 'Twin Morph, A2: 3 hits (3 of 18)');  // no crits, no fill
  assert.equal(said(team(['Hitter', 500, 'A2']), hitting(1)), 'Hitter A2: 1 hit (1 of 18)');
  assert.ok(actsOf(gift(3)).includes('Gift A2 on Hits 2: fill'));
  assert.equal(said(team(['Nimble', 500, 'A2'])), "Nimble A2: A3's cooldown cut by 1");
  assert.deepEqual(actsOf(team(['Long', 500, 'A3', 'A2', 'A4'], ['Hitter', 100])).slice(0, 3),
    ['Long A3: Increase SPD', 'Long A2: Increase SPD longer', 'Long A4: Increase SPD']);
  assert.deepEqual(actsOf(team(['Shy', 500, 'A3'])).slice(0, 2), ['Shy A3: fill', 'Shy A3']);  // the first time

  // Each thing once, and in one order, whatever comes first and however often.
  const data = dataWith({ Fast: ({ forms: [{ skills }] }) => {
    skills[1].does = [{ do: 'hits', count: 2, part: 0.1 }, { do: 'prolong', turns: 1, to: 'all' },
      { do: 'fill', part: 0.1, to: 'self' }, { do: 'cut', turns: null, to: 'self', skill: 'A3' },
      { do: 'cut', turns: 1, to: 'all' }];
  } });
  assert.equal(said(team(['Fast', 500, 'A3', 'A2']), data),
    "Fast A3, A2: A3's cooldown reset, cooldowns cut by 1, fill, Increase SPD, Increase SPD longer, 2 hits (2 of 18)");
});

test('who joins with an A1, in words', () => {
  const said = (slot, others, data) =>
    actsOf(having(1, { crit: true }, team(['Band', 500, slot], ...others.map(name => [name, 100]))), data)[0];
  assert.equal(said('A2', ['Nick']), "Band A2, with everyone's A1: fill, 1 hit (1 of 18)");
  assert.equal(said('A3', ['Hitter']), "Band A3, with everyone else's A1");
  assert.equal(said('A4', ['Nick']), "Band A4, with Nick's A1: fill, 1 hit (1 of 18)");
  assert.equal(said('A4', ['Nick', 'Band']), "Band 1 A4, with Nick's and Band 2's A1: fill, 1 hit (1 of 18)");
  assert.equal(said('A4', ['Nick', 'Hits', 'Band', 'Nick']),
    "Band 1 A4, with Nick 1's, Band 2's and Nick 2's A1: fill, 2 hits (2 of 18)");
  assert.equal(said('A4', ['Hits']), 'Band A4');  // none of them is there
  const alone = dataWith({ Band: ({ forms: [{ skills }] }) => { skills[1].does[0].to = 'self'; } });
  assert.equal(said('A2', ['Nick'], alone), 'Band A2, with its own A1');
  assert.deepEqual(['A2', 'A3', 'A4'].map(slot => actsOf(team(['Band', 500, slot]))[0]),
    ["Band A2, with everyone's A1", 'Band A3', 'Band A4']);
});

test("an ally's Extra Turn follows in the action, and both who acted are framed", () => {
  const usher = (ally, does) => {
    const data = does ? dataWith({ Usher: ({ forms: [{ skills }] }) => { skills[1].does = does; } }) : DATA;
    const given = saying(0, { on: 2 }, { ...team(['Usher', 500, 'A2'], ['Hits', 100], ally), boss: 'Brutal' });
    const row = rowsOf(ticks(data, given)).find(row => row.includes('class="goes"'));
    const framed = row.split('<td').slice(1).flatMap((cell, n) => cell.includes('class="goes"') ? [n - 1] : []);
    return [actsOf(given, data)[0], framed, ...(isOff(row) ? ['in red'] : [])];
  };
  assert.deepEqual(usher(['Hitter', 300, 'A2']),
    ['Usher A2 on Hitter: Extra Turn. Hitter A2: 3 hits (3 of 18)', [0, 2]]);
  assert.deepEqual(usher(['Hitter', 300, 'A2'], [{ do: 'extra', to: 'target' }, { do: 'extra' }]),
    ['Usher A2 on Hitter: Extra Turn. Hitter A2: 3 hits (3 of 18). Usher A1 (A2 on cooldown)', [0, 2], 'in red']);
  assert.deepEqual(usher(['Hitter', 300, 'A2'], [{ do: 'extra' }, { do: 'extra', to: 'target' }]),
    ['Usher A2 on Hitter, A1 (A2 on cooldown): Extra Turn. Hitter A2: 3 hits (3 of 18)', [0, 2], 'in red']);
  // An ally's skill that can't be used is as red as if it had the turn itself.
  assert.deepEqual(usher(['Chief', 300, 'A3']),
    ["Usher A2 on Chief: Extra Turn. Chief A1 (A3 can't be used)", [0, 2], 'in red']);
});

// The tooltip of a skill of the first champion in a team, beside others.
function skillTip(data, name, slot, { form = 0, beside = [], crit = false } = {}) {
  const given = having(0, { crit }, team([name, 300], ...beside.map(other => [other, 300])));
  return PAGE.skillTip(data, given, 0, YABU.skillOf(YABU.member(data, given, 0).forms[form], slot));
}

test("a skill's tooltip", () => {
  assert.equal(skillTip(DATA, 'Hits', 'A3'),
    "Smash\nTurn Meter fill: none\nMAX HP damage: 10% of the target's MAX HP per hit, 3 hits");
  assert.equal(skillTip(DATA, 'Fast', 'A3'),
    'Rush\nTurn Meter fill: 30% to everyone\nMAX HP damage: none\n' +
    'Also: 30% Increase SPD to everyone for 2 turns; an Extra Turn');
  const none = 'Turn Meter fill: none\nMAX HP damage: none', fills = 'Turn Meter fill: 20% to everyone else';
  for (const [data, name, slot, form, tip] of [
    [DATA, 'Hits', 'A1', 0, `Hit\n${none}`],
    [DATA, 'Clock', 'A3', 0, `Wind Back\n${fills}\nMAX HP damage: none\nAlso: resets everyone else's cooldowns`],
    [DATA, 'Cut', 'A2', 0, `Shorten\n${none}\nAlso: cuts everyone else's cooldowns by 2 turns`],
    [DATA, 'Gift', 'A2', 0, 'Present\nTurn Meter fill: 50% to another ally\nMAX HP damage: none\n' +
      'There is nobody else in the team to use it on.'],
    [DATA, 'Late', 'A2', 0, `Nudge\n${none}\nAlso: 15% Increase SPD to everyone for 1 turn`],
    [DATA, 'Twin', 'A2', 0, `Change\n${none}\nAlso: the alt form, with an Extra Turn`],
    [DATA, 'Twin', 'A2', 1, 'Bite\nTurn Meter fill: 15% to itself for each of 3 critical hits\n' +
      "MAX HP damage: 5% of the target's MAX HP per hit, 3 hits\n" +
      "What critical hits bring isn't counted without 100% crit: Bites."],
    [DATA, 'Luck', 'A2', 0, `Gamble\n${none}\nDoes something that can't be worked out, so not counted: Maybe.`],
  ]) assert.equal(skillTip(data, name, slot, { form }), tip);
  assert.ok(skillTip(DATA, 'Gift', 'A2', { beside: ['Hits'] }).endsWith('\nMAX HP damage: none'));
  assert.ok(skillTip(GAME, 'Sydax King-killer', 'A2').includes(
    "MAX HP damage: 3.5% of the target's MAX HP per hit, 2 hits"));  // the two are listed apart
  assert.ok(skillTip(GAME, 'Astralith', 'A1').includes('15% to everyone on a critical hit'));
  const both = dataWith({ Gift: ({ forms: [{ skills }] }) => skills[1].does.push({ do: 'fill', part: 0.15, to: 'self' }) });
  assert.ok(skillTip(both, 'Gift', 'A2').includes('\nTurn Meter fill: 50% to another ally; 15% to itself\n'));
  assert.ok(skillTip(GAME, 'Xiloco the Encrusted', 'A2').includes("cuts an ally's cooldowns by 2 turns"));
});

// A tooltip's lines that begin with some words, without them.
const linesOf = (tip, start) =>
  tip.split('\n').filter(line => line.startsWith(start)).map(line => line.slice(start.length));
// The made-up data with other effects for Chief's A2, each a change of its fill of 30% for everyone.
const mustering = (...changes) => dataWith({ Chief: ({ forms: [{ skills }] }) => {
  const [{ needs, ...fill }] = skills[1].does;
  skills[1].does = changes.map(change => ({ ...fill, ...change }));
} });

test('whom a skill reaches, by its tooltip', () => {
  const fill = (...skill) => linesOf(skillTip(DATA, ...skill), 'Turn Meter fill: ')[0];
  assert.equal(fill('Host', 'A2'), '15% to everyone but that ally');
  assert.equal(fill('Usher', 'A3'), '30% to another ally, or 75% to Hitter');
  const ushering = change => linesOf(skillTip(dataWith({ Usher: ({ forms: [{ skills }] }) => {
    skills[2].does = change(...skills[2].does);
  } }), 'Usher', 'A3'), 'Turn Meter fill: ')[0];
  assert.equal(ushering((others, hitter) => [hitter, others]), '30% to another ally, or 75% to Hitter');
  assert.equal(ushering(others => [others]), '30% to another ally, but not Hitter');
  assert.equal(ushering((others, hitter) => [others, { ...hitter, on: 'Kin' }]),
    '30% to another ally, but not Hitter; 75% to Kin');
  // Each with its own kind.
  const [haste, cut] = [{ do: 'haste', turns: 2, to: 'target' }, { do: 'cut', to: 'target' }];
  const [others, hitter] = [{ notOn: 'Hitter' }, { on: 'Hitter' }];
  const kinds = dataWith({ Usher: ({ forms: [{ skills }] }) => { skills[2].does = [
    { ...haste, percent: 15, ...others }, { ...cut, turns: 1, ...others },
    { ...haste, percent: 30, ...hitter }, { ...cut, turns: null, ...hitter },
  ]; } });
  assert.equal(linesOf(skillTip(kinds, 'Usher', 'A3'), 'Also: ')[0],
    '15% Increase SPD to another ally for 2 turns, or 30% Increase SPD to Hitter for 2 turns; ' +
    "cuts another ally's cooldowns by 1 turn, or resets Hitter's cooldowns");
  // The first number is that of this team.
  const feast = beside => fill('Host', 'A3', { beside }), parts = '(12.5%, and 5% for each champion in the team)';
  assert.deepEqual([feast([]), feast(['Hits', 'Hits'])], [`17.5% to itself ${parts}`, `27.5% to itself ${parts}`]);

  const also = (data, ...skill) => linesOf(skillTip(data, ...skill), 'Also: ')[0];
  for (const [name, slot, says] of [
    ['Long', 'A2', '1 more turn of Increase SPD for everyone'],
    ['Long', 'A4', 'its Increase SPD for everyone else, with the turns left'],
    ['Nimble', 'A2', "cuts its A3's cooldown by 1 turn"],
    ['Usher', 'A2', 'an Extra Turn for another ally'],
    ['Band', 'A2', 'everyone attacks with their A1'],
    ['Band', 'A3', 'everyone else attacks with their A1'],
    ['Band', 'A4', 'Nick and another Band attack with their A1, if in the team'],
  ]) assert.equal(also(DATA, name, slot), says);
  const banding = to => dataWith({ Band: ({ forms: [{ skills }] }) => { skills[1].does[0].to = to; } });
  assert.deepEqual(['self', ['Nick'], ['Hits', 'Nick', 'Shy']].map(to => also(banding(to), 'Band', 'A2')),
    ['attacks with its A1', 'Nick attacks with their A1, if in the team',
      'Hits, Nick and Shy attack with their A1, if in the team']);
});

test('what a skill does only with others in the team, by its tooltip, whether they are there or not', () => {
  const says = (data, ...beside) => {
    const tip = skillTip(data, 'Chief', 'A2', { beside });
    return [...linesOf(tip, 'Turn Meter fill: '), ...linesOf(tip, 'Only with ')];
  };
  assert.deepEqual(says(DATA, 'Hitter', 'Hitter'), ['30% to everyone, with 2 others of Hitter in the team']);
  assert.deepEqual(says(DATA, 'Hitter'), ['none', '2 others of Hitter in the team: 30% Turn Meter fill to everyone']);
  for (const [needs, whom] of [
    [{ allies: 1, faction: 'Dwarves' }, 'another of the Dwarves'],
    [{ allies: 2, faction: 'OgrynTribes' }, '2 others of the Ogryn Tribes'],
    [{ allies: 1, faction: 'Samurai' }, 'another of the Shadowkin'],
    [{ allies: 1, names: ['Kin'] }, 'Kin'],
    [{ allies: 1, names: ['Hitter', 'Chief', 'Kin'] }, 'Hitter, Kin or another Chief'],
  ]) assert.deepEqual(says(mustering({ needs })), ['none', `${whom} in the team: 30% Turn Meter fill to everyone`]);

  // Each on a line of its own, and what stays where it is.
  const [kin, nick] = ['Kin', 'Nick'].map(name => ({ needs: { allies: 1, names: [name] } }));
  assert.deepEqual(says(mustering(kin, { part: 0.1 }, nick, { do: 'cut', turns: 1, ...nick }), 'Kin'), [
    '30% to everyone, with Kin in the team; 10% to everyone',
    'Nick in the team: 30% Turn Meter fill to everyone', "Nick in the team: cuts everyone's cooldowns by 1 turn"]);
  const hits = mustering({ do: 'hits', count: 2 }, { do: 'hits', count: 1 }, { do: 'hits', count: 1, ...kin });
  assert.deepEqual(linesOf(skillTip(hits, 'Chief', 'A2', { beside: ['Kin'] }), 'MAX HP damage: '),
    ["30% of the target's MAX HP per hit, 3 hits; 30% of the target's MAX HP per hit, 1 hit, with Kin in the team"]);
});

test('what a skill does only without some others, by its tooltip: those in the team are named', () => {
  const says = (name, slot, ...beside) => skillTip(DATA, name, slot, { beside }).split('\n').slice(1);
  const none = ['Turn Meter fill: none', 'MAX HP damage: none'];
  assert.deepEqual(says('Shy', 'A2'), ['Turn Meter fill: 20% to itself', 'MAX HP damage: none']);
  assert.deepEqual(says('Shy', 'A2', 'Hits', 'Hitter'), [...none, 'Not beside Hitter: 20% Turn Meter fill to itself']);
  // What comes the first time alone hangs on a debuff, and that is said whether it comes here or not. The debuff is taken to
  // land only where it comes.
  const debuff = 'who can place the same debuff: 20% Turn Meter fill to itself', only = 'Only as it places a debuff: Brands.';
  assert.deepEqual(says('Shy', 'A3'), ['Turn Meter fill: 20% to itself, the first time', 'MAX HP damage: none',
    'Only as it places a debuff, which is taken to land: Brands.']);
  assert.deepEqual(says('Shy', 'A3', 'Nick'), [...none, `Not beside Nick, ${debuff}`, only]);
  assert.deepEqual(says('Shy', 'A3', 'Nick', 'Hits', 'Shy', 'Nick'),
    [...none, `Not beside Nick 1, Shy 2 and Nick 2, ${debuff}`, only]);

  // One that needs some and is spoiled by others says whom it needs either way.
  const both = mustering({ needs: { allies: 1, names: ['Kin'] }, unless: { allies: 2, names: ['Nick'] } });
  const left = (...beside) => skillTip(both, 'Chief', 'A2', { beside }).split('\n').slice(3);
  assert.deepEqual(left('Kin', 'Nick'), []);
  assert.deepEqual(left('Nick'), ['Only with Kin in the team: 30% Turn Meter fill to everyone']);
  assert.deepEqual(left('Kin', 'Nick', 'Nick'),
    ['Not beside Nick 1 and Nick 2: 30% Turn Meter fill to everyone, with Kin in the team']);
});

test("why something of a skill isn't counted, by its tooltip, with the game's text", () => {
  const last = (data, name, slot, ...beside) => skillTip(data, name, slot, { beside }).split('\n').slice(3);
  assert.deepEqual(last(DATA, 'Chief', 'A3'), ["Can't be used before the boss's first turn: Revives an ally."]);
  const pact = 'Only there with another of the Dwarves in the team';
  const missing = "Can't be used in this team, only with another of the Dwarves in it";
  assert.deepEqual(last(DATA, 'Chief', 'A4'), ['Also: an Extra Turn', `${missing}: With a Dwarf.`]);
  assert.deepEqual(last(DATA, 'Chief', 'A4', 'Kin'), ['Also: an Extra Turn', `${pact}: With a Dwarf.`]);
  assert.deepEqual(last(DATA, 'Dice', 'A1'),
    ['Down to luck, a chance of 20% with all skill books, so not counted: Maybe an Extra Turn.']);
  assert.deepEqual(last(DATA, 'Dice', 'A2'), ['Some of it is left out on purpose: Fills a random ally too.']);

  // What comes for critical hits is counted with 100% crit, and only what comes in this team is missed without it.
  const nick = (data, crit, ...beside) => skillTip(data, 'Nick', 'A1', { beside, crit }).split('\n').slice(3);
  const crits = "What critical hits bring isn't counted without 100% crit: Nicks.";
  assert.deepEqual([nick(DATA, true), nick(DATA, false)], [[], [crits]]);
  const alone = dataWith({ Nick: ({ forms: [{ skills }] }) => {
    skills[0].does[1].unless = { allies: 1, names: ['Kin'] };
  } });
  assert.deepEqual([nick(alone, false, 'Hits'), nick(alone, false, 'Kin')],
    [[crits], ['Not beside Kin: 10% Turn Meter fill to itself on a critical hit']]);

  const marked = change => dataWith({ Chief: ({ forms: [{ skills }] }) => { change(skills[3]); } });
  const textless = marked(skill => { delete skill.text; });
  const named = marked(skill => { skill.needs = { allies: 1, names: ['Kin'] }; });
  assert.deepEqual([[], ['Kin']].map(others => last(textless, 'Chief', 'A4', ...others).at(-1)), [missing, pact]);
  assert.equal(last(named, 'Chief', 'A4').at(-1), "Can't be used in this team, only with Kin in it: With a Dwarf.");
  // With two marks the text stands once, and what can't be used has nothing more to say.
  const lucky = marked(skill => { skill.luck = 0.5; });
  assert.deepEqual(last(lucky, 'Chief', 'A4', 'Kin').slice(1),
    [pact, 'Down to luck, a chance of 50% with all skill books, so not counted: With a Dwarf.']);
  assert.deepEqual(last(lucky, 'Chief', 'A4').slice(1), [`${missing}: With a Dwarf.`]);
  const branding = dataWith({ Shy: ({ forms: [{ skills }] }) => { skills[2].partly = true; } });
  assert.deepEqual(last(branding, 'Shy', 'A3'),
    ['Some of it is left out on purpose', 'Only as it places a debuff, which is taken to land: Brands.']);
});

// The lines that begin with some words in the tooltip over the first champion's column of ticks.
const headLines = (start, data, ...champions) => linesOf(tips(rowsOf(ticks(data, team(...champions)))[0])[1], start);

test('what a passive does that is counted, over its champion\'s column of ticks', () => {
  const said = (data, ...champions) => headLines('Counted: ', data, ...champions);
  // Glad's passive, or another in its place.
  const glad = (passive, ...beside) => said(dataWith({ Glad: ({ forms: [form] }) => { form.passives = [passive]; } }),
    ['Glad', 300], ...beside.map(name => [name, 300]));
  assert.deepEqual(said(DATA, ['Glad', 300]), ['15% Turn Meter fill to everyone at the end of each of its turns']);
  assert.deepEqual(glad({ at: 'turn end', part: 0.001, to: 'self' }),
    ['0.1% Turn Meter fill to itself at the end of each of its turns']);
  assert.deepEqual(said(DATA, ['Taker', 300]), ['Turn Meter fills this champion receives are 50% stronger']);
  assert.deepEqual(glad({ boosts: 'team', part: 0.2, faction: 'Samurai' }),
    ['Turn Meter fills each Shadowkin champion receives are 20% stronger']);

  // With somebody it needs, it is there with them alone. Two of one champion boost the team once.
  const boost = { boosts: 'team', part: 0.2, needs: { allies: 1, faction: 'Dwarves' } };
  const stronger = 'Turn Meter fills each champion receives are 20% stronger, with another of the Dwarves in the team';
  assert.deepEqual([glad(boost, 'Hits'), glad(boost, 'Kin')], [[], [stronger]]);
  assert.deepEqual(glad(boost, 'Kin', 'Glad'), [`${stronger}, but not twice with another Glad`]);
  assert.deepEqual(said(DATA, ['Glad', 300], ['Glad', 300]), said(DATA, ['Glad', 300]));  // each of the two fills

  // An alt form's only where the champion morphs, and before what is left out.
  const twin = dataWith({ Twin: ({ forms: [, { passives }] }) => {
    passives.push({ partly: 'Howl [P]', text: 'Might.' }, { boosts: 'received', part: 0.1 });
  } });
  const lines = (...slots) => tips(rowsOf(ticks(twin, team(['Twin', 300, ...slots])))[0])[1].split('\n').slice(1);
  assert.deepEqual([lines(), lines('Morph')], [[],
    ['Counted: Turn Meter fills this champion receives are 10% stronger', 'Some of Howl [P] is left out on purpose: Might.']]);
});

test('what a passive does that is left out on purpose, over its champion\'s column of ticks', () => {
  const said = (data, ...champions) => headLines('Some of ', data, ...champions);
  assert.deepEqual(said(DATA, ['Dice', 300]), ['Habit [P] is left out on purpose: Fills a random ally.']);
  assert.deepEqual(said(DATA, ['Hits', 300], ['Dice', 300]), []);

  const lucky = dataWith({ Dice: ({ forms: [{ passives }] }) => {
    Object.assign(passives[1], { luck: 0.25, needs: { allies: 1, names: ['Kin'] } });
  } });
  assert.deepEqual(said(lucky, ['Dice', 300], ['Kin', 300]),
    ['Habit [P] is left out on purpose, by a chance of 25%: Fills a random ally.']);
  assert.deepEqual(said(lucky, ['Dice', 300]), []);

  const twin = dataWith({ Twin: ({ forms }) => forms.forEach(({ passives }, n) => {
    passives.push({ partly: `Howl ${n + 1} [P]`, text: 'Might.' });
  }) });
  const howls = [1, 2].map(n => `Howl ${n} [P] is left out on purpose: Might.`);
  assert.deepEqual([said(twin, ['Twin', 300]), said(twin, ['Twin', 300, 'Morph'])], [howls.slice(0, 1), howls]);
});

test('every column says what it is', () => {
  for (const html of [PAGE.teamHtml(DATA, T), ticks(DATA, T)]) {
    const heads = html.match(/<th\b[^>]*>/g);
    assert.ok(heads.length >= 9 && heads.every(head => /data-tip="[^"]{20,}"/.test(head)));
  }
  assert.match(tips(PAGE.teamHtml(DATA, T))[0], /or type any other name and press Enter\./);
  assert.ok(tips(PAGE.teamHtml(DATA, T)).some(tip => tip.includes('without their fraction')));
  // How a click numbers, what the numbers do, what the flag does, and what Morph does.
  assert.deepEqual(tips(rowsOf(PAGE.teamHtml(DATA, T))[0]).at(-1).split('\n').map(line => line.split(/[ ,]/)[0]),
    ['Click', 'On', 'Point', 'Morph']);
  assert.equal(tips(rowsOf(ticks(DATA, T))[0]).at(-1),
    'Who acts on that tick, with which skill, on whom where it is for one ally, with whose A1 where others attack ' +
    'too, and what it does: Turn Meter fills, Increase SPD, cooldowns cut or reset, Extra Turns for an ally, and HP% hits ' +
    "with their count so far. What a passive fills at the end of a turn is told at the head of its champion's column instead.");
  assert.ok(tips(PAGE.fightHtml(DATA, T)).some(tip => tip.includes('Commanding Presence does the same')));
  assert.equal(tips(PAGE.fightHtml(DATA, T))[0],
    "The boss's speed is fixed by the difficulty. Decrease SPD doesn't work on it.");
  assert.equal(tips(rowsOf(PAGE.teamHtml(DATA, T))[0]).at(-2), 'Every hit of this champion is critical, so what its ' +
    'skills do for each critical hit is counted. Unchecked, it is only named below as not counted.');
});

test('every control says what it is', () => {
  const twin = having(5, { name: 'Twin', speed2: 300, ...numbered('Twin', 'Morph') });
  const whole = saying(4, { on: 0 }, having(4, { name: 'Gift', ...numbered('Gift', 'A2') }, twin));
  const html = PAGE.teamHtml(DATA, whole), names = PAGE.labels(DATA, whole);
  const controls = html.match(/<(input|select|button)\b[^>]*>/g);
  assert.ok(controls.length > 50);
  for (const control of controls) assert.match(control, /(aria-label|data-tip)="[^"]+"/);
  for (const control of PAGE.fightHtml(DATA, whole).match(/<label\b[^>]*>/g)) assert.match(control, /data-tip="[^"]+"/);

  // A row's go by the name that the verdict and the ticks have for its champion, but for the field that holds the name.
  rowsOf(html).slice(1).forEach((row, i) => {
    const [field, ...others] = [...row.matchAll(/aria-label="([^"]*)"/g)].map(([, label]) => label);
    assert.equal(field, `Champion ${i + 1}`);
    const [flags, rest] = [true, false].map(is => others.filter(label => label.includes(' starts with ') === is));
    assert.ok(rest.length >= 8 && rest.every(label => label.startsWith(`${names[i]}: `)), `${rest}`);
    const slots = whole.champions[i].morphs ? [] : YABU.champion(DATA, whole.champions[i].name).forms[0].skills.map(s => s.slot);
    assert.deepEqual(flags, slots.map(slot => `${names[i]} starts with ${slot}`));
  });
});

test("the team's table", () => {
  const html = PAGE.teamHtml(DATA, T), [head, ...rows] = rowsOf(html);
  assert.deepEqual([rows.length, count(head, '<th')], [6, 9]);
  for (const row of rows) assert.equal(count(row, '<td'), 9);
  assert.ok(rows[1].includes('value="330"') && text(rows[1]).includes('355.4'));
  assert.equal(count(rows[0], 'aria-pressed="true"'), 2);
  assert.equal(count(rows[4], 'aria-pressed="true"'), 1);
  assert.equal(count(html, 'data-do="speed2"') + count(html, 'data-do="morph"') + count(html, 'data-do="on"'), 0);
  for (const row of rows) assert.equal(count(row, `<img src="${DATA.images.invigorated}"`), 2);

  const both = having(0, { name: 'Twin', speed2: 320, ...numbered('Twin') });
  const [, twin] = rowsOf(PAGE.teamHtml(DATA, both));
  assert.ok(twin.includes('data-do="speed2"') && twin.includes('value="320"') && twin.includes('>Morph</button>'));
  const same = team(['Arne the White', 300]);
  assert.ok(!PAGE.teamHtml(GAME, same).includes('data-do="speed2"'));
});

test("page.css has a width for each column of the team's table but the last, which takes the rest", () => {
  const css = source('page.css'), columns = count(rowsOf(PAGE.teamHtml(DATA, T))[0], '<th');
  const places = [...css.matchAll(/^#team th:nth-child\((\d+)\) \{ width: [\d.]+rem; \}/gm)].map(([, place]) => Number(place));
  assert.deepEqual(places, Array.from({ length: columns - 1 }, (_, n) => n + 1));
  assert.match(css, /^table \{[^}]*\btable-layout: fixed;/m);  // or what a column holds could widen it
});

test('page.css has all colours for the light look, and those that differ for the dark one, which is for the screen alone', () => {
  const css = source('page.css');
  const [lists, light, dark] = css.match(/^:root \{(.*?)^\}\n@media screen \{\n  :root\[data-look=dark\] \{(.*?)^  \}\n\}/ms);
  const rest = css.replace(lists, ''), namesBy = (pattern, text) => [...text.matchAll(pattern)].map(([, name]) => name);
  // The rest has a few names of its own, for sizes.
  const [inLight, inDark, inRest] = [light, dark, rest].map(text => namesBy(/(--[\w-]+):/g, text));
  const said = [...inLight, ...inRest], used = namesBy(/var\((--[\w-]+)/g, css);
  assert.ok(used.length > 40 && inDark.length > 5);
  for (const names of [said, inDark]) assert.deepEqual(names.filter((name, n) => names.indexOf(name) < n), []);
  assert.deepEqual([used.filter(name => !said.includes(name)), said.filter(name => !used.includes(name))], [[], []]);
  assert.deepEqual(inDark.filter(name => !inLight.includes(name)), []);

  // What the browser draws goes with them: scrollbars, menus. Not every browser knows light-dark(), and the system's setting
  // reaches the page by look.js alone, or the switch couldn't overrule it.
  assert.deepEqual([light, dark, rest].map(text => namesBy(/color-scheme: ([^;]*)/g, text)), [['light'], ['dark'], []]);
  assert.doesNotMatch(css, /light-dark\(|prefers-color-scheme/);
});

const isA = selector => element => element.matches(selector);

// How the skills of a champion stand on the page, in their order: the slot of each, its number, and what it is by its looks. It
// is "stuck" where a click gives it no number, and "flagless" where none gives it the flag.
function skillsOn(page, i = 0) {
  return page.part(`skills-${i}`).all(isA('span.skill')).map(skill => {
    const [number, flag] = skill.childNodes.toReversed(), [, ...looks] = skill.getAttribute('class').split(' ');
    const is = (element, name) => element?.getAttribute(name) === 'true';
    // A screen reader is told the same.
    assert.deepEqual([is(number, 'aria-pressed'), is(flag, 'aria-pressed')], [looks.includes('lit'), looks.includes('first')]);
    return [...number.childNodes.map(node => node.textContent), ...looks,
      is(number, 'aria-disabled') && 'stuck', is(flag, 'aria-disabled') && 'flagless'].filter(Boolean).join(' ');
  });
}

test("a champion's skills: which have a number, and which the flag", () => {
  const drawn = (slots, starts) =>
    skillsOn(opened(DATA, { hash: linkTo(saying(0, starts && { starts }, team(['Long', 300, ...slots]))) }));
  assert.deepEqual(drawn([]), ['A1', 'A2', 'A3', 'A4']);
  assert.deepEqual(drawn(['A3', 'A2'], 'A4'), ['A1', 'A2 2 lit', 'A3 1 lit', 'A4 first']);
  assert.deepEqual(drawn(['A3', 'A2'], 'A2'), ['A1', 'A2 2 lit first', 'A3 1 lit', 'A4']);
  assert.deepEqual(drawn(['A4'], 'A1'), ['A1 first', 'A2', 'A3', 'A4 1 lit']);

  // The number is said too. The A1 has none to click for, but its tooltip by the keyboard as well.
  const page = opened(DATA, { hash: linkTo(team(['Long', 300, 'A3'])) });
  assert.deepEqual(['A2', 'A3'].map(slot => page.find('number', 0, { slot }).getAttribute('aria-label')),
    ['Long: A2', 'Long: A3, number 1']);
  assert.equal(page.find('number', 0, { slot: 'A1' }), null);
  page.document.focus(page.find('flag', 0, { slot: 'A1' }));
  page.tab();
  assert.deepEqual([inUse(page).nodeName, inUse(page).textContent, tipOf(page).split('\n')[0]], ['SPAN', 'A1', 'Hit']);
});

test('a champion with an alt form has a Morph, which shows the skills of the form it is for, always in one place', () => {
  const page = opened(DATA, { hash: linkTo(saying(0, { starts: 'A3' }, team(['Twin', 300, 'A3'], ['Hits', 300]))) });
  const morph = page.find('morph', 0), cell = page.part('skills-0');
  const now = () => [skillsOn(page), cell.all(isA('button.flag')).length, morph.getAttribute('aria-pressed'),
    cell.firstChild.getAttribute('aria-label')];
  const base = [['A1', 'A3 1 lit first'], 2, 'false', 'Twin: skills'];
  assert.deepEqual(now(), base);
  page.click(morph);
  assert.deepEqual(now(), [['A1', 'A2'], 0, 'true', 'Twin: skills of the alt form']);
  // Without a flag the name is all there is of a skill, so a click or the mouse anywhere on it finds the name.
  assert.deepEqual(cell.all(isA('span.skill')).map(skill => skill.childNodes.map(node => node.getAttribute('class'))),
    [['number'], ['number']]);
  assert.equal(inUse(page), morph);
  page.click(page.find('number', 0, { slot: 'A2' }));
  page.click(morph);
  assert.deepEqual(now(), base);
  assert.deepEqual(ordersOf(page.kept().champions[0]), [['A3'], ['A2']]);
  assert.ok(!page.find('morph', 1));

  // Where one form has fewer skills than the other, there is room for as many.
  for (const { name, forms } of GAME.champions.filter(({ forms }) => forms.length > 1)) {
    const rooms = [[], ['Morph']].map(slots => {
      const html = PAGE.teamHtml(GAME, team([name, 300, ...slots]));
      return count(html, '<span class="skill') + count(html, '<span class="gap"');
    });
    assert.deepEqual(rooms, Array(2).fill(Math.max(...forms.map(({ skills }) => skills.length - 1))), name);
  }
});

test('what a click on a flag or a Morph does, by its tooltip', () => {
  const tipsOf = (page, ...finds) => finds.map(([what, slot]) => page.find(what, 0, { slot }).getAttribute('data-tip'));
  const page = opened(DATA, { hash: linkTo(saying(0, { starts: 'A3' }, team(['Twin', 300]))) });
  assert.deepEqual(tipsOf(page, ['flag', 'A1'], ['flag', 'A3']), ['Click to start with A1, on its first turn.',
    'Starts with A3, on its first turn. After that, the numbers decide.']);
  const change = 'Change\nTurn Meter fill: none\nMAX HP damage: none\nAlso: the alt form, with an Extra Turn';
  const morph = () => tipsOf(page, ['morph'])[0].split('\n\n');
  assert.deepEqual(morph(), ["Click to morph on its first turn. Its skills here are then the alt form's.", change]);
  page.click(page.find('morph', 0));
  assert.deepEqual(morph(),
    ["Click to stay in the base form. Now it morphs on its first turn, and its skills here are the alt form's.", change]);

  // The flag of a skill that can't be used says why, like the skill.
  const chief = opened(DATA, { hash: linkTo(saying(0, { starts: 'A4' }, team(['Chief', 300]))) });
  for (const slot of ['A3', 'A4']) {
    const [flag, skill] = tipsOf(chief, ['flag', slot], ['number', slot]);
    assert.ok(flag === skill && /\nCan't be used/.test(flag), slot);
  }
});

test('two speeds stand side by side, and tooltips say which form each is for', () => {
  const twin = having(1, { name: 'Twin', speed: 330, speed2: 320, ...numbered('Twin') }, { ...T, presence: 0 });
  // The fields for a speed in a champion's row, with what else stands there, and the speeds with the aura.
  const [first, second] = rowsOf(PAGE.teamHtml(DATA, twin)).slice(2).map(row => {
    const [, speeds, aura] = row.split('<td').slice(1);
    const fields = [...speeds.matchAll(/<input data-do="(\w+)"[^>]*aria-label="([^"]*)"[^>]*value="(\d+)"/g)];
    return [fields.map(field => field.slice(1)), text(`<td${speeds}`), tips(speeds), text(`<td${aura}`), tips(aura)];
  });
  assert.deepEqual(first, [
    [['speed', 'Twin: speed', '330'], ['speed2', 'Twin: speed in the alt form', '320']], '',
    ['Speed in the base form, as the game lists it.',
      'Speed in the alt form, as the game lists it. It moves with the first.'],
    '349.0 / 337.1', ['349.0 in the base form, 337.1 in the alt form.'],  // 19% of 100, and of 90
  ]);
  assert.deepEqual(second, [[['speed', 'Hits 1: speed', '327']], '', [], '345.8', []]);
  const [head] = rowsOf(ticks(DATA, twin));
  assert.ok(tips(head)[2].includes(' In the alt form: 320, 337.1 with the aura.'));
});

test('a skill for one ally that has a number or the flag has a menu of whom', () => {
  const giver = (...slots) => team(['Gift', 300, ...slots], ['Hits', 300], ['Hits', 300]);
  // Where the menu is, whom it offers, and who is chosen.
  const menuOf = (data, given) => {
    const cell = opened(data, { hash: linkTo(given) }).part('skills-0'), [menu] = cell.all(isA('select'));
    return menu && [cell.childNodes.at(-1) === menu, menu.childNodes.map(option => option.textContent), menu.value];
  };
  assert.deepEqual(menuOf(DATA, saying(0, { on: 2 }, giver('A2'))), [true, ['Hits 1', 'Hits 2'], '2']);
  assert.deepEqual(menuOf(DATA, saying(0, { starts: 'A2', on: 1 }, giver())), [true, ['Hits 1', 'Hits 2'], '1']);
  assert.equal(menuOf(DATA, saying(0, { starts: 'A1' }, giver())), undefined);

  // It is that of the form that shows.
  const data = dataWith({ Twin: ({ forms: [{ skills: [, , rest] }] }) => { rest.aim = 'ally'; } });
  const twin = (...slots) => saying(0, { starts: 'A3', on: 0 }, team(['Twin', 300, ...slots]));
  assert.deepEqual([menuOf(data, twin()), menuOf(data, twin('Morph', 'A2'))], [[true, ['Twin'], '0'], undefined]);

  // Where both forms have one, each has its own choice.
  const skills = [{ order: ['A3'], on: 1 }, { order: ['A2'], on: 2 }];
  const chosen = morphs => {
    const both = having(0, { skills, morphs }, team(['Twin', 300], ['Hits', 300], ['Hits', 300]));
    const menu = opened(FOR_ONE_EACH, { hash: linkTo(both) }).find('on', 0);
    return [menu.value, menu.getAttribute('data-tip')];
  };
  assert.deepEqual([false, true].map(chosen),
    [['1', 'Whom A3 is used on: Hits 1.'], ['2', 'Whom A2 is used on: Hits 2.']]);
});

test('the tooltip of a menu of whom says which skill it is for, and who is chosen, also as that changes under it', () => {
  const giver = saying(0, { starts: 'A2', on: 1 }, team(['Gift', 300], ['Hits', 300], ['Hits', 300]));
  const page = opened(DATA, { hash: linkTo(giver) });
  page.click(page.find('on', 0));
  assert.equal(tipOf(page), 'Whom A2 is used on: Hits 1.');
  page.fill('2');
  assert.equal(tipOf(page), 'Whom A2 is used on: Hits 2.');
});

test('a skill that cannot be used is grey, and a click only takes from it what it has', () => {
  const page = opened(DATA, { hash: linkTo(team(['Chief', 300], ['Kin', 300])) });
  const click = (what, slot) => {
    page.click(page.find(what, 0, { slot }));
    assert.equal(inUse(page), page.find(what, 0, { slot }));  // it keeps the focus, whatever becomes of it
    return [skillsOn(page).slice(2), page.kept()?.champions[0].skills[0]];
  };
  const [never, dead] = ['A3', 'A4'].map(slot => `${slot} out stuck flagless`);
  assert.deepEqual(skillsOn(page), ['A1', 'A2', never, 'A4']);
  for (const what of ['number', 'flag']) assert.deepEqual(click(what, 'A3'), [[never, 'A4'], undefined]);
  assert.deepEqual(click('number', 'A4'), [[never, 'A4 1 lit'], { order: ['A4'] }]);
  assert.deepEqual(click('flag', 'A4'), [[never, 'A4 1 lit first'], { order: ['A4'], starts: 'A4' }]);
  page.click(page.find('name', 1));
  page.type('hitter');
  page.enter();
  assert.deepEqual(skillsOn(page)[3], 'A4 1 lit first out');
  assert.deepEqual(click('number', 'A4'), [[never, 'A4 first out stuck'], { order: [], starts: 'A4' }]);
  for (const time of ['cleared', 'and dead']) assert.deepEqual(click('flag', 'A4'), [[never, dead], { order: [] }], time);
  // Without anybody else a skill for another ally has nobody to go to.
  assert.deepEqual(skillsOn(opened(DATA, { hash: linkTo(team(['Gift', 300])) })), ['A1', 'A2 out stuck flagless']);
});

test('only a skill with a number or the flag that can be used has a dot for what is down to luck', () => {
  const page = opened(DATA, { hash: linkTo(team(['Dice', 300])) });
  assert.deepEqual(skillsOn(page), ['A1', 'A2']);
  page.click(page.find('flag', 0, { slot: 'A1' }));
  page.click(page.find('number', 0, { slot: 'A2' }));
  assert.deepEqual(skillsOn(page), ['A1 first luck', 'A2 1 lit']);

  const data = dataWith({ Chief: ({ forms: [{ skills }] }) => { skills[3].luck = 0.5; } });
  const pact = other => skillsOn(opened(data, { hash: linkTo(team(['Chief', 300, 'A4'], [other, 300])) }))[3];
  assert.deepEqual([pact('Kin'), pact('Hits')], ['A4 1 lit luck', 'A4 1 lit out flagless']);
});

test('whose aura can lead, and what it comes to', () => {
  const fight = (given, data = DATA) => {
    const html = PAGE.fightHtml(data, given);
    return [text(html.match(/<select data-do="leader".*?<\/select>/)[0].replace(/<\/option>/g, '|')), text(html)];
  };
  const [leaders, whole] = fight(T);
  assert.equal(leaders, 'Fast 19%|none|');
  assert.ok(whole.includes("= 25.65% of each champion's base speed") && whole.includes('340 speed'));
  assert.ok(!fight({ ...T, leader: null })[1].includes('='));

  const mage = { ...team(['Mage', 300], ['Lead', 300]), leader: 0, presence: 5 };
  assert.equal(fight(mage)[0], 'Mage 15% (Magic)|Lead 20%|none|');
  assert.ok(fight(mage)[1].includes("= 17.25% of each Magic champion's base speed"));
  const faction = 'OgrynTribes';
  const flat = dataWith({ Mage: mage => Object.assign(mage, { faction, aura: { flat: 30, faction } }) });
  assert.equal(fight(mage, flat)[0], 'Mage +30 (Ogryn Tribes)|Lead 20%|none|');
  assert.ok(fight(mage, flat)[1].includes('= 34.5 speed for each Ogryn Tribes champion'));
  const samurai = { faction: 'Samurai', aura: { part: 0.2, faction: 'Samurai' } };
  const kin = dataWith({ Mage: mage => Object.assign(mage, samurai) });
  assert.equal(fight(mage, kin)[0], 'Mage 20% (Shadowkin)|Lead 20%|none|');
  assert.ok(fight(mage, kin)[1].includes("of each Shadowkin champion's base speed"));
});

test('the champions to pick from', () => {
  const [groups, everyone] = PAGE.listsHtml(GAME).split('<datalist').slice(1);
  assert.ok(groups.includes('id="groups"') && everyone.includes('id="everyone"'));
  assert.equal(count(groups, '<option'), GAME.champions.flatMap(champion => champion.groups).length);
  assert.equal(count(everyone, '<option'), GAME.champions.length);
  assert.ok(groups.indexOf('value="Arbiter"') < groups.indexOf('value="Gnut"'));
  assert.ok(groups.indexOf('value="Gnut"') < groups.lastIndexOf('value="Prince Kymar"'));
  assert.ok(plain(everyone).includes('value="Ash’nar Dragonsoul" label="Ash\'nar Dragonsoul"'));  // to type it plainly
});

test("a list's label says what the champion is there for, and in Firefox, which shows nothing else, its name too", () => {
  const chrome = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
  const firefox = 'Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0';
  const inGroups = [['fills', 'fills Turn Meters'], ['hits', 'HP% hits'], ['cooldowns', 'cuts cooldowns']]
    .flatMap(([group, says]) => GAME.champions.filter(({ groups }) => groups.includes(group)).map(({ name }) => [name, says]));
  for (const [agent, label] of [[chrome, (name, says) => says], [firefox, (name, says) => `${name}: ${says}`]]) {
    const { childNodes: options } = opened(GAME, { agent }).part('groups');
    assert.deepEqual(options.map(option => [option.value, option.getAttribute('label')]),
      inGroups.map(([name, says]) => [name, label(name, says)]));
  }
});

test('names and texts come out escaped, wherever they stand', () => {
  const [name, line] = ['<b>&"\'', '"><i>'];
  const data = dataWith({
    Luck: luck => {
      Object.assign(luck, { name, short: name, aura: { part: 0.2, faction: line }, faction: line, groups: ['hits'] });
      Object.assign(luck.forms[0].passives[0], { unsure: line, text: line });
      luck.forms[0].passives.push({ partly: line, text: line }, { unsure: `${line} [P]`, text: line, luck: 0.5 });
      const other = { allies: 1, names: [name] };
      Object.assign(luck.forms[0].skills[1], { slot: line, name: line, text: line, needs: other, does: [
        { do: 'hits', count: 18, part: 0.1 }, { do: 'join', to: [name] },
        { do: 'cut', turns: 1, to: 'self', skill: line }, { do: 'extra', needs: { allies: 1, faction: line } },
        { do: 'extra', unless: other }] });
    },
  });
  // Against a boss that goes first the verdict names who falls short. Against a slow one there are actions, and a
  // champion at the edge of what works is named under the verdict.
  const against = (boss, leader, ...speeds) => {
    const given = { ...team([name, speeds[0], line], [name, speeds[1]]), leader, boss };
    return [PAGE.teamHtml, PAGE.fightHtml, verdict, ticks].map(draw => draw(data, given));
  };
  const escaped = '&lt;b&gt;&amp;&quot;&#39;', slot = '&quot;&gt;&lt;i&gt;';
  const [first, slow] = ['Brutal', 'Easy'].map(boss => against(boss, 0, 300, 301)), edge = against('Easy', null, 11, 1);
  assert.ok(first[2].includes(`(${escaped} 1 lands 0 of 36)`));
  assert.ok(edge[2].includes(`At the edge of what works: ${escaped} 1.`));
  assert.ok(slow[3].includes(
    `${escaped} 1 ${slot}, with ${escaped} 2&#39;s A1, A1 (${slot} on cooldown): ${slot}&#39;s cooldown cut by 1, 18 hits`));
  for (const html of [...first, ...slow, ...edge, PAGE.listsHtml(data), PAGE.presetsHtml({ [name]: T }, name)]) {
    assert.ok(html.includes(escaped));
    assert.ok(!html.includes('<i>') && !html.includes(name));
  }
});

// The team that comes of a team put in a link.
const relayed = (data, given) => PAGE.decode(data, PAGE.encode(given)).team;

test('a team in a link, there and back', () => {
  assert.deepEqual(relayed(DATA, T), T);
  assert.match(PAGE.encode(T), /^1[\w-]+$/);
  const data = dataWith({ Twin: twin => { twin.name = 'Ash’nar'; } });
  const twin = saying(1, { starts: 'A1' },
    having(1, { name: 'Ash’nar', speed2: 300, ...numbered('Twin', 'A3', 'Morph', 'A2') }));
  assert.deepEqual(relayed(data, twin), twin);
  for (const given of [gift(3), saying(1, { starts: 'A2', on: 3 }, having(1, { name: 'Gift', ...numbered('Gift') }))]) {
    assert.deepEqual(relayed(DATA, given), given);
  }
});

test('a link that cannot be read gives nothing, and one whose team cannot be played the reason', () => {
  const link = PAGE.encode(T);
  for (const bad of ['', '1', '1%%%', '1é', link.slice(0, -9), link.slice(0, 40), link.slice(1), '2' + link.slice(1),
    ...[null, 7, 'T', [T]].map(PAGE.encode), '1' + Buffer.from('"\xff"', 'latin1').toString('base64url')]) {
    assert.deepEqual(PAGE.decode(DATA, bad), {}, bad);
  }
  for (const given of [having(1, { name: 'Nobody' }), at(1, 701), gift(), {}]) {
    assert.deepEqual(PAGE.decode(DATA, PAGE.encode(given)), { reason: YABU.problem(DATA, given) });
  }
});

test('a link brings only what a team has', () => {
  const extra = saying(1, { on: 2, note: 'x' }, having(1, { nick: '<b>', morphs: false }));
  assert.deepEqual(relayed(DATA, { ...extra, title: 'x' }), T);
  // Whom a skill is used on doesn't count where that has neither a number nor the flag.
  const idle = having(1, { name: 'Gift', ...numbered('Gift') });
  assert.deepEqual(relayed(DATA, saying(1, { on: 3 }, idle)), idle);
  // One with no aura gives way to one who has it, if there is one. "None" stays.
  const leader = given => relayed(DATA, given).leader;
  assert.deepEqual([leader({ ...T, leader: 1 }), leader({ ...T, leader: null })], [0, null]);
  assert.equal(leader({ ...having(0, { name: 'Glad', ...numbered('Glad') }), leader: 1 }), null);
  // The page shows a second speed where the base speeds differ, so it is there then, and only then.
  const twin = having(1, { name: 'Twin', ...numbered('Twin') });
  assert.equal(relayed(DATA, twin).champions[1].speed2, 320);
  const same = { ...team(['Arne the White', 300]), boss: 'Hard' };
  assert.ok(!('speed2' in relayed(GAME, having(0, { speed2: 200 }, same)).champions[0]));
});

test('the team the page opens with, and what is said where it is another than asked for', () => {
  const [linked, stored] = [at(1, 340), at(1, 341)], [gone, slow] = [having(1, { name: 'Hitz' }), at(1, 0)];
  const link = '#' + PAGE.encode(linked), presets = { 'fast-lyssandra': T, 'one-more': at(1, 342) };
  const open = (hash, kept, ...fallback) => {
    const json = typeof kept === 'object' && kept ? JSON.stringify(kept) : kept;
    const { team, note } = PAGE.open(DATA, presets, hash, json, ...fallback);
    return [team, note];
  };
  assert.deepEqual([open(link, stored), open(link, gone), open(link, null)], Array(3).fill([linked, null]));
  assert.deepEqual([open('#one-more', stored), open('#one-more', null)], Array(2).fill([at(1, 342), null]));
  assert.deepEqual([open('', stored), open('', null)], [[stored, null], [T, null]]);
  for (const nothing of ['', '{"boss"', 'null', '7', '[]']) assert.deepEqual(open('', nothing), [T, null], nothing);

  // Why a team can't be played ends like a sentence, whether or not it does so by itself.
  const reason = 'Champion 2: YABU doesn\'t have "Hitz" at the moment. ' +
    'It has every mythical and legendary, as of 12.00.0, and some epics and rares.';
  const isSlow = 'Champion 2 (Hits): the speed has to be a whole number from 1 to 700.';
  assert.deepEqual(open('', gone), [T, `Your last team can't be shown. ${reason}`]);
  assert.deepEqual(open('', slow), [T, `Your last team can't be shown. ${isSlow}`]);

  // A link has the say, whatever the stored team is.
  const unread = "The link couldn't be read. It may have been cut short. The team below isn't the one it was for.";
  for (const [bad, note] of [[link.slice(0, 50), unread], ['#x', unread], ['#' + PAGE.encode(null), unread],
    ['#one', unread], ['#One-More', unread], ['#constructor', unread],
    ['#' + PAGE.encode(gone), `The team in the link can't be shown. ${reason}`],
    ['#' + PAGE.encode(slow), `The team in the link can't be shown. ${isSlow}`]]) {
    assert.deepEqual([stored, gone, null].map(kept => open(bad, kept)), [stored, T, T].map(team => [team, note]));
    assert.deepEqual(open(bad, null, linked), [linked, note]);  // the team that is there already stays
  }
});

test('the address of a team is the name of the preset that has it, or else all of the team', () => {
  for (const name in PRESETS) assert.equal(PAGE.address(GAME, PRESETS, PRESETS[name]), name);
  const twin = { name: 'Twin', speed2: 320, ...numbered('Twin', 'Morph', 'A2') };
  const presets = { one: T, two: having(1, twin), three: gift(3) };
  const address = given => PAGE.address(DATA, presets, given);
  for (const given of [at(1, 331), having(1, { ...twin, speed2: 319 }), gift(4), { ...T, leader: null }]) {
    assert.equal(address(given), PAGE.encode(given));
  }
  // Neither the order of the fields nor what says nothing makes it another team, in the team or in the preset.
  const turned = held => typeof held !== 'object' || !held ? held : Array.isArray(held) ? held.map(turned)
    : Object.fromEntries(Object.entries(held).toReversed().map(([key, value]) => [key, turned(value)]));
  const idle = saying(1, { on: 2 }, having(1, { morphs: false }));
  assert.deepEqual([...Object.values(presets).map(turned), idle].map(address), ['one', 'two', 'three', 'one']);
  assert.equal(PAGE.address(DATA, { idle: turned(idle) }, T), 'idle');
});

test('each preset can be played, holds what a team has and no more, works, and has a name fit for a link', () => {
  for (const [name, preset] of Object.entries(PRESETS)) {
    assert.match(name, /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/);
    assert.equal(YABU.problem(GAME, preset), null, name);
    assert.deepEqual(PAGE.tidy(GAME, preset), preset, name);
    assert.ok(YABU.judge(GAME, preset).works, name);
  }
});

test('the default team', () => {
  const { champions, leader, presence } = LYSSANDRA, judged = YABU.judge(GAME, LYSSANDRA);
  assert.deepEqual([champions[leader]?.name, presence], ['Lyssandra', 6]);
  assert.deepEqual([judged.hits, judged.ahead.toFixed(1)], [18, '24.8']);
});

// A page of the game's data comes with the presets, one of made-up data with none but those given.
function opened(data, { presets = data === GAME ? PRESETS : {}, ...options } = {}) {
  const page = browser(options);
  LOOK.recall(page.document, page.window);
  LOOK.wire(page.document, page.window);
  PAGE.start(page.document, page.window, data, presets);
  return page;
}
const linkTo = given => '#' + PAGE.encode(given);
const inUse = page => page.document.activeElement;
// Comes to a control by Tab, from the top of the page.
function tabTo(page, control) {
  page.document.focus(null);
  for (let n = page.controls().indexOf(control); n >= 0; n--) page.tab();
}
const byMouse = (page, control) => page.click(control);
const byKeys = (page, control) => (tabTo(page, control), page.enter());

test('the page opens drawn, with its team in the address', () => {
  const page = opened(DATA, { hash: linkTo(T) });
  assert.ok(page.says('verdict').startsWith('Works: all 18'));
  assert.equal(page.part('ticks').all(({ nodeName }) => nodeName === 'TR').length, 15);
  assert.equal(page.says('works-1'), '314–456');
  assert.equal(page.kept(), null);  // a link opened isn't yet a team typed here
  const own = opened(GAME);
  assert.equal(own.window.location.hash, '#fast-lyssandra');
  const last = at(1, 340, LYSSANDRA), again = opened(GAME, { stored: JSON.stringify(last) });
  assert.equal(again.window.location.hash, linkTo(last));
});

test('the short link of a preset opens it, and a link with the whole team ends up as the short one', () => {
  for (const hash of ['#slow-nekmo', linkTo(NEKMO)]) {
    const page = opened(GAME, { hash, stored: JSON.stringify(LYSSANDRA) });
    assert.deepEqual([page.find('name', 0).value, page.says('note')], ['Nekmo Thaar', '']);
    assert.equal(page.window.location.hash, '#slow-nekmo');
    assert.deepEqual(page.kept(), LYSSANDRA);  // the last one typed is still remembered
  }
  for (const hash of ['#constructor', '#Slow-Nekmo', '#slow']) {
    const page = opened(GAME, { hash });
    assert.match(page.says('note'), /^The link couldn't be read\./);
    assert.equal(page.window.location.hash, '#fast-lyssandra');
  }
});

test("a change to a preset's team makes the address that of the whole team, and the change taken back the short one", () => {
  const given = PAGE.tidy(DATA, team(['Gift', 300], ['Twin', 300], ['Hits', 300]));
  const page = opened(DATA, { hash: '#some-team', presets: { 'some-team': given } });
  const now = () => page.window.location.hash;
  assert.equal(now(), '#some-team');
  // Each of these adds a field that the team didn't have, or sets one, and takes it away again.
  for (const [what, i, more] of [['gem', 2, { n: 1 }], ['flag', 2, { slot: 'A1' }], ['number', 0, { slot: 'A2' }],
    ['flag', 0, { slot: 'A2' }], ['morph', 1]]) {
    page.click(page.find(what, i, more));
    assert.equal(now(), linkTo(page.kept()), what);
    assert.notDeepEqual(PAGE.tidy(DATA, page.kept()), given, what);
    page.click(page.find(what, i, more));
    assert.equal(now(), '#some-team', what);
  }
  page.click(page.find('speed', 1));
  for (const again of ['', '300']) {
    page.fill('3');
    assert.equal(now(), linkTo(page.kept()));
    page.fill(again);
    assert.equal(now(), '#some-team');
  }
});

// The links to the presets, and what there is to see and to hear of each: where it leads, its name, and whether it is the
// present one.
const presetLinks = page => page.part('presets').all(isA('a'));
const presetsOn = page => presetLinks(page)
  .map(link => [link.getAttribute('href'), link.textContent, link.getAttribute('aria-current') === 'true']);
// Presets for the made-up data. The first two differ in one speed alone.
const THREE = { 'one-team': T, 'team-2': at(3, 300), 'yet-another-team': team(['Hitter', 500, 'A2']) };

test('a line over the fight has a link to each preset, and shows the one whose team is on the page', () => {
  const page = opened(DATA, { hash: '#team-2', presets: THREE });
  assert.equal(page.says('presets'), 'Presets: One Team · Team 2 · Yet Another Team');
  const now = (...current) => [['#one-team', 'One Team'], ['#team-2', 'Team 2'], ['#yet-another-team', 'Yet Another Team']]
    .map(([to, name]) => [to, name, current.includes(name)]);
  assert.deepEqual(presetsOn(page), now('Team 2'));

  // It goes by the team, however that came about.
  page.click(page.find('speed', 3));
  page.fill('324');
  assert.deepEqual(presetsOn(page), now('One Team'));
  page.fill('325');
  assert.deepEqual(presetsOn(page), now());
  page.fill('300');
  assert.deepEqual(presetsOn(page), now('Team 2'));
  assert.deepEqual(presetsOn(opened(DATA, { hash: linkTo(at(1, 331)), presets: THREE })), now());

  const main = page.document.body.first(isA('main'));
  assert.deepEqual(main.all(({ id }) => ['presets', 'fight'].includes(id)).map(({ id }) => id), ['presets', 'fight']);
  assert.deepEqual(presetsOn(opened(GAME)).map(([to]) => to), Object.keys(PRESETS).map(name => `#${name}`));
});

test('a click on a preset, or Enter, opens its team as any link does, and Back leads to the team before', () => {
  for (const open of [byMouse, byKeys]) {
    const page = opened(DATA, { hash: '#one-team', stored: JSON.stringify(at(1, 340)), presets: THREE });
    const [first, second] = presetLinks(page);
    const now = () => [page.window.location.hash, page.says('verdict').split(':')[0], page.find('speed', 3).value,
      page.find('speed', 1).value, presetsOn(page).findIndex(([, , isPresent]) => isPresent)];
    const [one, two] = [['#one-team', 'Works', '324', '330', 0], ['#team-2', 'Fails', '300', '330', 1]];
    for (const [link, shows] of [[second, two], [first, one], [first, one], [second, two]]) {
      open(page, link);
      assert.deepEqual([now(), inUse(page) === link, link.isConnected], [shows, true, true]);
    }
    for (const shows of [one, two, one]) {
      page.back();
      assert.deepEqual(now(), shows);
    }
    assert.deepEqual(page.kept(), at(1, 340));  // it isn't a team typed here

    // The team before is that of the last change, and only a change is remembered.
    page.click(page.find('speed', 1));
    page.fill('331');
    open(page, second);
    assert.deepEqual([now(), page.kept()], [two, at(1, 331)]);
    page.back();
    assert.deepEqual([now(), page.kept()], [[linkTo(at(1, 331)), 'Works', '324', '331', -1], at(1, 331)]);
    open(page, second);
    page.click(page.find('gem', 1, { n: 0 }));
    assert.deepEqual(page.kept(), having(1, { gems: 1 }, at(3, 300)));
  }
});

test('a note on a link goes as a preset is opened', () => {
  const page = opened(DATA, { hash: '#team-3', stored: JSON.stringify(T), presets: THREE });
  assert.match(page.says('note'), /couldn't be read/);
  page.click(presetLinks(page)[1]);
  assert.deepEqual([page.says('note'), page.part('close').hidden], ['', true]);
});

test('each name on the line has the room of its bold form at any time', () => {
  for (const link of presetLinks(opened(DATA, { hash: '#team-2', presets: THREE }))) {
    assert.equal(link.getAttribute('data-name'), link.textContent);
  }
  // It holds an unseen copy, as bold as the present one is.
  const css = source('page.css'), [, copy] = css.match(/^#presets a::before \{([^}]*)\}/m);
  for (const says of ['content: attr(data-name);', 'display: block;', 'height: 0;', 'visibility: hidden;']) {
    assert.ok(copy.includes(says), says);
  }
  assert.match(css, /^#presets a\[aria-current\], #presets a::before \{ font-weight: 600; \}/m);
  assert.match(css, /^#presets a \{ display: inline-block;/m);
});

test('a speed typed digit by digit: what is typed stays, all else follows', () => {
  const page = opened(DATA, { hash: linkTo(T) });
  const field = page.find('speed', 3);
  page.click(field);
  page.fill('3', '30', '300');
  assert.deepEqual([inUse(page), field.value], [field, '300']);
  assert.equal(page.says('verdict'), 'Fails: 15 of 18 HP% hits before the boss moves (Hits 3 lands 3 of 6)');
  assert.deepEqual([page.says('works-3'), page.says('works-1'), page.says('aura-3')], ['fixed at 314', '', '325.4']);
  assert.equal(page.window.location.hash, linkTo(at(3, 300)));
  assert.deepEqual(page.kept(), at(3, 300));
});

test('while a speed cannot count it is marked, and the one from before counts', () => {
  const page = opened(DATA, { hash: linkTo(T) });
  const field = page.find('speed', 1);
  const mark = () => [field.getAttribute('aria-invalid'), page.says('wrong')];
  const now = () => ['verdict', 'ticks', 'works-1'].map(page.says);
  const before = now();
  page.click(field);
  for (const value of ['', '0', '701', '3.5']) {
    page.fill('3');  // which counts
    assert.deepEqual([page.kept(), ...mark()], [at(1, 3), 'false', '']);
    page.fill(value);
    assert.deepEqual([field.value, ...mark()],
      [value, 'true', 'This has to be a whole number from 1 to 700. Until then, 330 counts.']);
    assert.deepEqual([page.kept(), now()], [T, before]);
  }
  page.tab();  // the field shows the speed that counts again
  assert.deepEqual([field.value, ...mark()], ['330', 'false', '']);
  page.tab(true);
  page.fill('331');
  page.tab();
  page.tab(true);
  page.fill('');  // the one from before is always that with which the field was entered last
  assert.deepEqual(page.kept(), at(1, 331));
});

// T with a champion of two speeds for the first hitter.
const TWIN = having(1, { name: 'Twin', speed: 330, speed2: 300, ...numbered('Twin') });

test("an alt form's speed keeps its distance while the first is typed, and is typed alone", () => {
  const page = opened(DATA, { hash: linkTo(TWIN) });
  const speeds = () => ['speed', 'speed2'].map(what => page.kept().champions[1][what]);
  page.click(page.find('speed', 1));
  page.fill('3', '34', '');
  assert.deepEqual(speeds(), [330, 300]);
  page.fill('345');
  assert.deepEqual([...speeds(), page.find('speed2', 1).value], [345, 315, '315']);

  const field = page.find('speed2', 1);
  page.click(field);
  page.fill('4', '');
  assert.deepEqual(speeds(), [345, 315]);
  assert.match(page.says('wrong'), /Until then, 315 counts\.$/);
  page.fill('410');
  assert.deepEqual(speeds(), [345, 410]);
});

test('with the address and the storage blocked, all else works', () => {
  const page = opened(GAME, { blocked: true });
  assert.ok(page.says('verdict').startsWith('Works: all 18'));
  page.click(page.find('speed', 3));
  page.fill('300');
  assert.ok(page.says('verdict').startsWith('Fails: 15 of 18'));
});

// A name field: what it holds, what shows through where that is nothing, its list, and whether it is marked.
const stateOf = field =>
  [field.value, field.placeholder, field.getAttribute('list'), field.getAttribute('aria-invalid') === 'true'];

test('a champion typed by name comes on Enter, and not before', () => {
  const page = opened(DATA, { hash: linkTo(T) }), field = page.find('name', 0);
  page.click(field);
  assert.deepEqual(stateOf(field), ['', 'Fast', 'groups', false]);  // so that the groups show
  page.type('Gl');
  assert.deepEqual(stateOf(field), ['Gl', 'Fast', 'everyone', false]);
  page.type('ad');
  assert.deepEqual([skillsOn(page), page.window.location.hash], [['A1', 'A2 2 lit', 'A3 1 lit'], linkTo(T)]);  // still Fast's
  page.enter();
  assert.deepEqual([inUse(page), ...stateOf(field)], [field, 'Glad', 'Glad', 'everyone', false]);
  assert.deepEqual([page.kept().champions[0].name, page.kept().leader], ['Glad', null]);
  assert.deepEqual([skillsOn(page), page.says('leader')], [['A1'], 'none']);

  page.click(field);  // for the list again
  assert.deepEqual(stateOf(field), ['', 'Glad', 'groups', false]);
  page.type('Fast');  // the first one again before leaving the field: as if nothing had been typed
  page.enter();
  assert.deepEqual(page.kept(), T);
  for (const [typed, marked] of [['', false], ['a', true], ['Zz', true]]) {  // nothing, a part of many names, and of none
    page.fill(typed);
    page.enter();
    assert.deepEqual([page.kept(), ...stateOf(field)], [T, typed, 'Fast', typed ? 'everyone' : 'groups', marked]);
  }
  page.tab();
  assert.deepEqual(stateOf(field), ['Fast', 'Fast', 'groups', false]);

  page.tab(true);
  page.type('mag');  // a part will do, where it is one champion's alone
  page.enter();
  assert.deepEqual([page.kept().champions[0].name, inUse(page).value], ['Mage', 'Mage']);
  assert.ok(page.says('ticks').includes('Mage A1'));
  // So that a phone's keyboard has an Enter there, and doesn't put in words of its own.
  assert.deepEqual(['enterkeyhint', 'autocorrect'].map(name => field.getAttribute(name)), ['done', 'off']);
});

// What is said of a name that nobody has.
const NOBODY = "YABU doesn't have this champion at the moment. " +
  'It has every mythical and legendary, as of 12.00.0, and some epics and rares.';

test('Enter on a part of more than one name says so, until something else is typed', () => {
  const page = opened(DATA, { hash: linkTo(T) }), field = page.find('name', 0);
  const after = (typed, ...keys) => {
    page.fill(typed);
    for (const key of keys) page[key]();
    assert.equal(field.getAttribute('aria-invalid'), String(page.says('wrong') !== ''));
    return page.says('wrong');
  };
  const [many, none] = ['More than one champion has this in its name.', NOBODY];
  page.click(field);
  assert.deepEqual([after('hit'), after('hit', 'enter'), after('hitt')], ['', many, '']);  // Hits and Hitter
  assert.deepEqual([after('hit', 'enter'), after('hitz'), after('hitz', 'enter')], [many, none, none]);
  assert.deepEqual([after('', 'enter'), after(' ', 'enter')], ['', '']);
  assert.equal(page.kept(), null);
  assert.deepEqual([after('hits', 'enter'), page.kept().champions[0].name], ['', 'Hits']);  // one name in full
  assert.deepEqual([after('hit', 'enter', 'tab'), field.value], ['', 'Hits']);
});

test('a champion picked from the list comes at once', () => {
  for (const inputType of [undefined, '', 'insertReplacementText']) {  // Chrome's way, one without its keys, and Firefox's
    const page = opened(DATA, { hash: linkTo(T) }), field = page.find('name', 0);
    const isThere = name => {
      assert.deepEqual([inUse(page), field.value, field.placeholder], [field, name, name]);
      assert.equal(page.kept().champions[0].name, name);
    };
    page.click(field);
    page.choose('Glad', inputType);
    isThere('Glad');
    page.click(field);
    page.type('la');
    page.choose('Late', inputType);
    isThere('Late');
    page.tab();
    assert.deepEqual([field.value, page.kept().champions[0].name], ['Late', 'Late']);
  }
  // Also where the name was typed in full already, and picking it changes nothing in the field.
  const page = opened(DATA, { hash: linkTo(T) });
  page.click(page.find('name', 0));
  page.type('Glad');
  assert.equal(page.kept(), null);
  page.choose('Glad');
  assert.equal(page.kept()?.champions[0].name, 'Glad');
});

test("a key that is none, sent to a name field that was left, doesn't undo what was typed since", () => {
  const page = opened(DATA, { hash: linkTo(T) }), field = page.find('name', 1);
  page.click(field);
  page.type('Gl');
  page.tab();
  page.type('400');
  page.document.fire('keyup', field);
  assert.deepEqual([page.kept(), inUse(page).value, field.value], [at(1, 400), '400', 'Hits']);
});

test('a Journal and boxes set by hand go with their champion', () => {
  const page = opened(DATA, { hash: linkTo(T) });
  const journal = page.find('journal', 1), boxes = ['supersonic', 'crit'].map(what => page.find(what, 1));
  const held = () => [journal.value, ...boxes.map(box => box.checked)];
  page.click(journal);
  page.fill('4');
  for (const ticked of [true, false, true]) {
    for (const box of boxes) page.click(box);
    assert.deepEqual(held(), ['4', ticked, ticked]);
    assert.deepEqual(page.kept(), having(1, { journal: 4, supersonic: ticked, crit: ticked }));
  }
  page.click(page.find('name', 1));
  page.type('glad');
  page.enter();
  assert.deepEqual(held(), ['0', false, false]);
  assert.ok([journal, ...boxes].every(control => control.isConnected));  // the same ones as before
});

test('a click on a skill or a gem, which keeps the focus', () => {
  const page = opened(DATA, { hash: linkTo(T) });
  const [flag, number] = ['flag', 'number'].map(what => page.find(what, 1, { slot: 'A3' }));
  for (const [button, held] of [[number, { order: [] }], [flag, { order: [], starts: 'A3' }],
    [number, { order: ['A3'], starts: 'A3' }], [flag, { order: ['A3'] }]]) {
    page.click(button);
    assert.deepEqual([page.kept().champions[1].skills, inUse(page) === button, button.isConnected], [[held], true, true]);
  }
  page.click(page.find('gem', 1, { n: 1 }));
  assert.equal(page.kept().champions[1].gems, 1);
  assert.equal(inUse(page), page.find('gem', 1, { n: 1 }));
  assert.deepEqual([0, 1].map(n => page.find('gem', 1, { n }).getAttribute('aria-checked')), ['false', 'true']);
});

test('a click on a gem that a Journal blocks does nothing at all, and lights it once the Journal is off', () => {
  const page = opened(DATA, { hash: linkTo(having(1, { journal: 4 })) }), gem = page.find('gem', 1, { n: 1 });
  const lit = () => (page.click(gem), gem.getAttribute('aria-checked'));
  assert.deepEqual([lit(), page.kept()], ['false', null]);  // nor is the link's team taken for one typed here
  page.click(page.find('journal', 1));
  page.fill('0');
  assert.equal(lit(), 'true');
});

const placeOf = box => [box.style.left, box.style.top];
// The tooltip that is up, if one is, and the reason for a mark, if one can be seen: what they say, and where.
const tipOf = page => page.part('tip').style.display === 'block' ? page.says('tip') : null;
const reasonOf = page => page.part('wrong').style.opacity === '0' ? null : page.says('wrong') || null;
const boxesOf = page => [tipOf(page), reasonOf(page), ...placeOf(page.part('wrong'))];
// Puts a field at a place in the window, in a table that shows from 50 to 1350.
function putAt(field, left, top) {
  field.getBoundingClientRect = () => ({ left, right: left + 70, top, bottom: top + 30 });
  field.closest('.scroll').getBoundingClientRect = () => ({ left: 50, right: 1350, top: 200, bottom: 500 });
}

test('why a field is marked is shown beside it, and told, for as long as it is marked', () => {
  const page = opened(DATA, { hash: linkTo(T) }), field = page.find('speed', 1), gem = page.find('gem', 1, { n: 0 });
  for (const each of [field, page.find('name', 1)]) putAt(each, 200, 300);
  const why = 'This has to be a whole number from 1 to 700. Until then, 330 counts.';
  page.click(field);
  assert.equal(reasonOf(page), null);
  page.fill('701');
  const beside = [null, why, '200px', '336px'];
  assert.deepEqual([boxesOf(page), field.getAttribute('aria-describedby')], [beside, 'wrong']);

  // It stays there wherever the mouse goes, beside the tooltip of what that is on, and Escape takes that tooltip alone.
  for (const on of [page.part('verdict'), field]) {
    page.hover(on, { x: 210, y: 305 });
    assert.deepEqual(boxesOf(page), beside);
  }
  for (const leave of [page.leaveWindow, page.escape]) {
    page.hover(gem, { x: 600, y: 300 });
    assert.deepEqual([boxesOf(page), placeOf(page.part('tip'))],
      [['Invigorated: not worn', ...beside.slice(1)], ['614px', '314px']]);
    leave();
    assert.deepEqual([boxesOf(page), page.says('tip')], [beside, '']);  // a hidden box has nothing to read out either
    page.leaveWindow();
  }

  const told = page.part('wrong').firstChild;
  page.fill('7010');
  assert.equal(page.part('wrong').firstChild, told);  // told once, not at each letter
  page.fill('70');
  assert.deepEqual([page.says('wrong'), field.getAttribute('aria-describedby')], ['', null]);
  page.fill('');
  assert.equal(reasonOf(page), why);
  page.click(page.find('gem', 2, { n: 0 }));
  assert.deepEqual([tipOf(page), page.says('wrong'), page.kept().champions[2].gems], ['Invigorated: worn', '', 1]);

  page.click(page.find('name', 1));
  page.type('qq');
  assert.deepEqual(boxesOf(page), [null, NOBODY, '200px', '336px']);
  page.tab();
  assert.equal(page.says('wrong'), '');
});

// A page with a champion of two speeds: its two fields, what their tooltips say, and one of its gems.
function openedWithTwin() {
  const page = opened(DATA, { hash: linkTo(TWIN) });
  const fields = ['speed', 'speed2'].map(what => page.find(what, 1));
  for (const field of fields) putAt(field, 200, 300);
  return { page, fields, says: fields.map(field => field.getAttribute('data-tip')), gem: page.find('gem', 1, { n: 0 }) };
}

test("a field's tooltip goes as something is typed in it, and comes back with the next visit of the mouse", () => {
  const { page, fields: [first, second], says: [base, alt], gem } = openedWithTwin();
  page.click(first);
  assert.equal(tipOf(page), base);
  page.fill('34');
  assert.equal(tipOf(page), null);
  page.hover(first);  // where the mouse is still
  assert.equal(tipOf(page), null);
  page.hover(gem);
  page.fill('345');
  assert.equal(tipOf(page), 'Invigorated: not worn');  // it isn't the field's
  page.hover(first);
  assert.equal(tipOf(page), base);

  // By the keyboard too.
  page.tab();
  assert.deepEqual([inUse(page), tipOf(page), second.getAttribute('aria-describedby')], [second, alt, 'tip']);
  page.type('3');
  assert.deepEqual([tipOf(page), second.getAttribute('aria-describedby')], [null, null]);
  page.fill('');
  assert.deepEqual([tipOf(page), second.getAttribute('aria-describedby')], [null, 'wrong']);
});

test('no field shows its tooltip where the reason for a mark stands', () => {
  const { page, fields: [first, second], says: [, alt], gem } = openedWithTwin();
  page.click(first);
  page.hover(second);
  assert.equal(tipOf(page), alt);
  page.fill('701');
  for (const on of [second, first, second]) {
    page.hover(on);
    assert.equal(tipOf(page), null);
    assert.match(reasonOf(page), /330 counts\.$/);
  }
  page.hover(gem);
  assert.equal(tipOf(page), 'Invigorated: not worn');
  page.fill('345');
  page.hover(second);
  assert.equal(tipOf(page), alt);
});

test('the reason for a mark goes with its field, and is out of sight while the field is, but not told again', () => {
  const page = opened(DATA, { hash: linkTo(T) }), field = page.find('speed', 1), box = page.part('wrong');
  page.click(field);
  page.fill('');
  const told = box.firstChild;
  for (const move of [page.scroll, page.resize]) {
    const movedTo = (left, top) => {
      putAt(field, left, top);
      move();
      return reasonOf(page) && placeOf(box);
    };
    assert.deepEqual([movedTo(200, 300), movedTo(120, 100)], [['200px', '336px'], ['120px', '136px']]);
    // Over the top of the window, under it, and over either edge of the box the table scrolls in.
    for (const [left, top] of [[200, -40], [200, 890], [-20, 300], [1340, 300]]) {
      assert.equal(movedTo(left, top), null, `${left}, ${top}`);
      page.hover(page.part('ticks'));
      assert.equal(reasonOf(page), null, `${left}, ${top}`);
      assert.deepEqual([movedTo(200, 300), box.firstChild === told], [['200px', '336px'], true]);
    }
  }

  // A tooltip stays where it is, until a finger drags the page.
  page.hover(page.find('gem', 1, { n: 0 }), { x: 600, y: 300 });
  page.scroll();
  assert.deepEqual([tipOf(page), placeOf(page.part('tip'))], ['Invigorated: not worn', ['614px', '314px']]);
  page.drag(field);
  assert.deepEqual(boxesOf(page), [null, page.says('wrong'), '200px', '336px']);
});

test('the reason for a mark never covers what is typed, and is inside a window that has room for both', () => {
  const page = opened(DATA, { hash: linkTo(T) }), field = page.find('speed', 1), box = page.part('wrong');
  box.size = { width: 330, height: 52 };
  page.click(field);
  page.fill('');
  for (const height of [900, 200, 120, 60]) {  // from a window with room for both to one with room for neither
    page.window.innerHeight = height;
    for (let top = -10; top < height - 20; top += 5) {
      putAt(field, 200, top);
      page.scroll();
      const y = parseFloat(box.style.top);
      const isInside = y >= 8 && y + 52 <= height - 8;
      assert.ok((y >= top + 30 || y + 52 <= top) && (isInside || height < 200), `${height}: field at ${top}, box at ${y}`);
    }
  }
});

test('a tooltip is under what it is for, or over it, and inside the window', () => {
  const page = opened(DATA, { hash: linkTo(T) }), tip = page.part('tip'), boss = page.find('boss').closest('[data-tip]');
  const hovered = (x, y) => (page.hover(page.find('gem', 1, { n: 0 }), { x, y }), placeOf(tip).map(parseFloat));
  tip.size = { width: 300, height: 100 };  // in a window of 1400 by 900, to whose edges it leaves 8
  assert.deepEqual([hovered(600, 300), hovered(1078, 778)], [[614, 314], [1092, 792]]);
  assert.deepEqual([hovered(1079, 300), hovered(600, 779)], [[765, 314], [614, 665]]);
  tip.size = { width: 1390, height: 895 };
  assert.deepEqual(hovered(600, 300), [8, 8]);

  tip.size = { width: 300, height: 100 };
  for (const [left, top, place] of [[100, 200, ['100px', '236px']], [1200, 800, ['1000px', '694px']]]) {
    boss.getBoundingClientRect = () => ({ left, right: left + 100, top, bottom: top + 30 });
    tabTo(page, page.find('boss'));
    assert.deepEqual([tipOf(page)?.slice(0, 16), placeOf(tip)], ["The boss's speed", place]);
  }
  page.escape();
  assert.equal(tipOf(page), null);
});

test('a tap on one thing after another shows what each says', () => {
  const page = opened(DATA, { hash: linkTo(T) }), { style } = page.part('tip');
  const tap = (on, place) => (page.tap(on, place), tipOf(page));
  const [, speed, , , , journal] = page.part('team').all(({ nodeName }) => nodeName === 'TH');
  assert.match(tap(speed), /^Total SPD/);
  assert.match(tap(journal), /^The relic/);
  assert.equal(tap(page.find('gem', 1, { n: 1 })), 'Invigorated: worn');
  assert.equal(tap(page.find('gem', 1, { n: 1 })), 'Invigorated: not worn');
  assert.equal(tap(page.find('speed', 1)), null);

  const a1 = page.part('skill-1-A1').first(isA('span.number'));
  for (const on of [speed, a1, page.find('flag', 1, { slot: 'A1' }), page.find('gem', 0, { n: 1 })]) {
    const said = tap(on, { x: 100, y: 300 });
    page.drag(on);  // the page from under it
    assert.ok(said && tipOf(page) === null);
    assert.equal(tap(on, { x: 100, y: 200 }), on.getAttribute('data-tip'));
    assert.deepEqual([style.left, style.top], ['114px', '214px']);  // beside the finger
  }
  tap(journal);
  page.tab();
  assert.match(tipOf(page), /^The Invigorated/);
  page.click(page.find('speed', 1));
  assert.equal(tipOf(page), null);
});

// A page with the mouse on the action of a tick that is so wide, in a column with so much room.
function openedOnAction(width, room, given = T, tick = 4) {
  const page = opened(DATA, { hash: linkTo(given) }), cell = page.part('ticks').all(isA('td.act'))[tick - 1];
  const [box] = cell.childNodes;
  const fits = (width, room) => {
    box.getBoundingClientRect = () => ({ width: room });
    box.firstChild.getBoundingClientRect = () => ({ width });
  };
  fits(width, room);
  page.hover(cell);
  return { page, cell, fits };
}

test('an action that is cut short has all of it in a tooltip, by the mouse and by a tap', () => {
  const { page, cell, fits } = openedOnAction(424.2, 424), act = cell.textContent;
  assert.equal(act, 'Fast A3, A2: fill, Increase SPD');
  assert.equal(tipOf(page), act);
  page.hover(page.part('verdict'));
  assert.equal(tipOf(page), null);
  const [box] = cell.childNodes;
  for (const on of [cell, box, box.firstChild]) {
    page.tap(on);
    assert.equal(tipOf(page), act);
    page.drag(on);
    assert.equal(tipOf(page), null);
  }

  // It goes with what is typed while the mouse stays there.
  page.click(page.find('speed', 0));
  page.hover(cell);
  page.fill('200');
  assert.ok(cell.textContent !== act && tipOf(page) === cell.textContent, tipOf(page));

  // In a wider window there is nothing more to say.
  page.fill('333');
  page.hover(page.part('verdict'));
  fits(424.2, 500);
  page.hover(cell);
  assert.deepEqual([tipOf(page), cell.hasAttribute('data-tip')], [null, false]);
});

test('an action in red that is cut short has its tooltip too', () => {
  const { page, cell } = openedOnAction(424.2, 424, team(['Lead', 500, 'A2']), 6);
  assert.deepEqual([cell.matches('td.off'), tipOf(page)], [true, 'Lead A1 (A2 on cooldown)']);
});

test('an action that fits has no tooltip', () => {
  const { page, cell, fits } = openedOnAction(424, 424);
  const now = () => [tipOf(page), cell.hasAttribute('data-tip')];  // the cursor goes by the attribute
  assert.deepEqual(now(), [null, false]);
  page.tap(cell);
  assert.deepEqual(now(), [null, false]);

  // Until the window is narrower.
  page.hover(page.part('verdict'));
  fits(424, 366);
  page.hover(cell);
  assert.deepEqual(now(), [cell.textContent, true]);
});

// Row 2 has all the gear there is. Another champion's skill is used on it, the first can lead, the last isn't sure.
const FULL = saying(1, { on: 2 }, {
  boss: 'Brutal', leader: 0, presence: 0,
  champions: [
    own('Fast', 350, ['A3', 'A2']),
    own('Gift', 345, ['A2']),
    own('Hits', 340, ['A3'], { supersonic: true, journal: 4, gems: 1, crit: true }),
    own('Luck', 335, ['A2']),
  ],
});
function typedName(name, given = FULL) {
  const page = opened(DATA, { hash: linkTo(given), presets: THREE });
  page.click(page.find('name', 2));
  page.type(name);
  return page;
}

test('a menu that names the champions follows a swap, and keeps what was chosen in it', () => {
  const holds = menu => [menu.childNodes.map(option => option.textContent), menu.value];
  const page = opened(DATA, { hash: linkTo(FULL) }), whom = page.find('on', 1);
  page.click(whom);
  page.fill('3');
  page.click(page.find('name', 2));
  page.type('lea');
  page.enter();
  assert.deepEqual(holds(whom), [['Fast', 'Lead', 'Luck'], '3']);
  assert.equal(whom, page.find('on', 1));  // the same one as before

  const nobody = { ...having(0, { name: 'Glad', ...numbered('Glad') }, FULL), leader: null };
  for (const [given, offered, leader] of [
    [FULL, ['Fast 19%', 'Lead 20%', 'none'], '0'],
    [{ ...FULL, leader: null }, ['Fast 19%', 'Lead 20%', 'none'], ''],
    [nobody, ['Lead 20%', 'none'], '2'],
  ]) {
    const page = typedName('lea', given);
    page.enter();
    assert.deepEqual(holds(page.find('leader')), [offered, leader]);
  }
});

test("a speed typed right after a name that wasn't taken arrives", () => {
  const page = typedName('twi');
  page.tab();
  page.type('315');
  const { name, speed } = page.kept().champions[2];
  assert.deepEqual([name, speed, inUse(page).value], ['Hits', 315, '315']);
  assert.ok(page.says('ticks').includes('Hits 315'));
});

// What a page shows: its words, and what each control holds.
const isLit = control => control.getAttribute('aria-pressed') ?? control.getAttribute('aria-checked') ??
  (control.type === 'checkbox' ? String(control.checked) : null);
const look = page => ['fight', 'team', 'verdict', 'ticks'].map(id => [
  page.says(id), page.part(id).all(({ takesFocus }) => takesFocus).map(control => [
    control.value, isLit(control), control.getAttribute('aria-disabled'), control.getAttribute('data-tip')]),
]);

test('whatever a typed name is left for gets it, as if nothing had been typed', () => {
  const page = opened(DATA, { hash: linkTo(FULL), presets: THREE }), all = page.controls(), seen = new Set();
  const isNew = kind => !seen.has(kind) && seen.add(kind);
  // What a click can go to: the places of all in the champion's row, and of the first of each kind elsewhere.
  const places = all.flatMap(({ dataset: { do: what, i }, nodeName }, n) =>
    (i === '2' ? what !== 'name' : isNew(what ?? nodeName)) ? [n] : []);
  assert.ok(places.length > 20, `${places.length}`);
  const field = all.indexOf(page.find('name', 2));
  const byTab = [[field - 1, page => page.tab(true)], [field + 1, page => page.tab()]];
  for (const [name, way] of [['twi', 'click'], ['Twin', 'tap']]) {
    for (const [to, leave] of [...byTab, ...places.map(n => [n, page => page[way](page.controls()[n])])]) {
      const [left, same] = [name, ''].map(typed => {
        const page = typedName(typed);
        leave(page);
        return page;
      });
      assert.equal(left.controls().indexOf(inUse(left)), to, `${name}, ${way}`);
      assert.deepEqual([look(left), left.kept()], [look(same), same.kept()], `${name}, ${way} ${to}`);
    }
  }
});

test('a link that cannot be read is said, until the user closes the note', () => {
  for (const close of [byMouse, byKeys]) {
    const page = opened(GAME, { hash: linkTo(T).slice(0, 50), stored: JSON.stringify(LYSSANDRA) }), button = page.part('close');
    page.click(page.find('boss'));
    page.fill('Hard');
    assert.equal(page.kept().boss, 'Hard');
    assert.match(page.says('note'), /couldn't be read/);  // whatever the team is by now
    assert.deepEqual([page.controls().includes(button), button.getAttribute('aria-label')], [true, 'Close']);

    close(page, button);
    assert.deepEqual([page.says('note'), page.controls().includes(button)], ['', false]);  // the button is gone too
    assert.equal(inUse(page), page.part('title'));
    page.tab();
    assert.equal(inUse(page), page.controls()[0]);
    // A press on a blank place in the box goes to nothing, or Tab would start over from the top.
    page.click(page.part('verdict'));
    assert.equal(inUse(page), page.document.body);
  }
});

test('why a team cannot be shown is said over the one that is, until the user closes the note', () => {
  const gone = having(0, { name: 'Hitz' }, LYSSANDRA), left = page => [page.says('note'), page.window.location.hash];
  const page = opened(GAME, { stored: JSON.stringify(gone) });
  assert.match(page.says('note'), /^Your last team can't be shown\. Champion 1: YABU doesn't have "Hitz" /);
  assert.ok(page.says('verdict').startsWith('Works: all 18'));  // the default team
  page.click(page.part('close'));
  assert.deepEqual(left(page), ['', '#fast-lyssandra']);

  page.goTo(linkTo(gone));
  assert.match(page.says('note'), /^The team in the link can't be shown\. Champion 1: /);
  page.goTo(linkTo(LYSSANDRA));
  assert.deepEqual(left(page), ['', '#fast-lyssandra']);

  // So it goes for a team that holds its skills in another shape, as in two lists.
  const lists = having(1, { skills: [[{ skill: 'A3' }], [{ skill: 'A3' }]] }, LYSSANDRA);
  const why = 'Champion 2 (Gnut): the skills have to be a list, with one entry for each of its forms.';
  page.goTo(linkTo(lists));
  assert.deepEqual(left(page), [`The team in the link can't be shown. ${why}`, '#fast-lyssandra']);
  assert.deepEqual(left(opened(GAME, { stored: JSON.stringify(lists) })),
    [`Your last team can't be shown. ${why}`, '#fast-lyssandra']);
});

test('a link pasted into the open page opens its team', () => {
  const page = opened(DATA, { hash: linkTo(T) });
  page.goTo(linkTo(at(3, 300)));
  assert.ok(page.says('verdict').startsWith('Fails: 15 of 18'));
  assert.equal(page.find('speed', 3).value, '300');
  page.goTo('#1x');
  assert.match(page.says('note'), /couldn't be read/);
  assert.equal(page.find('speed', 3).value, '300');  // the team that was there stays
  page.goTo(linkTo(T));
  assert.deepEqual([page.says('note'), page.part('close').hidden], ['', true]);
  assert.equal(page.find('speed', 3).value, '324');
  page.goTo(linkTo(at(1, 331)));
  assert.equal(page.says('works-1'), '314–456');  // the same as in the team before, and still there
});

test('a link opened from a marked field leaves nothing of the mark', () => {
  for (const tellsOfLoss of [true, false]) {  // of the focus that is lost with the field
    const page = opened(DATA, { hash: linkTo(T), tellsOfLoss });
    page.click(page.find('speed', 3));
    page.fill('');
    assert.ok(reasonOf(page));
    page.goTo(linkTo(at(3, 300)));
    page.scroll();
    assert.deepEqual([page.says('wrong'), page.find('speed', 3).value], ['', '300']);
  }
});

// The buttons of the switch for the page's look: Auto, the sun, the moon.
const lookButtons = page => page.part('look').all(isA('button'));
// The look that counts, by what the root element says, the one remembered, and which of the buttons are lit.
const lookOn = page => [page.document.documentElement.getAttribute('data-look'), page.lookKept(),
  lookButtons(page).map(button => button.getAttribute('aria-pressed')).join(' ')];
const [AUTO, SUN, MOON] = ['true false false', 'false true false', 'false false true'];
const [LIGHT, DARK] = [['light', 'light', SUN], ['dark', 'dark', MOON]];  // each as it is once chosen
const SYSTEMS = ['light', 'dark'];

test('a first visit has the look the system is set to, and each button of the switch sets the look it is for', () => {
  for (const system of SYSTEMS) {
    const onAuto = [system, null, AUTO];
    for (const press of [byMouse, byKeys]) {
      const page = opened(GAME, { system }), [auto, sun, moon] = lookButtons(page);
      assert.deepEqual(lookOn(page), onAuto);
      for (const [button, wanted] of [[moon, DARK], [moon, DARK], [sun, LIGHT], [auto, onAuto], [auto, onAuto], [sun, LIGHT],
        [moon, DARK], [auto, onAuto]]) {
        press(page, button);
        assert.deepEqual([lookOn(page), inUse(page) === button], [wanted, true]);
      }
    }
  }
  const page = opened(GAME), [, , moon] = lookButtons(page);
  page.click(moon.first(isA('path')));  // a click on what is drawn on a button is one on the button
  assert.deepEqual([lookOn(page), inUse(page)], [DARK, moon]);
});

test('a page opens with the look remembered, and with the one the system is set to for a word that is none', () => {
  for (const system of SYSTEMS) {
    assert.deepEqual(lookOn(opened(GAME, { system, look: 'dark' })), DARK);
    assert.deepEqual(lookOn(opened(GAME, { system, look: 'light' })), LIGHT);
    for (const look of ['blue', 'Dark', 'constructor', '']) {
      const page = opened(GAME, { system, look }), [auto, sun] = lookButtons(page);
      assert.deepEqual(lookOn(page), [system, look, AUTO]);
      page.click(sun);
      assert.deepEqual(lookOn(page), LIGHT);
      page.click(auto);
      assert.deepEqual(lookOn(page), [system, null, AUTO]);
    }
  }
});

test('as the system changes under the open page, the look follows on Auto, and one that was chosen stays', () => {
  // The system turns dark, then light again.
  const changed = page => ['dark', 'light'].map(system => (page.setSystem(system), lookOn(page).toSpliced(1, 1)));
  const follows = [['dark', AUTO], ['light', AUTO]];
  const [light, dark] = [['light', SUN], ['dark', MOON]].map(stays => [stays, stays]);
  for (const blocked of [false, true]) {  // also where nothing can be remembered
    const page = opened(GAME, { blocked }), [auto, sun, moon] = lookButtons(page);
    assert.deepEqual(changed(page), follows);
    page.click(moon);
    assert.deepEqual(changed(page), dark);
    page.click(auto);
    assert.equal(lookOn(page)[0], 'light');  // at once, not only as the system changes
    page.click(sun);
    assert.deepEqual(changed(page), light);
    page.click(auto);
    assert.deepEqual(changed(page), follows);
  }
  for (const [look, wanted] of [['light', light], ['dark', dark]]) assert.deepEqual(changed(opened(GAME, { look })), wanted);
});

test('where the browser cannot say what the system is set to, Auto is light, and the switch works', () => {
  const page = opened(GAME, { system: null }), [auto, , moon] = lookButtons(page);
  assert.deepEqual(lookOn(page), ['light', null, AUTO]);
  page.click(moon);
  assert.deepEqual(lookOn(page), DARK);
  page.click(auto);
  assert.deepEqual(lookOn(page), ['light', null, AUTO]);
});

test('with the storage blocked, the switch works for as long as the page is open', () => {
  for (const system of SYSTEMS) {
    const page = opened(GAME, { system, blocked: true, look: 'dark' }), [auto, sun, moon] = lookButtons(page);
    const now = () => lookOn(page).toSpliced(1, 1);
    assert.deepEqual(now(), [system, AUTO]);
    for (const [button, ...wanted] of [[moon, 'dark', MOON], [sun, 'light', SUN], [auto, system, AUTO]]) {
      page.click(button);
      assert.deepEqual(now(), wanted);
    }
  }
});

test('the look and the team have nothing to do with each other', () => {
  const page = opened(DATA, { hash: linkTo(T) }), [auto, , moon] = lookButtons(page);
  const now = () => [page.window.location.hash, page.kept(), ...['verdict', 'team', 'ticks'].map(page.says)];
  for (const change of [() => {}, () => (page.click(page.find('speed', 3)), page.fill('300'))]) {
    change();
    for (const button of [moon, auto, moon]) {
      const before = now();
      page.click(button);
      assert.deepEqual(now(), before);
    }
    assert.deepEqual(lookOn(page), DARK);
  }
  assert.deepEqual([page.kept(), page.window.location.hash], [at(3, 300), linkTo(at(3, 300))]);
  assert.deepEqual(lookOn(opened(DATA, { hash: page.window.location.hash })), ['light', null, AUTO]);
});

test('each button of the switch says what it is for, in its tooltip and to a screen reader', () => {
  const page = opened(GAME), buttons = lookButtons(page), says = ['Light or dark, as the system is set', 'Light', 'Dark'];
  assert.deepEqual(['role', 'aria-label'].map(name => page.part('look').getAttribute(name)), ['group', 'Look']);
  assert.deepEqual(buttons.map(button => button.getAttribute('aria-label') ?? button.textContent), ['Auto', 'Light', 'Dark']);
  for (const button of buttons) {
    assert.ok(button.all(isA('svg')).every(drawn => drawn.getAttribute('aria-hidden') === 'true'));
    page.hover(button.first(() => true) ?? button);  // on what is drawn there, too
    assert.equal(tipOf(page), says[buttons.indexOf(button)]);
  }
  page.document.focus(null);
  for (const said of says) {
    page.tab();
    assert.equal(tipOf(page), said);
  }
});
