const test = require('node:test');
const assert = require('node:assert/strict');
const YABU = require('../engine.js');
const PAGE = require('../page.js');
const GAME = require('../data.json');
const { DATA, picks, own, team, T, having, at, dataWith } = require('./helpers.js');

const count = (html, what) => html.split(what).length - 1;
// What a reader sees of some HTML, and the tooltips it holds.
const plain = text => text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
  .replace(/&amp;/g, '&');
const text = html => plain(html.replace(/<[^>]*>/g, ''));
const tips = html => [...html.matchAll(/data-tip="([^"]*)"/g)].map(([, tip]) => plain(tip));
const rowsOf = html => html.split('<tr').slice(1);
const slotsOf = champion => champion.skills.map(set => set.map(pick => pick.skill));

const verdict = (data, given) => PAGE.verdictHtml(data, given, YABU.judge(data, given));
const ticks = (data, given) => PAGE.ticksHtml(data, given, YABU.judge(data, given));
const skill = (data, name, slot, form = 0) => YABU.champion(data, name).forms[form].skills.find(s => s.slot === slot);

test('short names, numbered where two would read the same', () => {
  assert.deepEqual(PAGE.labels(DATA, T), ['Fast', 'Hits 1', 'Hits 2', 'Hits 3', 'Second', 'Clock']);
  const sentinels = team(['Sentinel', 100], ['Sunken Sentinel', 100]);  // two champions, one short name
  assert.deepEqual(PAGE.labels(GAME, sentinels), ['Sentinel 1', 'Sentinel 2']);
});

test('a champion comes with no gear and its best skill picked', () => {
  const twice = picks(['A3'], ['A3']);
  assert.deepEqual(PAGE.fresh(DATA, 'Hits', 330), own('Hits', 330, twice, { crit: true }));
  assert.deepEqual(PAGE.fresh(DATA, 'Second', 304), own('Second', 304, twice));
  for (const [name, slots] of [
    ['Fast', ['A3', 'A1']],  // the A1 on its Extra Turn
    ['Cut', ['A2']],
    ['Lead', ['A2']],        // neither Increase SPD nor an Extra Turn alone
    ['Late', []],
    ['Gift', []],            // it fills one ally's alone
  ]) assert.deepEqual(slotsOf(PAGE.fresh(DATA, name, 300)), [slots, slots], name);

  const luckier = dataWith({ Late: ({ forms: [{ skills }] }) => {
    skills[1].does = [{ do: 'fill', part: 0.2, to: 'all', crits: 1 }];
  } });
  assert.deepEqual(slotsOf(PAGE.fresh(luckier, 'Late', 300)), [[], []]);  // it fills only where every hit is critical
});

test("a second form's speed comes by the difference, and only where there is one", () => {
  assert.deepEqual([300, 5, 700].map(speed => PAGE.fresh(DATA, 'Twin', speed).speed2), [290, 1, 690]);
  assert.ok(!('speed2' in PAGE.fresh(DATA, 'Hits', 300)));
  assert.ok(!('speed2' in PAGE.fresh(GAME, 'Arne the White', 300)));  // 115 in both
  assert.equal(PAGE.fresh(GAME, 'Frolni the Mechanist', 695).speed2, 700);
});

test('a skill for one ally comes with the first it can go to', () => {
  const data = dataWith({ Cut: ({ forms: [{ skills }] }) => Object.assign(skills[1], {
    aim: 'other ally', does: [{ do: 'cut', turns: null, to: 'target' }],
  }) });
  const on = (...where) => PAGE.fresh(data, 'Cut', 300, ...where).skills[0];
  assert.deepEqual([on(0, 6), on(2, 6)], [[{ skill: 'A2', on: 1 }], [{ skill: 'A2', on: 0 }]]);
  assert.deepEqual([on(0, 1), on()], [[], []]);  // alone, it has nobody

  const gift = PAGE.pick(DATA, own('Gift', 300, picks()), 1, 0, 'A2', 0, 3);
  assert.deepEqual(gift.skills, [[], [{ skill: 'A2', on: 1 }]]);
  assert.equal(PAGE.pick(DATA, own('Gift', 300, picks()), 0, 0, 'A2', 0, 1).skills[0].length, 0);
  assert.deepEqual(PAGE.pick(GAME, own('Djamarsa', 300, picks()), 0, 0, 'A2', 0, 1).skills[0], [{ skill: 'A2', on: 0 }]);
});

// What a champion's picks are after some clicks, each [set, n, slot].
const clicked = (data, champion, ...clicks) => slotsOf(clicks.reduce(
  (own, [set, n, slot]) => PAGE.pick(data, own, set, n, slot, 0, 6), champion));

test('picking a skill, and clearing it', () => {
  const fast = own('Fast', 333, picks(['A3', 'A2'], ['A3', 'A2']));
  const before = structuredClone(fast);
  assert.deepEqual(clicked(DATA, fast, [0, 0, 'A3']), [[], ['A3', 'A2']]);
  assert.deepEqual(clicked(DATA, fast, [1, 1, 'A2']), [['A3', 'A2'], ['A3']]);
  assert.deepEqual(clicked(DATA, fast, [0, 1, 'A1']), [['A3', 'A1'], ['A3', 'A2']]);
  assert.deepEqual(clicked(DATA, fast, [0, 0, 'A2']), [['A2'], ['A3', 'A2']]);  // no Extra Turn, no second pick
  assert.deepEqual(clicked(DATA, fast, [0, 0, 'A2'], [0, 0, 'A3']), [['A3', 'A1'], ['A3', 'A2']]);
  assert.deepEqual(clicked(DATA, own('Fast', 333, picks()), [1, 0, 'A3'], [1, 1, 'A3']), [[], ['A3', 'A3', 'A1']]);
  assert.deepEqual(fast, before);
});

test('one skill with an Extra Turn in place of another keeps what follows', () => {
  const data = dataWith({ Fast: ({ forms: [{ skills }] }) => { skills[1].does = [{ do: 'extra' }]; } });
  assert.deepEqual(clicked(data, own('Fast', 333, picks(['A3', 'A1'])), [0, 0, 'A2']), [['A2', 'A1'], []]);
});

test('after a Morph the picks are of the other form', () => {
  const twin = (...sets) => own('Twin', 300, picks(...sets));
  assert.deepEqual(clicked(DATA, twin([]), [0, 0, 'A2']), [['A2', 'A1'], []]);
  assert.deepEqual(clicked(DATA, twin([]), [0, 0, 'A2'], [0, 1, 'A3']), [['A2', 'A3', 'A1'], []]);  // there and back
  assert.deepEqual(clicked(DATA, twin(['A2', 'A1']), [1, 0, 'A3']), [['A2', 'A1'], ['A3', 'A1']]);
  // A pick made for one form doesn't turn into the other's skill of that slot.
  assert.deepEqual(clicked(DATA, twin(['A2', 'A1'], ['A2']), [0, 0, 'A2']), [[], []]);
  assert.deepEqual(clicked(DATA, twin([], ['A1']), [0, 0, 'A2']), [['A2', 'A1'], []]);
  assert.deepEqual(clicked(DATA, twin(['A2', 'A1'], ['A2']), [0, 1, 'A2']), [['A2', 'A2'], ['A2']]);
  assert.deepEqual(clicked(DATA, twin(['A2', 'A1']), [0, 0, 'A3']), [['A2', 'A1'], []]);  // no such skill
});

test('whatever is clicked, the team can be played', () => {
  for (const { name, forms } of GAME.champions) {
    if (forms.length === 1 && !forms[0].skills.some(s => /ally/.test(s.aim))) continue;
    let given = PAGE.change(GAME, PAGE.DEFAULT, { do: 'name', i: 1 }, name);
    for (let step = 0; step < 60; step++) {
      const set = step % 2, sets = given.champions[1].skills;
      const n = step % 3 % (sets[set].length + 1), slot = `A${1 + step * 7 % 4}`;
      given = PAGE.change(GAME, given, { do: 'pick', i: 1, set, n, slot }) ?? given;
      assert.equal(YABU.problem(GAME, given), null, `${name}: ${JSON.stringify(given.champions[1].skills)}`);
    }
  }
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
  assert.deepEqual(change({ do: 'pick', i: '1', set: '1', n: '0', slot: 'A3' }), having(1, { skills: picks(['A3']) }));
  const gift = having(1, { name: 'Gift', skills: [[{ skill: 'A2', on: 0 }], []] });
  const moved = change({ do: 'on', i: '1', set: '0', n: '0' }, '4', gift);
  assert.deepEqual(moved.champions[1].skills, [[{ skill: 'A2', on: 4 }], []]);
});

test('a speed counts only as a whole number from 1 to 700', () => {
  const typed = value => PAGE.change(DATA, T, { do: 'speed', i: '1' }, value);
  for (const [value, speed] of [['1', 1], ['47', 47], ['700', 700]]) assert.deepEqual(typed(value), at(1, speed));
  for (const value of ['', ' ', '0', '701', '-5', '330.5', 'x', 'Infinity']) assert.equal(typed(value), null, value);
});

test('the second speed moves with the first, and alone', () => {
  const twin = having(1, { name: 'Twin', speed: 300, speed2: 270, skills: picks() });
  const speeds = (what, value) => {
    const { speed, speed2 } = PAGE.change(DATA, twin, { do: what, i: '1' }, value).champions[1];
    return [speed, speed2];
  };
  assert.deepEqual([speeds('speed', '310'), speeds('speed', '3')], [[310, 280], [3, 1]]);
  assert.deepEqual(speeds('speed2', '333'), [300, 333]);
});

test('a champion swapped for another: its own defaults, the old speed', () => {
  const swap = (i, name) => PAGE.change(DATA, T, { do: 'name', i }, name);
  assert.deepEqual(swap(1, 'Hitter'), having(1, PAGE.fresh(DATA, 'Hitter', 330)));  // it has no A3
  assert.deepEqual(slotsOf(swap(0, 'Glad').champions[0]), [[], []]);
  assert.equal(swap(0, 'Glad').champions[0].journal, 0);
  assert.equal(swap(0, 'Fast'), T);  // the same one keeps its gear and picks
  assert.equal(swap(0, 'Nobody'), null);
  assert.deepEqual([swap(0, 'Glad').leader, swap(0, 'Lead').leader, swap(1, 'Glad').leader], [null, 0, 0]);
});

test('names as they are typed', () => {
  const found = typed => PAGE.named(GAME, typed)?.name;
  assert.equal(found('gnut'), 'Gnut');
  assert.equal(found(" ash'nar  dragonsoul"), 'Ash’nar Dragonsoul');
  assert.equal(found('lyssan'), 'Lyssandra');            // only one has that in its name
  assert.equal(found('acolyte'), 'Acolyte');             // and not the Acolyte of the Slither
  assert.deepEqual([found('the'), found(''), found('Nobody')], [undefined, undefined, undefined]);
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
  assert.equal(text(verdict(DATA, team(['Lead', 100]))),
    'Fails: 0 of 18 HP% hits before the boss moves: the skills picked have no more');
  const close = { ...YABU.judge(DATA, T), ahead: 0.01 };
  assert.ok(text(PAGE.verdictHtml(DATA, T, close)).includes('the last one less than 0.1 ahead of it'));
});

test('what is not counted, with its text to read', () => {
  assert.ok(!verdict(DATA, T).includes('Not counted'));
  const html = verdict(DATA, team(['Luck', 500, 'A2'], ['Luck', 400]));
  assert.ok(text(html).includes(
    "Not counted, may change the turns: Luck 1's Aura [P], Luck 2's Aura [P], Luck 1's Gamble"));
  assert.deepEqual(tips(html), ['Perhaps.', 'Perhaps.', 'Maybe.']);
});

test('who stands at the edge of what works', () => {
  const said = 'The game lists speeds without their fraction, so this can go either way.';
  const edge = given => text(verdict(DATA, given)).match(/At the edge of what works: .*/)?.[0];
  assert.equal(edge(T), undefined);
  assert.equal(edge(at(1, 314)), `At the edge of what works: Hits 1. ${said}`);
  assert.equal(edge(at(1, 456)), `At the edge of what works: Hits 1, Clock. ${said}`);  // then Clock can't be any slower
  assert.equal(edge(at(3, 300)), undefined);  // a team that fails

  // A lone hitter works from 11 up. 700 is the most there is, and no edge.
  const data = dataWith({ Hitter: ({ forms: [{ skills }] }) => { skills[1].does[0].count = 18; } });
  const alone = speed => verdict(data, team(['Hitter', speed, 'A2']));
  assert.deepEqual([11, 12, 700].map(speed => alone(speed).includes('At the edge')), [true, false, false]);
  assert.ok(!verdict(data, team(['Hitter', 500, 'A2'], ['Late', 1])).includes('At the edge'));  // nor is 1 one
});

test('the speeds that work, or the one that mends', () => {
  assert.deepEqual([[314, 456], [314, null], [314, 314]].map(range => text(PAGE.worksHtml(true, range))),
    ['314–456', '314+', '314']);
  assert.deepEqual([314, null].map(speed => text(PAGE.worksHtml(false, speed))), ['fixed at 314', '']);
});

test('the ticks', () => {
  const html = ticks(DATA, T), [head, ...rows] = rowsOf(html);
  assert.equal(rows.length, 14);
  assert.ok(head.includes('<b>Hits 1</b> 330 (355.4)') && head.includes('<b>Boss</b> 340'));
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
  const data = { ...DATA, images: { haste15: 'data:fifteen', haste30: 'data:thirty', invigorated: 'data:gem' } };
  const rows = rowsOf(ticks(data, team(['Lead', 500, 'A3'], ['Late', 290, 'A2'])));
  assert.ok(!rows[3].includes('data:thirty') && rows[4].includes('data:thirty') && !rows[4].includes('data:fifteen'));
  assert.ok(tips(rows[4]).includes('Increase SPD 30%, 2 more turns'));
  assert.ok(tips(rows[7]).includes('Increase SPD 30%, 1 more turn'));
  assert.ok(rowsOf(ticks(data, team(['Late', 500, 'A2'])))[4].includes('data:fifteen'));
  assert.ok(text(rows[1]).includes('35.0'));

  // A hair short of 100 gives no turn, so it doesn't read as 100.
  const exact = rowsOf(ticks(DATA, team(['Lead', 500, 'A2'])));
  assert.ok(text(exact[5]).includes('99.9') && !text(exact[5]).includes('100.0'));
});

test('a planned skill still on cooldown is named, in red', () => {
  const html = ticks(DATA, team(['Lead', 500, 'A2', 'A2']));
  const off = rowsOf(html).filter(row => /class="[^"]*\boff\b/.test(row));
  assert.equal(off.length, 4);
  assert.ok(off.every(row => text(row).includes('Lead A1 (A2 on cooldown)')));
});

test('what a turn did, in words', () => {
  const said = given => text(ticks(DATA, given));
  assert.ok(said(team(['Cut', 500, 'A2'])).includes('Cut A2: cooldowns cut by 2'));
  const twin = crit => having(0, { crit }, team(['Twin', 500, 'A2', 'A2']));
  assert.ok(said(twin(true)).includes('Twin Morph, A2: fill, 3 hits (3 of 18)'));
  assert.ok(said(twin(false)).includes('Twin Morph, A2: 3 hits (3 of 18)'));  // no crits, no fill
  const one = dataWith({ Hitter: ({ forms: [{ skills }] }) => { skills[1].does[0].count = 1; } });
  assert.ok(text(ticks(one, team(['Hitter', 500, 'A2']))).includes('Hitter A2: 1 hit (1 of 18)'));
});

test("a skill's tooltip", () => {
  assert.equal(PAGE.skillTip(skill(DATA, 'Hits', 'A3')),
    "Smash\nTurn Meter fill: none\nMAX HP damage: 10% of the target's MAX HP per hit, 3 hits");
  assert.equal(PAGE.skillTip(skill(DATA, 'Fast', 'A3')),
    'Rush\nTurn Meter fill: 30% to everyone\nMAX HP damage: none\n' +
    'Also: 30% Increase SPD to everyone for 2 turns, an Extra Turn');
  const none = 'Turn Meter fill: none\nMAX HP damage: none', fills = 'Turn Meter fill: 20% to everyone else';
  for (const [data, name, slot, form, tip] of [
    [DATA, 'Hits', 'A1', 0, `Hit\n${none}`],
    [DATA, 'Clock', 'A3', 0, `Wind Back\n${fills}\nMAX HP damage: none\nAlso: resets everyone else's cooldowns`],
    [DATA, 'Cut', 'A2', 0, `Shorten\n${none}\nAlso: cuts everyone else's cooldowns by 2 turns`],
    [DATA, 'Gift', 'A2', 0, 'Present\nTurn Meter fill: 50% to another ally\nMAX HP damage: none'],
    [DATA, 'Late', 'A2', 0, `Nudge\n${none}\nAlso: 15% Increase SPD to everyone for 1 turn`],
    [DATA, 'Twin', 'A2', 0, `Change\n${none}\nAlso: the other form, with an Extra Turn`],
    [DATA, 'Twin', 'A2', 1, 'Bite\nTurn Meter fill: 15% to itself for each of 3 critical hits\n' +
      "MAX HP damage: 5% of the target's MAX HP per hit, 3 hits"],
    [DATA, 'Luck', 'A2', 0, `Gamble\n${none}\nDoes something that isn't counted: Maybe.`],
  ]) assert.equal(PAGE.skillTip(skill(data, name, slot, form)), tip);
  assert.ok(PAGE.skillTip(skill(GAME, 'Sydax King-killer', 'A2')).includes(
    "MAX HP damage: 3.5% of the target's MAX HP per hit, 2 hits"));  // the two are listed apart
  assert.ok(PAGE.skillTip(skill(GAME, 'Astralith', 'A1')).includes('15% to everyone on a critical hit'));
  assert.ok(PAGE.skillTip(skill(GAME, 'Deephook Nagis', 'A2')).includes('15% to another ally, 15% to itself'));
  assert.ok(PAGE.skillTip(skill(GAME, 'Xiloco the Encrusted', 'A2')).includes("cuts an ally's cooldowns by 2 turns"));
});

test('every column says what it is', () => {
  for (const html of [PAGE.teamHtml(DATA, T), ticks(DATA, T)]) {
    const heads = html.match(/<th\b[^>]*>/g);
    assert.ok(heads.length >= 9 && heads.every(head => /data-tip="[^"]{20,}"/.test(head)));
  }
  assert.ok(tips(PAGE.teamHtml(DATA, T)).some(tip => tip.includes('without their fraction')));
});

test('every control says what it is', () => {
  const twin = having(2, { name: 'Twin', speed2: 300, skills: [[], []] });
  const whole = having(1, { name: 'Gift', skills: [[{ skill: 'A2', on: 0 }], []] }, twin);
  const html = PAGE.teamHtml(DATA, whole);
  const controls = html.match(/<(input|select|button)\b[^>]*>/g);
  assert.ok(controls.length > 50);
  for (const control of controls) assert.match(control, /(aria-label|data-tip)="[^"]+"/);
  for (const control of PAGE.fightHtml(DATA, whole).match(/<label\b[^>]*>/g)) assert.match(control, /data-tip="[^"]+"/);
});

test("the team's table", () => {
  const html = PAGE.teamHtml(DATA, T), [head, ...rows] = rowsOf(html);
  assert.deepEqual([rows.length, count(head, '<th')], [6, 10]);
  for (const row of rows) assert.equal(count(row, '<td'), 10);
  assert.ok(rows[1].includes('value="330"') && text(rows[1]).includes('355.4'));
  assert.equal(count(rows[0], 'aria-pressed="true"'), 4);
  assert.equal(count(rows[0], '>then<'), 2);
  assert.equal(count(rows[4], 'aria-pressed="true"'), 1);
  assert.equal(count(html, 'data-do="speed2"'), 0);

  const both = having(0, { name: 'Twin', speed2: 320, skills: picks(['A2', 'A2']) });
  const [, twin] = rowsOf(PAGE.teamHtml(DATA, both));
  assert.ok(twin.includes('data-do="speed2"') && twin.includes('value="320"') && twin.includes('>Morph</button>'));
  assert.ok(text(twin).includes('other form'));  // where the second set starts
  const same = team(['Arne the White', 300]);
  assert.ok(!PAGE.teamHtml(GAME, same).includes('data-do="speed2"'));
});

test('a skill for one ally has a menu of whom, or nobody to go to', () => {
  const gift = (...others) => ({ ...team(['Gift', 300], ...others) });
  const three = having(0, { skills: [[{ skill: 'A2', on: 2 }], []] }, gift(['Hits', 300], ['Hits', 300]));
  const menu = PAGE.teamHtml(DATA, three).match(/<select data-do="on".*?<\/select>/)[0];
  assert.equal(text(menu.replace(/<\/option>/g, ' ')).trim(), 'Hits 1 Hits 2');
  assert.ok(menu.includes('<option value="2" selected>'));
  assert.ok(!PAGE.teamHtml(DATA, gift(['Hits', 300])).includes('data-do="on"'));
  assert.equal(count(PAGE.teamHtml(DATA, gift(['Hits', 300])), 'aria-disabled'), 0);
  assert.equal(count(PAGE.teamHtml(DATA, gift()), 'aria-disabled'), 2);  // before the reset, and after it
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
});

test('the champions to pick from', () => {
  const [groups, everyone] = PAGE.listsHtml(GAME).split('<datalist').slice(1);
  assert.ok(groups.includes('id="groups"') && everyone.includes('id="everyone"'));
  assert.equal(count(groups, '<option'), 80 + 16 + 17);
  assert.equal(count(everyone, '<option'), 1038);
  assert.ok(groups.indexOf('value="Arbiter"') < groups.indexOf('value="Gnut"'));
  assert.ok(groups.indexOf('value="Gnut"') < groups.lastIndexOf('value="Prince Kymar"'));
  // Some browsers show the label in place of the value, so it holds the name too.
  const labels = [...plain(groups).matchAll(/<option value="([^"]+)" label="([^"]+)">/g)];
  assert.equal(labels.length, count(groups, '<option'));
  for (const [, name, label] of labels) assert.ok(label.startsWith(`${name}: `) && label.length > name.length + 2, label);
  for (const [name, group] of [['Arbiter', 'fills Turn Meters'], ['Gnut', 'HP% hits'], ['Prince Kymar', 'cuts cooldowns']]) {
    assert.ok(groups.includes(`<option value="${name}" label="${name}: ${group}">`));
  }
  assert.ok(plain(everyone).includes('value="Ash’nar Dragonsoul" label="Ash\'nar Dragonsoul"'));  // to type it plainly
});

test('names and texts come out escaped, wherever they stand', () => {
  const [name, line] = ['<b>&"\'', '"><i>'];
  const data = dataWith({
    Luck: luck => {
      Object.assign(luck, { name, short: name, aura: { part: 0.2, faction: line }, faction: line, groups: ['hits'] });
      Object.assign(luck.forms[0].passives[0], { unsure: line, text: line });
      Object.assign(luck.forms[0].skills[1], { name: line, text: line, does: [{ do: 'hits', count: 3, part: 0.1 }] });
    },
  });
  const given = { ...team([name, 300, 'A2'], [name, 301]), leader: 0, boss: 'Brutal' };
  const all = [PAGE.teamHtml(data, given), PAGE.fightHtml(data, given), verdict(data, given), ticks(data, given),
    PAGE.listsHtml(data)];
  for (const html of all) {
    assert.ok(html.includes('&lt;b&gt;&amp;&quot;&#39;'));
    assert.ok(!html.includes('<i>') && !html.includes(name));
  }
});

test('a team in a link, there and back', () => {
  assert.deepEqual(PAGE.decode(DATA, PAGE.encode(T)), T);
  assert.match(PAGE.encode(T), /^1[\w-]+$/);
  const data = dataWith({ Twin: twin => { twin.name = 'Ash’nar'; } });
  const twin = having(1, { name: 'Ash’nar', speed2: 300, skills: picks(['A2', 'A2'], ['A3', 'A1']) });
  assert.deepEqual(PAGE.decode(data, PAGE.encode(twin)), twin);
  const gift = having(1, { name: 'Gift', skills: [[], [{ skill: 'A2', on: 3 }]] });
  assert.deepEqual(PAGE.decode(DATA, PAGE.encode(gift)), gift);
});

test('a link that cannot be read gives no team', () => {
  const link = PAGE.encode(T);
  for (const bad of ['', '1', '1%%%', '1é', link.slice(0, -9), link.slice(0, 40), link.slice(1), '2' + link.slice(1),
    PAGE.encode(having(1, { name: 'Nobody' })), PAGE.encode(at(1, 701)), PAGE.encode(null),
    '1' + Buffer.from('"\xff"', 'latin1').toString('base64url')]) assert.equal(PAGE.decode(DATA, bad), null, bad);
});

test('a link brings only what a team has', () => {
  const extra = having(1, { nick: '<b>', skills: [[{ skill: 'A3', on: 2, note: 'x' }], [{ skill: 'A3' }]] });
  assert.deepEqual(PAGE.decode(DATA, PAGE.encode({ ...extra, title: 'x' })), T);
  assert.equal(PAGE.decode(DATA, PAGE.encode({ ...T, leader: 1 })).leader, null);  // one with no aura
  // The page shows a second speed where the base speeds differ, so it is there then, and only then.
  const twin = having(1, { name: 'Twin', skills: picks() });
  assert.equal(PAGE.decode(DATA, PAGE.encode(twin)).champions[1].speed2, 320);
  const same = { ...team(['Arne the White', 300]), boss: 'Hard' };
  assert.ok(!('speed2' in PAGE.decode(GAME, PAGE.encode(having(0, { speed2: 200 }, same))).champions[0]));
});

test('the team the page opens with', () => {
  const [linked, stored] = [at(1, 340), at(1, 341)];
  const link = '#' + PAGE.encode(linked), json = JSON.stringify(stored);
  const open = (hash, stored) => PAGE.open(DATA, hash, stored, T);
  assert.deepEqual(open(link, json), { team: linked, note: null });
  assert.deepEqual(open('', json), { team: stored, note: null });
  assert.deepEqual(open('', null), { team: T, note: null });
  assert.deepEqual(open('', '{"boss"'), { team: T, note: null });
  assert.deepEqual(open('', JSON.stringify(at(1, 0))), { team: T, note: null });
  const [last, own] = [open(link.slice(0, 50), json), open('#x', null)];
  assert.deepEqual([last.team, own.team], [stored, T]);
  for (const { note } of [last, own]) assert.match(note, /link couldn't be read/);
});

test('the default team works', () => {
  assert.equal(YABU.problem(GAME, PAGE.DEFAULT), null);
  const judged = YABU.judge(GAME, PAGE.DEFAULT);
  assert.ok(judged.works && judged.hits === 18 && judged.ahead.toFixed(1) === '5.6');
  assert.deepEqual(PAGE.decode(GAME, PAGE.encode(PAGE.DEFAULT)), PAGE.DEFAULT);
});

// As much of a browser as the page needs: its parts by id, with how often each was drawn; which control has the focus; and
// a user who does things to controls.
function browser({ hash = '', stored = null, blocked = false } = {}) {
  const parts = new Map(), heard = {}, store = new Map(stored ? [['yabu', stored]] : []);
  const refuse = () => { throw new Error('blocked'); };
  function part(id) {
    let html = '';
    if (!parts.has(id)) parts.set(id, {
      drawn: 0, focused: 0, style: {}, textContent: '',
      get innerHTML() { return html; },
      set innerHTML(next) { html = next; this.drawn++; },
      contains: control => control?.inside === id,
      focus() { this.focused++; },
    });
    return parts.get(id);
  }
  const listen = (type, listener) => (heard[type] ??= []).push(listener);
  const document = { activeElement: null, getElementById: part, addEventListener: listen };
  const window = {
    location: { hash }, addEventListener: listen,
    history: { replaceState: (state, title, url) => blocked ? refuse() : void (window.location.hash = url) },
    get localStorage() {
      if (blocked) refuse();
      return { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) };
    },
  };
  // A control within a part of the page.
  const control = (inside, dataset, value) => ({
    inside, dataset, value, id: dataset.do, tagName: dataset.do === 'pick' || dataset.do === 'gem' ? 'BUTTON' : 'INPUT',
    setAttribute(name, value) { this[name] = value; },
    removeAttribute(name) { delete this[name]; },
    getAttribute: () => null,
    matches: () => false,
    closest(selector) { return selector.includes('data-do') ? this : null; },
  });
  function does(type, target) {
    if (type === 'focusin') document.activeElement = target;
    if (type === 'focusout') document.activeElement = null;
    for (const listener of heard[type] ?? []) listener({ type, target });
  }
  const types = (field, ...values) => values.forEach(value => { field.value = value; does('input', field); });
  const kept = () => store.has('yabu') ? JSON.parse(store.get('yabu')) : null;
  return { document, window, part, control, does, types, kept, says: id => text(part(id).innerHTML) };
}
function opened(data, options) {
  const page = browser(options);
  PAGE.start(page.document, page.window, data);
  return page;
}
const linkTo = given => '#' + PAGE.encode(given);

test('the page opens drawn, with its team in the address', () => {
  const page = opened(DATA, { hash: linkTo(T) });
  assert.ok(page.says('verdict').startsWith('Works: all 18'));
  assert.equal(rowsOf(page.part('ticks').innerHTML).length, 15);
  assert.equal(page.says('works-1'), '314–456');
  assert.equal(page.kept(), null);  // a link opened isn't yet a team typed here
  const own = opened(GAME);
  assert.equal(own.window.location.hash, linkTo(PAGE.DEFAULT));
});

test('a speed typed digit by digit: what is typed stays, all else follows', () => {
  const page = opened(DATA, { hash: linkTo(T) });
  const field = page.control('speed-3', { do: 'speed', i: '3' }, '324');
  page.does('focusin', field);
  const drawn = page.part('speed-3').drawn;
  page.types(field, '3', '30', '300');
  assert.equal(page.part('speed-3').drawn, drawn);
  assert.equal(page.says('verdict'), 'Fails: 15 of 18 HP% hits before the boss moves (Hits 3 lands 3 of 6)');
  assert.deepEqual([page.says('works-3'), page.says('works-1'), page.says('aura-3')], ['fixed at 314', '', '325.4']);
  assert.equal(page.window.location.hash, linkTo(at(3, 300)));
  assert.deepEqual(page.kept(), at(3, 300));
});

test('a speed emptied or out of range is marked, and the last good one counts', () => {
  const page = opened(DATA, { hash: linkTo(T) });
  const field = page.control('speed-1', { do: 'speed', i: '1' }, '330');
  page.does('focusin', field);
  page.types(field, '331');
  const now = () => [page.part('verdict'), page.part('ticks'), page.part('works-1')].map(part => part.drawn);
  const before = now();
  for (const value of ['', '0', '3310', '3.5']) {
    page.types(field, value);
    assert.equal(field['aria-invalid'], true, value);
    assert.equal(field['data-tip'], 'This has to be a whole number from 1 to 700. Until then, 331 counts.');
  }
  assert.deepEqual(now(), before);
  assert.deepEqual(page.kept(), at(1, 331));
  page.does('focusout', field);  // the field shows the speed that counts again
  assert.deepEqual([field.value, field['aria-invalid'], field['data-tip']], [331, false, undefined]);
});

test("a second form's speed keeps its distance while the first is typed", () => {
  const twin = having(1, { name: 'Twin', speed: 330, speed2: 300, skills: picks() });
  const page = opened(DATA, { hash: linkTo(twin) });
  const field = page.control('speed-1', { do: 'speed', i: '1' }, '330');
  page.does('focusin', field);
  page.types(field, '3', '34', '', '345');
  assert.ok(page.part('speed2-1').innerHTML.includes('value="315"'));
  assert.equal(page.kept().champions[1].speed2, 315);
});

test('with the address and the storage blocked, all else works', () => {
  const page = opened(GAME, { blocked: true });
  assert.ok(page.says('verdict').startsWith('Works: all 18'));
  const field = page.control('speed-3', { do: 'speed', i: '3' }, '350');
  page.does('focusin', field);
  page.types(field, '300');
  assert.ok(page.says('verdict').startsWith('Fails: 15 of 18'));
});

test('a champion picked by name: its row follows, but for the field itself', () => {
  const page = opened(DATA, { hash: linkTo(T) });
  const field = page.control('name-0', { do: 'name', i: '0' }, 'Fast');
  page.does('focusin', field);
  assert.deepEqual([field.value, field.placeholder, field.list], ['', 'Fast', 'groups']);  // so that the groups show
  const drawn = page.part('name-0').drawn;
  page.types(field, 'Gl');
  assert.deepEqual([field.list, field['aria-invalid']], ['everyone', false]);
  assert.deepEqual(page.kept(), null);
  page.types(field, 'Glad');
  assert.equal(page.part('name-0').drawn, drawn);
  assert.deepEqual([page.kept().champions[0].name, page.kept().leader], ['Glad', null]);
  assert.ok(!page.part('before-0').innerHTML.includes('A3'));
  assert.equal(page.says('leader'), 'none');

  page.does('mousedown', field);  // a click for the list again
  assert.deepEqual([field.value, field.placeholder, field.list], ['', 'Glad', 'groups']);
  page.types(field, 'Fast');  // the first one again before leaving the field: as if nothing had been typed
  assert.deepEqual(page.kept(), T);
  page.types(field, 'Zz');
  assert.equal(field['aria-invalid'], true);
  page.does('focusout', field);
  assert.deepEqual([field.value, field['aria-invalid']], ['Fast', false]);

  page.does('focusin', field);
  page.types(field, 'mag');
  page.does('change', field);  // Enter, or leaving the field
  assert.equal(page.kept().champions[0].name, 'Mage');
});

test('a click on a skill or a gem, which keeps the focus', () => {
  const page = opened(DATA, { hash: linkTo(T) });
  const skill = page.control('after-1', { do: 'pick', i: '1', set: '1', n: '0', slot: 'A3' });
  page.does('focusin', skill);
  page.does('click', skill);
  assert.deepEqual(slotsOf(page.kept().champions[1]), [['A3'], []]);
  assert.equal(page.part('pick').focused, 1);
  const gem = page.control('gems-1', { do: 'gem', i: '1', n: '1' });
  page.does('click', gem);
  assert.equal(page.kept().champions[1].gems, 1);
  assert.match(page.part('gems-1').innerHTML, /aria-checked="false".*aria-checked="true"/s);  // the second, as clicked
});

test('a link that cannot be read is said, until the team changes', () => {
  const page = opened(GAME, { hash: linkTo(T), stored: JSON.stringify(PAGE.DEFAULT) });
  assert.match(page.part('note').textContent, /couldn't be read/);
  const boss = page.control('boss', { do: 'boss' }, 'Hard');
  page.does('focusin', boss);
  page.types(boss, 'Hard');
  assert.equal(page.part('note').textContent, '');
  assert.equal(page.kept().boss, 'Hard');
});

test('a link pasted into the open page opens its team', () => {
  const page = opened(DATA, { hash: linkTo(T) });
  page.window.location.hash = linkTo(at(3, 300));
  page.does('hashchange');
  assert.ok(page.says('verdict').startsWith('Fails: 15 of 18') && page.part('team').innerHTML.includes('value="300"'));
  page.window.location.hash = '#1x';
  page.does('hashchange');
  assert.match(page.part('note').textContent, /couldn't be read/);
  assert.ok(page.part('team').innerHTML.includes('value="300"'));  // the team that was there stays
});
