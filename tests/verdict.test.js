const test = require('node:test');
const assert = require('node:assert/strict');
const YABU = require('../engine.js');
const {
  DATA, near, picks, manyPicks, own, team, T, having, at, gift, TIE, TIE_OF_THREE, dataWith, hitting, ALL_AT_ONCE,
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
  champions: [own('Reset', 490, picks(['A2']), { supersonic: true }), own('Second', speed, picks(['A3'])),
    own('Hitter', 240, picks(['A2'])), own('Cut', 260, picks())],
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
  against(150, 3, having(1, { crit: true },
    team(['Band', 340, 'A2', 'A4', 'A4'], ['Nick', 390], ['Hitter', 280, 'A2', 'A2']))),
  against(150, 6, having(0, { skills: [[{ skill: 'A2', on: 1 }, { skill: 'A3', on: 3 }, { skill: 'A3', on: 1 }], []] },
    team(['Usher', 290], ['Hitter', 300, 'A2', 'A2', 'A2'], ['Hitter', 150, 'A2', 'A2'], ['Reset', 170, 'A2', 'A2']))),
  against(150, 9, team(['Long', 310, 'A3', 'A4'], ['Hitter', 320, 'A2', 'A2'], ['Reset', 160, 'A2'])),
  against(150, 9, team(['Long', 310, 'A3', 'A2', 'A4'], ['Hitter', 320, 'A2', 'A2'], ['Reset', 160, 'A2'])),
  against(200, 6, team(['Shy', 340, 'A3', 'A3', 'A2'], ['Hitter', 430, 'A2', 'A2'], ['Reset', 210, 'A2', 'A2'])),
  against(150, 9, team(['Shy', 330, 'A2', 'A2'], ['Shy', 170, 'A2', 'A3', 'A3'], ['Hitter', 380, 'A2', 'A2'],
    ['Reset', 160, 'A2', 'A2'])),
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
  // The last hitter bites in its other form, where it is 10 slower: it works from 312 to 415, and from 451 up.
  const twin = having(3, { name: 'Twin', crit: true, skills: picks(['A2', 'A2'], ['A2']) });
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

test('the speed in the other form moves with the one that is tried', () => {
  // It bites in its second turn, for which its turn meter grows at the other form's speed: 11 is enough against 10.
  const data = dataWith({ Twin: ({ forms: [, { skills }] }) => { skills[1].does[0].count = 18; } });
  const twin = (speed, speed2) => having(0, { speed2 }, team(['Twin', speed, 'A2', 'A1', 'A2']));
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

test('the hits planned are those of each skill in the form its user will be in', () => {
  const twin = team(['Twin', 12, 'A2', 'A2', 'A3', 'A2', 'A2']);  // Change, Bite, Change Back, Change, Bite
  const { hits, short } = YABU.judge(DATA, twin);
  assert.equal(hits, 3);
  assert.deepEqual(short, [{ who: 0, landed: 3, planned: 6 }]);
});

test('the hits planned are those that come in this team', () => {
  const data = dataWith({ Hitter: ({ forms: [{ skills }] }) => { skills[1].does[0].needs = { allies: 1, names: ['Kin'] }; } });
  // The boss acts on tick 5, before Hitter does.
  const short = ally => YABU.judge(data, { ...team(['Hitter', 300, 'A2'], [ally, 100]), boss: 'Brutal' }).short;
  assert.deepEqual(short('Cut'), []);
  assert.deepEqual(short('Kin'), [{ who: 0, landed: 0, planned: 3 }]);
});

test('who lands fewer hits than its picks hold, with any A1 counted, and whether picks with hits are still to come', () => {
  const data = { ...dataWith({ Nick: ({ forms: [{ skills }] }) => {
    skills.push({ slot: 'A2', name: 'Stab', cooldown: 4, aim: 'enemy', does: [{ do: 'hits', count: 3, part: 0.1 }] },
      { slot: 'A3', name: 'Rest', cooldown: 4, aim: 'none', does: [] });
  } }), bosses: { Easy: 110 } };
  // Nick acts on ticks 3, 6, 9 and 12, and the boss on tick 13, before a skill used once is ready again.
  for (const [slots, hits, short, hasMore] of [
    [['A1', 'A2', 'A1', 'A2'], 6, [{ who: 0, landed: 6, planned: 8 }], true],
    [['A2', 'A2'], 6, [], true],         // one A2, and three A1s in place of the other: as many as two hold
    [['A2'], 6, [], false],
    [['A1', 'A2', 'A1'], 6, [], false],
    [['A3', 'A3'], 3, [], false],        // the pick still to come has no hits
  ]) {
    const judged = YABU.judge(data, team(['Nick', 500, ...slots]));
    assert.deepEqual([judged.hits, judged.short, judged.hasMore], [hits, short, hasMore]);
  }
});

test('a hit of a joined A1 is one of those its owner lands', () => {
  const nicks = (...slots) => {
    const { hits, short, hasMore } =
      YABU.judge(DATA, { ...team(['Band', 500, 'A2'], ['Nick', 100, ...slots]), boss: 'Brutal' });
    return [hits, short, hasMore];
  };
  assert.deepEqual(nicks('A1', 'A1'), [1, [{ who: 1, landed: 1, planned: 2 }], true]);
  assert.deepEqual(nicks('A1'), [1, [], true]);
  assert.deepEqual(nicks(), [1, [], false]);
});

test('why a team cannot be played', () => {
  const twin = (...slots) => having(1, { name: 'Twin', skills: picks(slots) });
  for (const [given, line] of [
    [T, null],
    [{ ...T, leader: null }, null],
    [{ ...T, leader: 5 }, null],  // one with no aura
    [{ ...T, presence: 0, champions: [T.champions[0]] }, null],
    [having(1, { skills: [[], []] }), null],
    [having(1, { skills: [[{ skill: 'A3', on: 9 }], []] }), null],
    [having(1, { journal: 6, gems: 1 }), null],
    [having(1, { gems: 2 }), null],
    [having(1, { name: 'Twin', speed2: 700, skills: picks(['A2', 'A2'], ['A3', 'A2']) }), null],
    [gift(0), null],
    [having(1, { name: 'Chief', skills: picks(['A3', 'A4']) }), null],  // neither can be used in this team
    [having(1, { skills: manyPicks(150, 50) }), null],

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
    [having(1, { speed2: 320 }), 'Champion 2 (Hits): it has no other form for a second speed'],
    ...[0, null].map(speed2 => [having(1, { name: 'Twin', speed2, skills: [[], []] }),
      'Champion 2 (Twin): the speed in the other form has to be a whole number from 1 to 700']),
    [having(1, { supersonic: 'yes' }), 'Champion 2 (Hits): Supersonic has to be true or false'],
    [having(1, { crit: undefined }), 'Champion 2 (Hits): 100% crit has to be true or false'],
    [having(1, { journal: 7 }), 'Champion 2 (Hits): the Journal has to be a whole number from 0 to 6'],
    [having(1, { gems: 3 }), 'Champion 2 (Hits): the Invigorated gems have to be a whole number from 0 to 2'],
    [having(1, { gems: 2, journal: 1 }), 'Champion 2 (Hits): beside a Journal there is room for 1 Invigorated gem, not 2'],

    [having(1, { skills: [[]] }), 'Champion 2 (Hits): the skills have to be two lists, before the reset and after it'],
    [having(1, { skills: [{ skill: 'A3' }, []] }),
      'Champion 2 (Hits): the skills have to be two lists, before the reset and after it'],
    [having(1, { skills: manyPicks(150, 51) }), 'Champion 2 (Hits): it can have at most 200 skills picked, not 201'],
    [having(1, { skills: [[], [null]] }), 'Champion 2 (Hits): a pick has no skill'],
    [having(1, { skills: picks(['A2']) }), 'Champion 2 (Hits): it has no skill "A2"'],
    [twin('A3'), 'Champion 2 (Twin): it has no skill "A3" in its base form'],
    [twin('A2', 'A2', 'A3', 'A3'), 'Champion 2 (Twin): it has no skill "A3" in its base form'],
    [twin('A2', 'A4'), 'Champion 2 (Twin): it has no skill "A4" in its other form'],
    [gift(), 'Champion 2 (Gift): its A2 needs another ally to be used on'],
    [gift(6), 'Champion 2 (Gift): its A2 needs another ally to be used on'],
    [gift(1), 'Champion 2 (Gift): its A2 needs another ally to be used on'],  // itself
  ]) assert.equal(YABU.problem(DATA, given), line);

  const any = dataWith({ Gift: ({ forms: [{ skills }] }) => { skills[1].aim = 'ally'; } });
  assert.equal(YABU.problem(any, gift(1)), null);
  assert.equal(YABU.problem(any, gift()), 'Champion 2 (Gift): its A2 needs an ally to be used on');
});

test('whatever a link holds, it is either named as a problem or played', () => {
  const whole = {
    boss: 'Brutal', leader: 0, presence: 6,
    champions: [
      { ...own('Twin', 350, picks(['A2', 'A2'], ['A3'])), speed2: 340 },
      own('Gift', 340, [[{ skill: 'A2', on: 0 }], []]),
    ],
  };
  const deep = JSON.parse('['.repeat(1e5) + ']'.repeat(1e5));
  const odd = [undefined, null, true, 0, -1, 1, 1.5, 7, Infinity, '', 'A1', '__proto__', [], [[], []], { length: 1 },
    JSON.parse('{"__proto__": 1}'), deep];
  const wrong = ['constructor', {}];  // these fit nowhere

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
    for (const value of wrong) check(withAt(path, value, whole), true);
  }
});
