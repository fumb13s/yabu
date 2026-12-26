// What data.json has to hold for the engine and the page, whoever is in it: a guard for the file's next version. Each test
// names all that fail it, with the champion, the skill and what is wrong.
const test = require('node:test');
const assert = require('node:assert/strict');
const YABU = require('../engine.js');
const GAME = require('../data.json');
const { own } = require('./helpers.js');

// ---- What there is to check: what each is called, then what a check is given

const champions = () => GAME.champions.map(champion => [champion.name, champion]);
const forms = () => GAME.champions.flatMap(champion => (champion.forms ?? []).map((form, n) =>
  [champion.name + (n ? ' in the alt form' : ''), form, champion, n]));
const skills = () => forms().flatMap(([called, form, champion, n]) => (form.skills ?? []).map(skill =>
  [`${called}, ${skill.slot}`, skill, form, champion, n]));
const passives = () => forms().flatMap(([called, form]) => (form.passives ?? []).map(passive =>
  [`${called}, ${passive.unsure ?? passive.partly ?? 'a passive'}`, passive]));

// Of each that fails a check, the first thing wrong with it.
function every(things, check) {
  const wrong = [];
  for (const [called, ...thing] of things) {
    try {
      check(...thing);
    } catch (error) {
      wrong.push(`${called}: ${error.message}`);
    }
  }
  assert.deepEqual(wrong, []);
}

// ---- The words, and what each can hold

// Checks that something has every word in `must`, and beside those only words in `may`, each with a value its check takes.
// With a word missing, unknown or out of place the engine would mostly play on.
function fits(what, thing, must, may = {}) {
  const checks = { ...must, ...may };
  for (const word in must) assert.ok(word in thing, `${what} has no "${word}"`);
  for (const [word, value] of Object.entries(thing)) {
    assert.ok(word in checks, `${what} can't have "${word}"`);
    assert.ok(checks[word](value), `${what} can't have "${word}": ${JSON.stringify(value).slice(0, 100)}`);
  }
  return true;
}

const oneOf = (...values) => value => values.includes(value);
const isTrue = value => value === true;
const isText = value => typeof value === 'string' && value.trim() !== '';
const isWhole = (least, most = Infinity) => value => YABU.isWhole(value, least, most);
const isCount = isWhole(1);
// A part, as 0.3 for 30%. One of 1 or more is a percent given by mistake, but for a few fills, of up to 150% so far.
const isUnder = most => value => Number.isFinite(value) && value > 0 && value < most;
const isPart = isUnder(1), isFill = isUnder(2);

// A name, an affinity or a faction that a champion here has.
const isSomebodys = kind => value => {
  const isThere = GAME.champions.some(champion => champion[kind] === value);
  assert.ok(isThere, `nobody has the ${kind} ${JSON.stringify(value)}`);
  return true;
};
const isName = isSomebodys('name');
const areNames = value => Array.isArray(value) && value.length > 0 && value.every(isName);
// For whom an aura or a boost is, where it isn't for everyone.
const FOR_SOME = { affinity: isSomebodys('affinity'), faction: isSomebodys('faction') };

// So many others in the team, of a faction or with one of some names.
function areOthers(value) {
  assert.ok('faction' in value || 'names' in value, 'neither "faction" nor "names" for whom it asks for');
  return fits('whom it asks for', value,
    { allies: isWhole(1, 5), ...('names' in value ? { names: areNames } : { faction: FOR_SOME.faction }) });
}

const isAura = aura => aura === null ||
  fits('the aura', aura, 'flat' in aura ? { flat: isCount } : { part: isPart }, FOR_SOME);

// The boss's speed by difficulty, in the order the page lists them, each faster than the one before.
const areBosses = bosses => Object.keys(bosses).join() === 'Easy,Normal,Hard,Brutal' &&
  Object.values(bosses).every((speed, i, speeds) => isWhole(i ? speeds[i - 1] + 1 : 100)(speed));

// What the gear and the blessing add, at most 35% so far.
const isBonus = isUnder(0.5);
// The same by stars or by level, from none to 6.
const areBonuses = values => Array.isArray(values) && values.length === 7 && values[0] === 0 &&
  values.slice(1).every((value, i) => isBonus(value) && value >= values[i]);

const isPicture = value => isText(value) && value.startsWith('data:image/');
const FILE = {
  game: isText, bosses: areBosses, presence: areBonuses, journal: areBonuses, supersonic: isBonus, invigorated: isBonus,
  images: value => fits('the set of images', value, { haste15: isPicture, haste30: isPicture, invigorated: isPicture }),
  champions: Array.isArray,
};

// A faction that is new needs a look at how the page shows it, too.
const AFFINITIES = ['Force', 'Magic', 'Spirit', 'Void'];
const FACTIONS = ['BannerLords', 'Barbarians', 'DarkElves', 'Demonspawn', 'Dwarves', 'HighElves', 'KnightsRevenant',
  'LizardMen', 'OgrynTribes', 'Olympians', 'Orcs', 'SacredOrder', 'Samurai', 'Skinwalkers', 'SylvanWatchers', 'UndeadHordes'];

const CHAMPION = {
  name: isText, short: isText, affinity: oneOf(...AFFINITIES), faction: oneOf(...FACTIONS), aura: isAura,
  groups: value => Array.isArray(value) && value.every(oneOf('fills', 'hits', 'cooldowns')),
  forms: value => Array.isArray(value) && [1, 2].includes(value.length),
};
const FORM = { speed: isCount, skills: Array.isArray, passives: Array.isArray };
const SKILL = {
  slot: isText, name: isText, cooldown: isWhole(0), aim: oneOf('enemy', 'ally', 'other ally', 'none'), does: Array.isArray,
};
const MARKS = { unsure: isTrue, partly: isTrue, never: isTrue, luck: isPart };  // each asks for a text

// What a skill does, each with the words it has to have, and those it can have. A tooltip tells the hits of a skill together,
// whomever it is used on and however often it was, and every Metamorph comes.
const isReached = oneOf('all', 'others', 'self', 'target', 'rest');
const inTeam = { needs: areOthers, unless: areOthers }, given = { ...inTeam, on: isName, notOn: isName, first: isTrue };
const EFFECTS = {
  fill: [{ part: isFill, to: isReached }, { ...given, each: isPart, crits: isCount }],
  haste: [{ percent: oneOf(15, 30), turns: isCount, to: isReached }, { ...given, crits: isCount }],
  prolong: [{ turns: isCount, to: isReached }, given],
  spread: [{}, given],
  cut: [{ turns: value => value === null || isCount(value), to: isReached }, { ...given, skill: isText }],
  extra: [{}, { ...given, once: isTrue, to: oneOf('target') }],
  morph: [{}],
  hits: [{ count: isCount, part: isPart }, inTeam],
  join: [{ to: value => isReached(value) || areNames(value) }, given],
};

// A passive's, by what kind it is.
const boost = kind => ({ boosts: oneOf(kind), part: isPart });
const PASSIVES = {
  'turn end': [{ at: isText, part: isPart, to: oneOf('all', 'others', 'self') }],
  received: [boost('received')],
  team: [boost('team'), FOR_SOME],
  unsure: [{ unsure: isText, text: isText }, { luck: isPart }],
  partly: [{ partly: isText, text: isText }, { luck: isPart }],
};
const kindOf = passive => passive.at ?? passive.boosts ?? ['unsure', 'partly'].find(kind => kind in passive);

test('the top of the file has all its words, and no others', () => {
  fits('the file', GAME, FILE);
});

test('every champion and every form has all its words, and no others', () => {
  every(champions(), champion => fits('the champion', champion, CHAMPION));
  every(forms(), form => fits('the form', form, FORM));
});

test('every skill, and all it does, is in words the engine knows, with what they can hold', () => {
  every(skills(), skill => {
    fits('the skill', skill, SKILL, { ...MARKS, fixed: isTrue, needs: areOthers, text: isText });
    for (const { do: what, ...effect } of skill.does) {
      assert.ok(what in EFFECTS, `it does ${JSON.stringify(what)}, which nothing knows`);
      fits(`"${what}"`, effect, ...EFFECTS[what]);
    }
  });
});

test('every passive is of a kind the engine knows, in its words', () => {
  every(passives(), passive => {
    const kind = PASSIVES[kindOf(passive)];
    assert.ok(kind, `of no kind that is known, ${JSON.stringify(passive)}`);
    const [must, may] = kind;
    fits('the passive', passive, must, { ...may, needs: areOthers });
  });
});

const repeated = list => list.filter((value, i) => list.indexOf(value) !== i);

test('every name is there once, and every slot once in a form', () => {
  assert.deepEqual(repeated(GAME.champions.map(({ name }) => name)), []);
  every(forms(), ({ skills }) => {
    const twice = repeated(skills.map(({ slot }) => slot));
    assert.ok(!twice.length, `more than one skill in ${twice}`);
  });
});

// ---- What the engine and the page take for granted

test('every form has an A1 that can always stand in for another skill, on no ally, and does the same each time', () => {
  every(forms(), form => {
    const hit = YABU.skillOf(form, 'A1');
    assert.ok(hit, 'no A1');
    assert.ok(!hit.never && !hit.needs, "the A1 can't always be used");
    assert.ok(hit.cooldown === 0, `the A1 has the cooldown ${hit.cooldown}`);
    assert.ok(!YABU.allies(hit, 0, 2), 'the A1 is used on an ally, whom nobody can choose for it');
    assert.ok(!YABU.isMorph(hit), 'the A1 is a Metamorph');
    assert.ok(!hit.does.some(e => e.first), 'the A1 does something the first time alone');
    assert.ok(!hit.does.some(e => e.do === 'extra'), 'the A1 gives an Extra Turn, in which it would come again, without end');
  });
});

test('no form has two skills for one ally, as only one can be chosen in it', () => {
  every(forms(), ({ skills }) => {
    const forOne = skills.filter(skill => YABU.allies(skill, 0, 2)).map(({ slot }) => slot);
    assert.ok(forOne.length < 2, `both ${forOne.join(' and ')} are for one ally`);
  });
});

test('a champion with two forms has one Metamorph in each, which can always be used, and any other has none', () => {
  every(forms(), ({ skills }, { forms }) => {
    const morphs = skills.filter(YABU.isMorph);
    assert.ok(morphs.length === forms.length - 1,
      `it has this many forms: ${forms.length}, and Metamorphs in this one: ${morphs.length}`);
    for (const { slot, never, needs, does } of morphs) {
      assert.ok(!never && !needs, `its Metamorph, ${slot}, can't always be used`);
      assert.ok(!does.some(e => e.do === 'extra'), `its Metamorph, ${slot}, has an "extra" beside the Extra Turn it gives`);
    }
  });
});

test('only a skill used on an ally has something that hangs on which ally that is', () => {
  every(skills(), skill => {
    const hangs = skill.does.find(e => ['target', 'rest'].includes(e.to) || e.on || e.notOn);
    assert.ok(!hangs || YABU.allies(skill, 0, 2), `"${hangs?.do}" hangs on an ally, but the aim is "${skill.aim}"`);
  });
});

test("what a skill does the first time alone doesn't come beside a second one of its user", () => {
  every(skills(), ({ does }, form, { name }) => {
    const lone = does.find(e => e.first && !e.unless?.names?.includes(name));
    assert.ok(!lone, `"${lone?.do}" has "first", but no "unless" with ${name}`);
  });
});

test('a skill cuts the cooldown of one that is there, and has others join once', () => {
  every(skills(), ({ does }, form) => {
    const lost = does.find(e => e.skill && !YABU.skillOf(form, e.skill));
    assert.ok(!lost, `it cuts the cooldown of ${lost?.skill}, which isn't there`);
    assert.ok(does.filter(e => e.do === 'join').length < 2, 'more than one "join"');
  });
});

test('what can be named as not counted has a text, and nothing is both unsure and left out on purpose', () => {
  every(skills(), skill => {
    const asks = [...Object.keys(MARKS).filter(mark => mark in skill), ...(skill.does.some(e => e.crits) ? ['crits'] : [])];
    assert.ok(!asks.length || isText(skill.text), `"${asks[0]}", but no text`);
    assert.ok(!skill.unsure || !skill.partly, '"partly" beside "unsure"');
  });
});

// Whether something comes whoever is in the team, whatever is critical and however often it was used.
const isSure = thing => !['needs', 'unless', 'on', 'notOn', 'first', 'crits'].some(word => word in thing);
// For each group, whether a skill belongs there: a fill or a cut has to be sure, but any HP% hits will do, for the page
// checks 100% crit by that group. Passives don't count: the page gives a number to a skill of who comes.
const GROUPS = {
  fills: skill => isSure(skill) && skill.does.some(e => e.do === 'fill' && ['all', 'others'].includes(e.to) && isSure(e)),
  hits: skill => skill.does.some(e => e.do === 'hits'),
  cooldowns: skill => isSure(skill) && skill.does.some(e => e.do === 'cut' && e.to !== 'self' && isSure(e)),
};

test('those with a skill for a group are in it, and no others', () => {
  every(champions(), ({ groups, forms }) => {
    for (const [group, belongs] of Object.entries(GROUPS)) {
      const isIn = groups.includes(group);
      assert.ok(forms.some(({ skills }) => skills.some(belongs)) === isIn,
        isIn ? `in "${group}", but no skill belongs there` : `not in "${group}", but a skill belongs there`);
    }
  });
});

test('the champions stand in the order of their names', () => {
  const names = GAME.champions.map(({ name }) => name);
  const wrong = names.flatMap((name, i) =>
    name.toLowerCase() < names[i - 1]?.toLowerCase() ? [`${names[i - 1]} stands before ${name}`] : []);
  assert.deepEqual(wrong, []);
});

// ---- Every skill in a fight

const GEAR = { supersonic: true, journal: 6, gems: 1, crit: true };
const teamOf = (...names) =>
  ({ boss: 'Easy', leader: 0, presence: 6, champions: names.map(name => own(name, 700, [], GEAR)) });

const isMet = (needs, ...names) => YABU.areThere(GAME, teamOf(...names), 0, needs);

// The champion with those its skill, or something that does, needs in the team, or else with a second one of itself.
function withAllies({ name }, skill) {
  const names = [name];
  for (const { needs } of [skill, ...skill.does]) {
    while (needs && names.length < 6 && !isMet(needs, ...names)) {
      names.push(needs.names?.[0] ?? GAME.champions.find(({ faction }) => faction === needs.faction).name);
    }
  }
  return names.length > 1 ? names : [name, name];
}

// Whether the first of a team uses a skill of a form, which has the only number there, if it can have one. Where it doesn't, its
// A1 has to take the skill's place.
function isUsed(names, form, skill) {
  const team = teamOf(...names), [first] = team.champions, isMorph = YABU.isMorph(skill);
  if (form || isMorph) first.morphs = true;
  if (!isMorph && skill.slot !== 'A1') {
    first.skills[form] = { order: [skill.slot], on: YABU.allies(skill, 0, names.length)?.at(-1) };
  }
  const problem = YABU.problem(GAME, team);
  assert.ok(problem === null, problem);

  const { ticks, hits } = YABU.fight(GAME, team), { tm } = ticks.at(-1);
  assert.ok([hits, ...ticks.flatMap(tick => tick.tm)].every(Number.isFinite), 'it gives what is no number');
  assert.ok(Math.max(...tm) - tm.at(-1) < 1e-5, "the fight is cut off before the boss's turn");
  const turns = ticks.flatMap(tick => tick.turns).filter(turn => turn.who === 0 && turn.form === form);
  if (turns.some(turn => turn.slot === skill.slot)) return true;
  const gaveWay = turns.some(turn => turn.slot === 'A1' && turn.barred === skill.slot);
  assert.ok(gaveWay, 'neither it nor the A1 in its place is used');
  return false;
}

test("every skill is used in a fight that goes on to the end, and where it can't be, the A1 takes its place", () => {
  // But for the Metamorphs of the alt forms, as nobody goes back.
  every(skills().filter(([, skill, , , n]) => !n || !YABU.isMorph(skill)), (skill, form, champion, n) => {
    const isThere = isUsed(withAllies(champion, skill), n, skill);
    assert.ok(isThere === !skill.never, skill.never ? 'it is used, but has "never"' : 'it is never used');
    if (!skill.needs) return;
    const { name } = GAME.champions.find(({ name }) => !isMet(skill.needs, champion.name, name));
    assert.ok(!isUsed([champion.name, name], n, skill), 'it is used without those it needs');
  });
});
