const test = require('node:test');
const assert = require('node:assert/strict');
const YABU = require('../engine.js');
const {
  DATA, near, numbered, own, team, T, having, at, saying, gift, TIE, TIE_OF_THREE, dataWith, hitting, ALL_AT_ONCE,
} = require('./helpers.js');

const everyone = of => of.champions.map((_, i) => i);

// The data with all the hits at once, and with boosts of what some champions receive, made to bring turn meters within a
// hair of each other.
const receiving = parts => dataWith(Object.fromEntries(Object.entries(parts).map(([name, part]) =>
  [name, ({ forms: [{ passives }] }) => { passives.push({ boosts: 'received', part }); }])), ALL_AT_ONCE);

// Lead's fill brings Hitter to 100.0000003 on tick 4, and Cut at 250 to 99.9999998. The boss acts on tick 5, so Hitter has
// to go first.
const HAIR = receiving({ Hitter: 32.8000005 / 30 - 1 });
const hair = speed => ({ ...team(['Lead', 500, 'A2'], ['Hitter', 240, 'A2'], ['Cut', speed]), boss: 'Brutal' });

// After Reset's fill, Second at 260 is a millionth ahead of Cut on tick 4, the most that is still a tie. From 261 on it goes
// first, and its own fill gives Hitter a turn before the boss.
const EDGE = receiving({ Second: 0.09333338333333333, Cut: 0.09333333333333332 });
const edge = speed => ({
  boss: 'Brutal', leader: null, presence: 0,
  champions: [own('Reset', 490, ['A2'], { supersonic: true }), own('Second', speed, ['A3']), own('Hitter', 240, ['A2']),
    own('Cut', 260, [])],
});

// Teams in which others act on a champion's turn, or what comes hangs on the turns before it, each against a boss of its own
// speed. Hitter's A2, Nick's A1 and Shy's A3 land `count` hits each.
const against = (boss, count, given) => [{
  ...dataWith({
    Nick: ({ forms: [{ skills }] }) => { skills[0].does[0].count = count; },
    Shy: ({ forms: [{ skills }] }) => { skills[2].does.push({ do: 'hits', count, part: 0.1 }); },
  }, hitting(count)),
  bosses: { Easy: boss },
}, given];
const OUT_OF_TURN = [
  against(150, 3, having(1, { crit: true }, team(['Band', 340, 'A2', 'A4'], ['Nick', 390], ['Hitter', 280, 'A2']))),
  against(150, 6, saying(0, { on: 1, starts: 'A2' },
    team(['Usher', 290, 'A3', 'A2'], ['Hitter', 300, 'A2'], ['Hitter', 150, 'A2'], ['Reset', 170, 'A2']))),
  against(150, 9, team(['Long', 310, 'A3', 'A4'], ['Hitter', 320, 'A2'], ['Reset', 160, 'A2'])),
  against(150, 9, team(['Long', 310, 'A3', 'A2', 'A4'], ['Hitter', 320, 'A2'], ['Reset', 160, 'A2'])),
  against(200, 6, team(['Shy', 340, 'A3', 'A2'], ['Hitter', 430, 'A2'], ['Reset', 210, 'A2'])),
  against(150, 9, team(['Shy', 330, 'A2'], ['Shy', 170, 'A2', 'A3'], ['Hitter', 380, 'A2'], ['Reset', 160, 'A2'])),
];

test('a team that works, and one whose third hitter is too slow', () => {
  const good = YABU.judge(DATA, T);
  assert.ok(good.works && good.hits === 18 && good.ahead.toFixed(1) === '5.5' && good.ticks.length === 14);
  assert.deepEqual(good.short, []);
  const other = YABU.judge(DATA, at(1, 320));  // the second hitter goes first
  assert.ok(other.works && other.ahead.toFixed(1) === '3.3');
  const bad = YABU.judge(DATA, at(3, 300));
  assert.ok(!bad.works && bad.hits === 15 && bad.ahead === null);
  assert.deepEqual(bad.short, [{ who: 3, landed: 3, planned: 6 }]);
});

test('the speeds that work with the others as they are', () => {
  assert.deepEqual(everyone(T).map(i => YABU.worksAt(DATA, T, i)),
    [[331, 544], [314, 456], [314, 456], [314, 456], [151, 315], [130, 317]]);
  assert.equal(YABU.worksAt(DATA, at(3, 300), 0), null);
});

test('only the run of speeds around the present one counts', () => {
  assert.deepEqual([544, 545, 634, 635, 700].map(speed => YABU.judge(DATA, at(0, speed)).works),
    [true, false, false, true, true]);
  assert.deepEqual(YABU.worksAt(DATA, at(0, 650), 0), [635, null]);
});

test('the nearest speed that mends a failing team', () => {
  assert.deepEqual(everyone(T).map(i => YABU.fixedAt(DATA, at(3, 300), i)), [null, null, null, 314, null, null]);
  assert.equal(YABU.fixedAt(DATA, at(3, 469), 3), 456);
  assert.equal(YABU.fixedAt(DATA, at(3, 470), 3), 484);  // 456 is as near
  assert.equal(YABU.fixedAt(DATA, at(3, 471), 3), 484);
});

test('the speeds are those that a verdict at every one of them gives', () => {
  // The last hitter bites in its alt form, where it is 10 slower: it works from 312 to 415, and from 451 up.
  const twin = having(3, { name: 'Twin', crit: true, ...numbered('Twin', 'Morph', 'A2') });
  for (const [data, given] of [
    ...[T, at(1, 327), at(3, 470), having(2, { speed: 330 }, at(3, 330)), twin].map(given => [DATA, given]),
    ...[240, 250, 260].map(speed => [HAIR, hair(speed)]),
    ...[250, 261, 700].map(speed => [EDGE, edge(speed)]),
    ...OUT_OF_TURN,
  ]) {
    for (const i of everyone(given)) {
      const { speed } = given.champions[i];
      const works = [false];
      for (let tried = 1; tried <= 700; tried++) works.push(YABU.judge(data, having(i, { speed: tried }, given)).works);
      const above = works.indexOf(false, speed);
      const run = works[speed] ? [works.lastIndexOf(false, speed) + 1, above < 0 ? null : above - 1] : null;
      const nearest = [...works.keys()].filter(tried => works[tried])
        .sort((a, b) => Math.abs(a - speed) - Math.abs(b - speed) || b - a)[0] ?? null;
      assert.deepEqual([YABU.worksAt(data, given, i), YABU.fixedAt(data, given, i)], [run, nearest]);
    }
  }
});

test('few of the speeds are tried, as most can change nothing', () => {
  const given = at(3, 300);  // nothing mends it but the third hitter's speed, so the others' are searched to both ends
  for (const i of everyone(given)) {
    // Each fight reads the speeds of the others twice, and trying every speed on one side alone takes hundreds of fights.
    const other = i ? 0 : 1, watched = having(other, {}, given), { speed } = given.champions[other];
    let reads = 0;
    Object.defineProperty(watched.champions[other], 'speed', { get() { reads++; return speed; } });
    YABU.fixedAt(DATA, watched, i);
    assert.ok(reads > 0 && reads < 60, `${i}: ${reads}`);
  }
});

test('a champion a hair short of 100 has no turn yet, not even by a tie with one who is there', () => {
  const [short, over] = [250, 251].map(speed => YABU.judge(HAIR, hair(speed)));
  assert.ok(short.ticks[3].tm[2] < 100 && short.ticks[3].tm[1] > 100);
  near(short.ticks[3].tm[2], short.ticks[3].tm[1]);  // as near as those who tie
  assert.deepEqual([short.works, short.tied, short.ticks[3].who], [true, false, 1]);
  assert.deepEqual([over.works, over.tied, over.ticks[3].who], [false, false, 2]);
});

test('a speed is tried where it only just makes a tie', () => {
  assert.deepEqual([260, 261].map(speed => {
    const { works, tied } = YABU.judge(EDGE, edge(speed));
    return [works, tied];
  }), [[false, true], [true, false]]);
  assert.deepEqual([261, 700].map(speed => YABU.worksAt(EDGE, edge(speed), 1)), [[261, null], [261, null]]);
});

test('speeds up to 700, where a lone hitter only has to be faster than the boss', () => {
  const alone = speed => team(['Hitter', speed, 'A2']);
  assert.deepEqual(YABU.worksAt(ALL_AT_ONCE, alone(500), 0), [11, null]);  // at 10 it ties with the boss
  assert.deepEqual(YABU.worksAt(ALL_AT_ONCE, alone(700), 0), [11, null]);
  assert.equal(YABU.fixedAt(ALL_AT_ONCE, alone(1), 0), 11);
});

test('a speed that makes exactly 100 on paper is too slow', () => {
  // With 30 from the first champion on tick 3, the hitter has 100 on tick 4 at 250, and the boss acts on tick 5.
  const filled = speed => ({ ...team(['Lead', 500, 'A2'], ['Hitter', speed, 'A2']), boss: 'Brutal' });
  assert.deepEqual([250, 251].map(speed => YABU.judge(ALL_AT_ONCE, filled(speed)).works), [false, true]);
  assert.deepEqual(YABU.worksAt(ALL_AT_ONCE, filled(300), 1), [251, null]);
  assert.equal(YABU.fixedAt(ALL_AT_ONCE, filled(240), 1), 251);
});

test('the speed in the alt form moves with the one that is tried', () => {
  // Nine hits land in the Extra Turn, and nine in its second turn, for which its turn meter grows at the alt form's speed: 11
  // is enough against 10.
  const data = dataWith({ Twin: ({ forms: [, { skills }] }) => { skills[0].does = [{ do: 'hits', count: 9, part: 0.1 }]; } });
  const twin = (speed, speed2) => having(0, { speed2 }, team(['Twin', speed, 'Morph']));
  assert.deepEqual(YABU.worksAt(data, twin(500, 20), 0), [491, null]);
  assert.equal(YABU.fixedAt(data, twin(485, 5), 0), 491);
});

test('two hitters who tie: it works either way', () => {
  const tie = YABU.judge(DATA, at(1, 327));
  assert.ok(tie.tied && tie.works);
});

test('the worst order of three who tie is that of neither end of the list', () => {
  const data = hitting(6), three = TIE_OF_THREE;
  assert.deepEqual([false, true].map(late => YABU.fight(data, three, { late }).hits), [18, 18]);

  const worst = YABU.judge(data, three);
  assert.deepEqual([worst.works, worst.hits, worst.tied], [false, 12, true]);
  assert.deepEqual(worst.ticks.map(tick => tick.who), [null, null, 1, 0, 2, 1, 3]);
  assert.deepEqual(worst.short, [{ who: 0, landed: 6, planned: 12 }, { who: 2, landed: 6, planned: 12 }]);
  assert.equal(YABU.worksAt(data, three, 1), null);
  assert.deepEqual(everyone(three).map(i => YABU.fixedAt(data, three, i)), [null, 699, null]);  // last of the three
});

test('in a team that fails, the tie at which an order with more hits parts from the worst', () => {
  const better = (given, data = DATA) => YABU.judge(data, given).better;
  const last = { tick: 8, level: [0, 5], first: 0, hits: 15 };
  assert.deepEqual(better(TIE), last);
  assert.deepEqual(better(at(3, 353, TIE)), last);  // two hitters tie before, which changes nothing
  assert.deepEqual(better(TIE_OF_THREE, hitting(6)), { tick: 2, level: [0, 1, 2], first: 0, hits: 24 });

  // None where every order lands as many hits, where nobody ties, or where the worst works too.
  const level = YABU.judge(DATA, at(3, 353, at(5, 339, TIE)));
  assert.deepEqual([level.works, level.tied, level.better], [false, true, null]);
  assert.equal(better(at(3, 300)), null);
  const good = YABU.judge(hitting(9), TIE_OF_THREE);
  assert.deepEqual([good.works, good.hits, good.better], [true, 18, null]);
});

test('of orders with as many hits, the worst is the one least ahead of the boss', () => {
  const hitter = ['Hitter', 500, 'A2'], lead = ['Lead', 500];
  for (const level of [team(hitter, lead), team(lead, hitter)]) {
    near(YABU.judge(ALL_AT_ONCE, level).ahead, 105 - 2.1);  // a tick later, going second, 140 - 2.8
  }
});

// How many hits two turns of a champion hold. It is too slow to act before the boss, so that it lands none of them.
function plannedIn(data, slots, starts, name = 'Fast') {
  const given = saying(0, starts && { starts }, team([name, 1, ...slots], ['Cut', 1]));
  const { hits, short } = YABU.judge(data, { ...given, boss: 'Brutal' });
  assert.equal(hits, 0);
  return short[0]?.planned ?? 0;
}
// The data with a Fast whose A2 lands 3 hits and its A1 so many, and whose A3 does something, an Extra Turn if nothing is said.
const fastWith = (count, ...does) => dataWith({ Fast: ({ forms: [{ skills: [hit, dash, rush] }] }) => {
  const hits = count => ({ do: 'hits', count, part: 0.1 });
  hit.does = count ? [hits(count)] : [];
  dash.does = [hits(3)];
  rush.does = does.length ? does : [{ do: 'extra' }];
} });

test('the hits planned are those of two turns, with the Extra Turns a champion gives itself', () => {
  const data = fastWith(0);
  assert.equal(plannedIn(data, ['A3', 'A2']), 6);        // A3, A2, and again
  assert.equal(plannedIn(data, ['A2', 'A3']), 6);        // A2 alone, twice, as it comes first
  assert.equal(plannedIn(data, ['A3']), 0);              // the A1 in the Extra Turn has no hits
  assert.equal(plannedIn(data, ['A2']), 6);
  assert.equal(plannedIn(data, []), 0);

  // An A1 with a hit ends a turn in which nothing else is left.
  const nick = fastWith(1);
  assert.equal(plannedIn(nick, ['A3', 'A2']), 6);
  assert.equal(plannedIn(nick, ['A3']), 2);
  assert.equal(plannedIn(nick, []), 2);

  // The flag counts for the first of the two.
  assert.equal(plannedIn(nick, ['A3', 'A2'], 'A1'), 4);  // the A1, then A3 and A2
  assert.equal(plannedIn(data, ['A2'], 'A3'), 6);        // A3 and A2, then A2
  assert.equal(plannedIn(data, [], 'A2'), 3);
  assert.equal(plannedIn(DATA, ['A3'], 'A2', 'Nimble'), 3);  // its A2 has no hits, and gives no Extra Turn
});

test('the hits planned count an Extra Turn as often as it comes in a fight', () => {
  const extra = { do: 'extra' }, once = { do: 'extra', once: true };
  const firstAlone = fastWith(0, { ...extra, first: true });
  assert.equal(plannedIn(firstAlone, ['A3', 'A2']), 3);  // A3 and A2, then A3 alone
  assert.equal(plannedIn(firstAlone, ['A2'], 'A3'), 6);  // A3 and A2, then A2
  assert.deepEqual([[extra, extra], [extra, once], [once]].map(does => plannedIn(fastWith(1, ...does), ['A3'])), [4, 2, 2]);
  assert.equal(plannedIn(fastWith(1, { ...extra, needs: { allies: 1, names: ['Kin'] } }), ['A3', 'A2']), 0);
  // One for an ally is none of its own.
  const usher = dataWith({ Usher: ({ forms: [{ skills }] }) => { skills[0].does = [{ do: 'hits', count: 1, part: 0.1 }]; } });
  const slow = saying(0, { on: 1 }, team(['Usher', 1, 'A2'], ['Cut', 1]));
  assert.deepEqual(YABU.judge(usher, { ...slow, boss: 'Brutal' }).short, []);
  // With an A1 that gives one there would be no end of them. It comes twice, then.
  const endless = fastWith(1);
  YABU.champion(endless, 'Fast').forms[0].skills[0].does.push(extra);
  assert.equal(plannedIn(endless, []), 4);
});

test("the hits planned count the champion's own A1 where its own skill has that join", () => {
  // Band with a hit on its A1, and what more that does, and an A2 that has some join.
  const banding = (to, ...more) => dataWith({ Band: ({ forms: [{ skills: [hit, together] }] }) => {
    hit.does = [{ do: 'hits', count: 1, part: 0.1 }, ...more];
    together.does = [{ do: 'join', to }];
  } });
  // The boss acts on tick 5, after one turn of Band's.
  assert.deepEqual(YABU.judge(banding('all'), { ...team(['Band', 500, 'A2']), boss: 'Brutal' }).short,
    [{ who: 0, landed: 1, planned: 2 }]);

  const planned = (...given) => plannedIn(banding(...given), ['A2'], undefined, 'Band');
  assert.deepEqual(['all', 'self', 'others', ['Band', 'Cut']].map(to => planned(to)), [2, 2, 0, 0]);
  assert.equal(planned('all', { do: 'join', to: 'all' }), 2);                          // it has nobody join in turn
  assert.equal(planned('all', { do: 'hits', count: 5, part: 0.1, first: true }), 7);   // that it joins is a use of it
  // It starts no cooldown: the A1 of the Extra Turn it gives is none that comes again yet, and gives one more.
  assert.equal(planned('all', { do: 'extra' }), 6);

  const twin = dataWith({ Twin: ({ forms: [, { skills: [hit, bite] }] }) => {
    hit.does = [{ do: 'hits', count: 2, part: 0.1 }];
    bite.does = [{ do: 'join', to: 'all' }];
  } });
  assert.equal(plannedIn(twin, ['Morph', 'A2'], undefined, 'Twin'), 4);
});

test('the hits planned of a champion that morphs are those of its alt form, from its first turn on', () => {
  assert.equal(plannedIn(DATA, ['Morph', 'A2'], undefined, 'Twin'), 6);
  assert.equal(plannedIn(DATA, ['Morph'], undefined, 'Twin'), 0);
  const data = dataWith({ Twin: ({ forms: [{ skills }] }) => { skills[2].does = [{ do: 'hits', count: 5, part: 0.1 }]; } });
  assert.equal(plannedIn(data, ['A3', 'Morph', 'A2'], 'A3', 'Twin'), 6);
  assert.equal(plannedIn(data, ['A3'], undefined, 'Twin'), 10);
});

test('the hits planned are those that come in this team', () => {
  const data = dataWith({ Hitter: ({ forms: [{ skills }] }) => { skills[1].does[0].needs = { allies: 1, names: ['Kin'] }; } });
  // The boss acts on tick 5, before Hitter does.
  const short = ally => YABU.judge(data, { ...team(['Hitter', 300, 'A2'], [ally, 100]), boss: 'Brutal' }).short;
  assert.deepEqual(short('Cut'), []);
  assert.deepEqual(short('Kin'), [{ who: 0, landed: 0, planned: 6 }]);
  // A skill that can't be used here has none of its hits planned.
  const chief = dataWith({ Chief: ({ forms: [{ skills }] }) => {
    for (const skill of skills.slice(2)) skill.does = [{ do: 'hits', count: 3, part: 0.1 }];
  } });
  assert.equal(plannedIn(chief, ['A3', 'A4'], 'A4', 'Chief'), 0);
});

test('the hits planned are those that come with the ally a skill is used on', () => {
  const data = dataWith({ Usher: ({ forms: [{ skills }] }) => {
    skills[2].does = [{ do: 'hits', count: 3, part: 0.1, on: 'Hitter' }, { do: 'hits', count: 1, part: 0.1, notOn: 'Hitter' }];
  } });
  const planned = on => YABU.judge(data,
    { ...saying(0, { on }, team(['Usher', 1, 'A3'], ['Hitter', 1], ['Cut', 1])), boss: 'Brutal' }).short[0].planned;
  assert.deepEqual([1, 2].map(planned), [6, 2]);
});

test('a skill used on its own user brings that what it has for the ally it is used on, and nothing it has for the rest', () => {
  // Host with a hit on its A1, and an A2 that lands 3 and does something for an ally, or for all but that ally. The boss acts on
  // tick 5, after one turn of Host's. That turn has 3 hits, or 4 where Host's A1 joins or it has an Extra Turn, for the A1.
  const hits = (effect, on) => {
    const data = dataWith({ Host: ({ forms: [{ skills: [hit, serve] }] }) => {
      hit.does = [{ do: 'hits', count: 1, part: 0.1 }];
      serve.does = [{ do: 'hits', count: 3, part: 0.1 }, effect];
    } });
    const given = saying(0, { on }, team(['Host', 500, 'A2'], ['Cut', 1]));
    const [{ landed, planned }] = YABU.judge(data, { ...given, boss: 'Brutal' }).short;
    return [landed, planned];
  };
  // Used on Host itself, then on Cut.
  const both = effect => [0, 1].map(on => hits(effect, on));
  assert.deepEqual({
    joinTarget: both({ do: 'join', to: 'target' }), joinRest: both({ do: 'join', to: 'rest' }),
    extraTarget: both({ do: 'extra', to: 'target' }),
  }, { joinTarget: [[4, 8], [3, 6]], joinRest: [[3, 6], [4, 8]], extraTarget: [[4, 8], [3, 6]] });
});

test('who lands fewer hits than two turns hold, with every hit of an A1 counted', () => {
  // Nick acts on ticks 3 and 6, and the boss on tick 7, or as late as 10 or 13. Its A1 has 1 hit and its A2 has 3.
  const data = dataWith({ Nick: ({ forms: [{ skills }] }) => {
    skills.push({ slot: 'A2', name: 'Stab', cooldown: 4, aim: 'enemy', does: [{ do: 'hits', count: 3, part: 0.1 }] });
  } });
  for (const [boss, slots, landed, short] of [
    [210, ['A2'], 4, [{ who: 0, landed: 4, planned: 6 }]],
    [210, [], 2, []],
    [150, ['A2'], 5, [{ who: 0, landed: 5, planned: 6 }]],  // with a turn on tick 9
    [110, ['A2'], 6, []],                                   // and on tick 12: three A1s are as good as an A2
  ]) {
    const judged = YABU.judge({ ...data, bosses: { Easy: boss } }, team(['Nick', 500, ...slots]));
    assert.deepEqual([judged.hits, judged.short], [landed, short], `${boss} ${slots}`);
  }
});

test('a hit of a joined A1 is one of those its owner lands', () => {
  const nicks = (...bands) => {
    const given = team(...bands.map(speed => ['Band', speed, 'A2']), ['Nick', 100]);
    const { hits, short } = YABU.judge(DATA, { ...given, boss: 'Brutal' });
    return [hits, short];
  };
  assert.deepEqual(nicks(500), [1, [{ who: 1, landed: 1, planned: 2 }]]);
  assert.deepEqual(nicks(500, 490), [2, []]);
});

test('why a team cannot be played', () => {
  // A Twin with some skills numbered in each form, and a Hits, a Twin or a Gift with anything at all in place of its skills.
  const twin = (...slots) => having(1, { name: 'Twin', ...numbered('Twin', ...slots) });
  const holding = (skills, name = 'Hits') => having(1, { name, skills });
  const FORMLESS = 'the skills have to be a list, with one entry for each of its forms';
  const ORDERLESS = 'each entry of its skills needs "order", a list of those with a number, as ["A3", "A2"], or [] for none';
  const STARTLESS = '"starts" has to be the skill with the flag, as "A3". Leave it out for none';
  for (const [given, line] of [
    [T, null],
    [{ ...T, leader: null }, null],
    [{ ...T, leader: 5 }, null],  // one with no aura
    [{ ...T, presence: 0, champions: [T.champions[0]] }, null],
    [holding([{ order: [] }]), null],
    [holding([{ order: ['A3'], starts: 'A3', on: 9 }]), null],  // its A3 isn't for an ally
    [holding([{ order: [], starts: 'A1' }]), null],
    [having(1, { morphs: false }), null],
    [having(1, { journal: 6, gems: 1 }), null],
    [having(1, { gems: 2 }), null],
    [having(1, { speed2: 700 }, twin('A3', 'Morph', 'A2')), null],
    [having(1, { morphs: false }, twin('A3')), null],
    [gift(0), null],
    [holding([{ order: ['A4', 'A3', 'A2'], starts: 'A3' }], 'Chief'), null],  // two of them can't be used in this team
    [holding([{ order: [], on: 6 }], 'Gift'), null],            // whom it is used on doesn't matter, as it isn't used

    [[T], "This isn't a team"],
    [{ ...T, boss: 'Nightmare' }, 'The boss has to be one of Easy, Brutal'],
    [{ ...T, boss: 'constructor' }, 'The boss has to be one of Easy, Brutal'],
    [{ ...T, champions: [] }, 'A team needs one to six champions'],
    [{ ...T, champions: [...T.champions, T.champions[1]] }, 'A team needs one to six champions'],
    ...[6, undefined].map(leader => [{ ...T, leader },
      "The leader has to be a champion's place in the team, counted from 0, so 0 to 5, or null for none"]),
    [{ ...T, leader: 1, champions: [T.champions[0]] },
      "The leader has to be a champion's place in the team, counted from 0, so 0, or null for none"],
    [{ ...T, presence: 7 }, 'Intimidating Presence has to be a whole number from 0 to 6'],

    [having(1, { name: undefined }), 'Champion 2 has no name'],
    ...[['Hitz', 'Hitz'], ['__proto__', '__proto__'], ['Hits\n\u001b[2J\u009b', 'Hits??[2J?']].map(([name, says]) => [
      having(1, { name }), `Champion 2: YABU doesn't have "${says}" at the moment. ` +
        'It has every mythical and legendary, as of 12.00.0, and some epics and rares.']),
    [having(1, { speed: 0 }), 'Champion 2 (Hits): the speed has to be a whole number from 1 to 700'],
    [having(1, { speed: 701 }), 'Champion 2 (Hits): the speed has to be a whole number from 1 to 700'],
    [having(1, { speed: 330.5 }), 'Champion 2 (Hits): the speed has to be a whole number from 1 to 700'],
    [having(1, { speed2: 320 }), 'Champion 2 (Hits): it has no alt form for a second speed'],
    ...[0, null].map(speed2 => [having(1, { speed2 }, twin()),
      'Champion 2 (Twin): the speed in the alt form has to be a whole number from 1 to 700']),
    [having(1, { supersonic: 'yes' }), 'Champion 2 (Hits): Supersonic has to be true or false'],
    [having(1, { crit: undefined }), 'Champion 2 (Hits): 100% crit has to be true or false'],
    [having(1, { journal: 7 }), 'Champion 2 (Hits): the Journal has to be a whole number from 0 to 6'],
    [having(1, { gems: 3 }), 'Champion 2 (Hits): the Invigorated gems have to be a whole number from 0 to 2'],
    [having(1, { gems: 2, journal: 1 }), 'Champion 2 (Hits): beside a Journal there is room for 1 Invigorated gem, not 2'],

    ...[undefined, 'A3', { order: ['A3'] }, [], [{ order: ['A3'] }, { order: [] }], [[{ skill: 'A3' }], [{ skill: 'A3' }]],
    ].map(skills => [holding(skills), `Champion 2 (Hits): ${FORMLESS}`]),
    [holding([{ order: ['A3'] }], 'Twin'), `Champion 2 (Twin): ${FORMLESS}`],
    ...[[null], [['A3']], [{}], [{ starts: 'A3' }], [{ order: 'A3' }], [{ order: ['A3', null] }], [{ order: [{ skill: 'A3' }] }],
    ].map(skills => [holding(skills), `Champion 2 (Hits): ${ORDERLESS}`]),
    ...[[{ order: ['A3'] }, {}], [[{ skill: 'A2' }], []]].map(skills =>
      [holding(skills, 'Twin'), `Champion 2 (Twin): ${ORDERLESS}`]),
    ...[null, 3, ['A3']].map(starts => [holding([{ order: ['A3'], starts }]), `Champion 2 (Hits): ${STARTLESS}`]),
    [holding([{ order: [] }, { order: ['A2'], starts: null }], 'Twin'), `Champion 2 (Twin): ${STARTLESS}`],
    [holding([{ order: ['A3', 'A9'] }]), 'Champion 2 (Hits): it has no skill "A9"'],
    [holding([{ order: ['A3'], starts: 'A9' }]), 'Champion 2 (Hits): it has no skill "A9"'],
    [holding([{ order: [], starts: '\u001b[2J' }]), 'Champion 2 (Hits): it has no skill "?[2J"'],
    [twin('A3', 'A9'), 'Champion 2 (Twin): it has no skill "A9" in its base form'],
    [twin('A3', 'Morph', 'A9'), 'Champion 2 (Twin): it has no skill "A9" in its alt form'],
    [holding([{ order: ['A3', 'A1'] }]), "Champion 2 (Hits): its A1 can't have a number"],
    [twin('Morph', 'A1'), "Champion 2 (Twin): its A1 can't have a number"],
    ...[[twin('A2'), 'A2'], [saying(1, { starts: 'A2' }, twin()), 'A2'], [twin('Morph', 'A3'), 'A3']].map(([given, slot]) =>
      [given, `Champion 2 (Twin): its ${slot} can't have a number or the flag, as it is its Metamorph`]),
    [holding([{ order: ['A3', 'A3'] }]), 'Champion 2 (Hits): its A3 has more than one number'],
    [holding([{ order: Array(1e5).fill('A3') }]), 'Champion 2 (Hits): its A3 has more than one number'],
    [holding([{ order: [] }, { order: ['A2'], starts: 'A2' }], 'Twin'),
      'Champion 2 (Twin): only a skill of its base form can have the flag'],
    ...[undefined, 6, 1, '0'].map(on =>                          // place 1 is its own
      [gift(on), 'Champion 2 (Gift): its A2 needs another ally to be used on']),
    [holding([{ order: [], starts: 'A2' }], 'Gift'), 'Champion 2 (Gift): its A2 needs another ally to be used on'],
    // In a team of two there is no place 2.
    ...[[1, null], [2, 'Champion 1 (Gift): its A2 needs another ally to be used on']].map(([on, line]) =>
      [saying(0, { on }, team(['Gift', 300, 'A2'], ['Hits', 300])), line]),
    [having(1, { morphs: true }), 'Champion 2 (Hits): it has no alt form to morph to'],
    ...[null, 1, 'true'].map(morphs =>
      [having(1, { morphs }, twin()), 'Champion 2 (Twin): whether it morphs has to be true or false']),
  ]) assert.equal(YABU.problem(DATA, given), line);

  const any = dataWith({ Gift: ({ forms: [{ skills }] }) => { skills[1].aim = 'ally'; } });
  assert.equal(YABU.problem(any, gift(1)), null);
  assert.equal(YABU.problem(any, gift()), 'Champion 2 (Gift): its A2 needs an ally to be used on');
});

test('whatever a link holds, it is either named as a problem or played', () => {
  // No skill of the first one's base form is for an ally, so its `on` can hold anything.
  const loose = 'champions,0,skills,0,on';
  const whole = saying(0, { starts: 'A1', on: 1 }, saying(1, { starts: 'A2', on: 0 }, {
    boss: 'Brutal', leader: 0, presence: 6,
    champions: [own('Twin', 350, ['A3', 'Morph', 'A2'], { speed2: 340 }), own('Gift', 340, ['A2'])],
  }));
  const deep = JSON.parse('['.repeat(1e5) + ']'.repeat(1e5));
  const odd = [undefined, null, true, 0, -1, 1, 1.5, 7, Infinity, '', 'A1', '__proto__', [], [[], []], { length: 1 },
    JSON.parse('{"__proto__": 1}'), deep];
  const wrong = ['constructor', {}];  // these fit nowhere but there

  function check(given, misfit) {
    const line = YABU.problem(DATA, given);
    if (line === null) {
      assert.ok(!misfit);
      YABU.judge(DATA, given);
      for (const i of everyone(given)) [YABU.worksAt(DATA, given, i), YABU.fixedAt(DATA, given, i)];
    } else assert.match(line, /^\S.*\S$/u);
  }
  // Every place in the team, with each value in turn put there; undefined takes the place away.
  function* places(value, path = []) {
    yield path;
    if (typeof value === 'object') for (const key in value) yield* places(value[key], [...path, key]);
  }
  function withAt([key, ...rest], value, at) {
    if (key === undefined) return value;
    const copy = Array.isArray(at) ? [...at] : { ...at };
    copy[key] = withAt(rest, value, at[key]);
    return copy;
  }
  assert.equal(YABU.problem(DATA, whole), null);
  for (const path of places(whole)) {
    for (const value of odd) check(withAt(path, value, whole), false);
    for (const value of wrong) check(withAt(path, value, whole), path.join() !== loose);
  }
});
