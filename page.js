// The page: a team and its verdict as HTML, what each control does to the team, and the team in a link. It also holds the
// words for who leads, the verdict and the ticks, which the command prints too. All of it is pure but what stands under
// "The document", where `start` wires it to one.
const PAGE = (function () {
  const engine = typeof module === 'undefined' ? YABU : require('./engine.js');
  const LINK = '1';             // what the text of a link with a whole team starts with, as no preset's name does
  const STORED_AS = 'yabu';
  const FIRST = 'fast-lyssandra';  // the preset a first visit opens
  const TYPED = ['name', 'speed', 'speed2'];  // the fields a user types in, each named as what it holds
  const GROUPS = [
    { key: 'fills', label: 'fills Turn Meters' },
    { key: 'hits', label: 'HP% hits' },
    { key: 'cooldowns', label: 'cuts cooldowns' },
  ];

  // ---- Words

  const hundredths = part => +(100 * part).toFixed(2);
  const percent = part => `${hundredths(part)}%`;
  const counted = (n, what) => `${n} ${what}${n === 1 ? '' : 's'}`;
  // Some things, with a word before the last where there are more than one.
  const series = (things, word) =>
    things.length > 1 ? `${things.slice(0, -1).join(', ')} ${word} ${things.at(-1)}` : things[0];

  // A faction as the game shows it.
  const factionName = faction => faction === 'Samurai' ? 'Shadowkin' : faction.replace(/([a-z])([A-Z])/g, '$1 $2');

  // The affinity or the faction an aura or a boost is for alone, if it is, and whom it reaches, as "each Magic champion".
  const kindFor = ({ affinity, faction }) => affinity ?? (faction && factionName(faction));
  const eachFor = gift => ['each', kindFor(gift), 'champion'].filter(Boolean).join(' ');

  // The champions' short names, numbered where two would read the same.
  function labels(data, team) {
    const names = team.champions.map(own => engine.champion(data, own.name).short);
    const nth = (name, i) => names.slice(0, i + 1).filter(other => other === name).length;
    return names.map((name, i) => names.indexOf(name) === names.lastIndexOf(name) ? name : `${name} ${nth(name, i)}`);
  }

  // A name without what is hard to type: accents, curly quotes.
  const plainly = name => name.normalize('NFD').replace(/\p{M}/gu, '').replace(/[‘’]/g, "'");
  const loosely = name => plainly(name).replace(/\s+/g, ' ').trim().toLowerCase();
  const namedLike = (data, typed) => data.champions.filter(c => loosely(c.name).includes(loosely(typed)));

  // The champion a typed text names in full, or else the only one with it in its name.
  function named(data, typed) {
    const like = namedLike(data, typed);
    return like.find(c => loosely(c.name) === loosely(typed)) ?? (like.length === 1 ? like[0] : undefined);
  }

  // ---- A team, and what changes it

  const NO_GEAR = { supersonic: false, journal: 0, gems: 0 };

  const within = speed => Math.min(Math.max(speed, engine.LEAST_SPEED), engine.MOST_SPEED);

  const hasTwoSpeeds = ({ forms: [first, second] }) => second !== undefined && second.speed !== first.speed;

  const seated = (team, i, own) => ({ ...team, champions: team.champions.with(i, own) });
  const having = (team, i, change) => seated(team, i, { ...team.champions[i], ...change });

  // Whether champion i's skill, as from `engine.member`, is for an ally where there is none, and whether it can be used.
  const hasNobody = (skill, i, size) => engine.allies(skill, i, size)?.length === 0;
  const canUse = (skill, i, size) => skill.usable && !hasNobody(skill, i, size);

  // The form whose skills show: that in which the champion uses them.
  const formShown = ({ morphs }) => morphs ? 1 : 0;

  // What a team holds of a champion's skills in a form, without what says nothing.
  const entry = ({ order, starts, on }) =>
    ({ order, ...(starts !== undefined && { starts }), ...(on !== undefined && { on }) });

  // A form's skill for one ally, where that has a number or the flag.
  const skillForOne = ({ skills }, { order, starts }, i, size) => skills.find(skill =>
    engine.allies(skill, i, size) && (order.includes(skill.slot) || starts === skill.slot));

  // The team after a click on the number, or the flag, of champion i's skill in a form. The skill loses the one it has. Or it
  // gets one, if it can be used: the next number, or the flag, whichever skill had that. A skill for one ally then goes to
  // the first it can go to, until the user chooses another.
  function toggle(data, team, i, form, slot, isFlag) {
    const { skills } = team.champions[i], { order, starts, on } = skills[form], size = team.champions.length;
    const skill = engine.skillOf(engine.member(data, team, i).forms[form], slot);
    const has = isFlag ? starts === slot : order.includes(slot);
    if (!has && (engine.isMorph(skill) || !canUse(skill, i, size) || (slot === 'A1' && !isFlag))) return team;
    const next = { order, starts, on: on ?? engine.allies(skill, i, size)?.[0] };
    if (isFlag) next.starts = has ? undefined : slot;
    else next.order = has ? order.filter(other => other !== slot) : [...order, slot];
    return having(team, i, { skills: skills.with(form, entry(next)) });
  }

  // A champion as it comes into a team at place i, with the speed listed there: no gear, and a 1 on its last skill that, in
  // this team, surely fills everyone, cuts allies' cooldowns or has HP% hits. It morphs where only its alt form has one.
  function fresh(data, team, i, name) {
    const record = engine.champion(data, name), crit = record.groups.includes('hits'), { speed } = team.champions[i];
    const own = { name, speed, ...NO_GEAR, crit, skills: record.forms.map(() => entry({ order: [] })) };
    if (hasTwoSpeeds(record)) own.speed2 = within(engine.otherSpeed(record, speed));
    const helps = e => engine.comes(e, { crit }) && (e.do === 'hits' || (e.do === 'cut' && e.to !== 'self') ||
      (e.do === 'fill' && (e.to === 'all' || e.to === 'others')));
    const best = engine.member(data, seated(team, i, own), i).forms.map(({ skills }) =>
      skills.findLast(skill => canUse(skill, i, team.champions.length) && skill.does.some(helps)));
    const form = best.findIndex(Boolean);
    if (form < 0) return own;
    if (form) own.morphs = true;
    return toggle(data, seated(team, i, own), i, form, best[form].slot).champions[i];
  }

  const hasAura = (data, own) => Boolean(engine.champion(data, own.name).aura);
  const ableToLead = (data, team) => [...team.champions.keys()].filter(i => hasAura(data, team.champions[i]));

  // The champion whose aura gives the team the most speed in all, the first of those that give as much. Null for nobody.
  function bestLeader(data, team) {
    const gain = leader => team.champions
      .reduce((sum, _, i) => sum + engine.speed(data, { ...team, leader }, i, 0, 0), 0);
    return ableToLead(data, team).sort((a, b) => gain(b) - gain(a))[0] ?? null;
  }

  // A leader without an aura gives way to the best there is.
  function led(data, team) {
    if (team.leader === null || hasAura(data, team.champions[team.leader])) return team;
    return { ...team, leader: bestLeader(data, team) };
  }

  function swap(data, team, i, name) {
    if (name === team.champions[i].name) return team;
    const next = seated(team, i, fresh(data, team, i, name));
    // The best aura leads where the leader is gone, and where nobody could lead before, as "none" was nobody's choice then.
    const isOpen = i === team.leader || !team.champions.some(own => hasAura(data, own));
    return isOpen ? { ...next, leader: bestLeader(data, next) } : next;
  }

  function speedTyped(value) {
    const speed = Number(value);
    return engine.isSpeed(speed) ? speed : null;
  }

  const CHANGES = {
    boss: (data, team, at, value) => ({ ...team, boss: value }),
    leader: (data, team, at, value) => ({ ...team, leader: value === '' ? null : Number(value) }),
    presence: (data, team, at, value) => ({ ...team, presence: Number(value) }),
    name: (data, team, { i }, value) => engine.champion(data, value) ? swap(data, team, i, value) : null,
    speed: (data, team, { i }, value) => {
      const speed = speedTyped(value), { speed: old, speed2 } = team.champions[i];
      if (speed === null) return null;
      return having(team, i, speed2 === undefined ? { speed } : { speed, speed2: within(speed2 + speed - old) });
    },
    speed2: (data, team, { i }, value) => {
      const speed2 = speedTyped(value);
      return speed2 === null ? null : having(team, i, { speed2 });
    },
    supersonic: (data, team, { i }, value) => having(team, i, { supersonic: value }),
    crit: (data, team, { i }, value) => having(team, i, { crit: value }),
    journal: (data, team, { i }, value) => {
      const journal = Number(value), { gems } = team.champions[i];
      return having(team, i, { journal, gems: Math.min(gems, engine.roomForGems({ journal })) });
    },
    number: (data, team, { i, slot }) => toggle(data, team, i, formShown(team.champions[i]), slot),
    flag: (data, team, { i, slot }) => toggle(data, team, i, 0, slot, true),
    morph: (data, team, { i }) => {
      const { morphs, ...own } = team.champions[i];
      return seated(team, i, morphs ? own : { ...own, morphs: true });
    },
    on: (data, team, { i }, value) => {
      const { skills, ...own } = team.champions[i], form = formShown(own);
      return having(team, i, { skills: skills.with(form, { ...skills[form], on: Number(value) }) });
    },
  };

  // The team after a control, given by its `data-` attributes, is set to a value, or a button clicked. Null for a value that
  // can't count.
  const change = (data, team, { do: what, i, slot }, value) => CHANGES[what](data, team, { i: Number(i), slot }, value);

  // Whether there is no room for the n-th gem.
  const isBlocked = (own, n) => n >= engine.roomForGems(own);

  // Which of a champion's two gems are lit. A team holds only how many, so where it is one, `lone` says which.
  function litGems(own, lone = 0) {
    const one = isBlocked(own, lone) ? 0 : lone;
    return Array.from({ length: engine.MOST_GEMS }, (_, n) => own.gems > 1 || (own.gems === 1 && n === one));
  }

  function gemClick(own, n, lone) {
    const lit = litGems(own, lone);
    if (!isBlocked(own, n)) lit[n] = !lit[n];
    return { gems: lit.filter(Boolean).length, lone: lit[1] && !lit[0] ? 1 : 0 };
  }

  // ---- Links

  function encode(team) {
    const bytes = new TextEncoder().encode(JSON.stringify(team));
    const base64 = btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(''));
    return LINK + base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  // A team that can be played, with nothing in it but what a team has.
  function tidy(data, team) {
    const { boss, leader, presence } = team, size = team.champions.length;
    const champions = team.champions.map((own, i) => {
      const { speed, supersonic, journal, gems, crit, morphs } = own, record = engine.champion(data, own.name);
      const skills = own.skills.map((held, form) =>
        entry({ ...held, on: skillForOne(record.forms[form], held, i, size) && held.on }));
      const kept = { name: record.name, speed, supersonic, journal, gems, crit, skills };
      if (morphs) kept.morphs = true;
      if (hasTwoSpeeds(record)) kept.speed2 = own.speed2 ?? within(engine.otherSpeed(record, speed));
      return kept;
    });
    return led(data, { boss, leader, presence, champions });
  }

  // Whether two teams are one, in whatever order their fields are, and whatever says nothing in them.
  const isSame = (data, team, other) => JSON.stringify(tidy(data, team)) === JSON.stringify(tidy(data, other));

  // What stands after "#" for a team: the name of the preset with that team, or else the whole team.
  const address = (data, presets, team) =>
    Object.keys(presets).find(name => isSame(data, presets[name], team)) ?? encode(team);

  // The `team` a JSON text holds or, for one that can't be played, the `reason`. Neither where it holds no team at all.
  function read(data, json) {
    let held;
    try {
      held = JSON.parse(json);
    } catch {
      return {};
    }
    if (!engine.isObject(held)) return {};
    const reason = engine.problem(data, held);
    return reason ? { reason } : { team: tidy(data, held) };
  }

  // The same of a link's text.
  function decode(data, text) {
    if (!text.startsWith(LINK)) return {};
    try {
      const bytes = atob(text.slice(LINK.length).replace(/-/g, '+').replace(/_/g, '/'));
      return read(data, new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(bytes, c => c.charCodeAt(0))));
    } catch {
      return {};
    }
  }

  const UNREAD = "The link couldn't be read. It may have been cut short. The team below isn't the one it was for.";
  const notShown = (which, reason) => `${which} can't be shown. ${reason.replace(/\.?$/, '.')}`;

  // The team to open with: the link's, which can name a preset, else the one stored, else the fallback. The note says why it
  // isn't the link's or, without a link, the stored one.
  function open(data, presets, hash, stored, fallback = presets[FIRST]) {
    const link = hash.replace(/^#/, ''), last = read(data, stored);
    const linked = Object.hasOwn(presets, link) ? { team: presets[link] } : decode(data, link);
    let note = null;
    if (link && !linked.team) note = linked.reason ? notShown('The team in the link', linked.reason) : UNREAD;
    if (!link && last.reason) note = notShown('Your last team', last.reason);
    return { team: linked.team ?? last.team ?? fallback, note };
  }

  // ---- A skill in words

  // What a skill goes by on its button and in the ticks.
  const buttonName = skill => engine.isMorph(skill) ? 'Morph' : skill.slot;

  // Some names as champion `own` has them beside it: its own stands for a second one of that name.
  const beside = (own, names) =>
    names.includes(own) ? [...names.filter(name => name !== own), `another ${own}`] : names;

  // Whom `own` needs in the team, as "with 2 others of the Barbarians in the team". The team can go by another word.
  function needsText(own, { allies, faction, names }, team = 'the team') {
    const them = names ? series(beside(own, names), 'or') : `the ${factionName(faction)}`;
    const some = names ? '' : 'another of ';
    return `with ${allies > 1 ? `${allies} others of ` : some}${them} in ${team}`;
  }

  // What an effect does, of a skill that `own` uses with that `aim`, in a team of `size`. A fill says that it is one where
  // nothing before it does, as it then stands `alone`.
  function effectText(own, size, aim, e, alone = false) {
    const { to, part, each = 0, crits, turns } = e;
    const who = {
      all: 'everyone', others: 'everyone else', self: 'itself', rest: 'everyone but that ally',
      target: aim === 'ally' ? 'an ally' : 'another ally',
    }[to];
    const whom = e.on ?? (e.notOn ? `${who}, but not ${e.notOn}` : who);
    const perCrit = crits > 1 ? ` for each of ${crits} critical hits` : crits ? ' on a critical hit' : '';
    const cooldown = `${to === 'self' ? 'its' : `${whom}'s`} ${e.skill ? `${e.skill}'s cooldown` : 'cooldowns'}`;
    const asked = Array.isArray(to) ? beside(own, to) : null;  // those a skill has join by their names
    return {
      fill: () => `${percent(part + each * size)}${alone ? ' Turn Meter fill' : ''} to ${whom}${perCrit}` +
        (each ? ` (${percent(part)}, and ${percent(each)} for each champion in the team)` : ''),
      hits: () => `${percent(part)} of the target's MAX HP per hit, ${counted(e.count, 'hit')}`,
      haste: () => `${e.percent}% Increase SPD to ${whom} for ${counted(turns, 'turn')}${perCrit}`,
      prolong: () => `${counted(turns, 'more turn')} of Increase SPD for ${whom}`,
      spread: () => 'its Increase SPD for everyone else, with the turns left',
      cut: () => turns === null ? `resets ${cooldown}` : `cuts ${cooldown} by ${counted(turns, 'turn')}`,
      extra: () => to === 'target' ? `an Extra Turn for ${whom}` : 'an Extra Turn',
      morph: () => 'the alt form, with an Extra Turn',
      join: () => {
        if (to === 'self') return 'attacks with its A1';
        if (!asked) return `${who} attacks with their A1`;
        return `${series(asked, 'and')} ${asked.length > 1 ? 'attack' : 'attacks'} with their A1, if in the team`;
      },
    }[e.do]();
  }

  // The chance of what isn't counted for it. The game's text of a skill can name the one it has without books.
  const downToLuck = (luck, books = '') => `Down to luck, a chance of ${percent(luck)}${books}, so not counted`;

  // Why something of champion i's skill, as from `engine.member`, isn't counted, and what it hangs on, or why it can't be
  // used: a line for each, with the game's text after the last.
  function skillReasons(data, team, i, skill) {
    const own = team.champions[i];
    const why = skill.usable ? [
      skill.needs && `Only there ${needsText(own.name, skill.needs)}`,
      skill.luck && downToLuck(skill.luck, ' with all skill books'),
      skill.unsure && "Does something that can't be worked out, so not counted",
      skill.partly && 'Some of it is left out on purpose',
      !skill.does.every(e => engine.comes(e, own)) && "What critical hits bring isn't counted without 100% crit",
      skill.does.some(e => e.first) && 'Only as it places a debuff, which is taken to land',
      skill.left.some(e => e.first) && 'Only as it places a debuff',
    ].filter(Boolean) : [
      skill.never ? "Can't be used before the boss's first turn"
        : `Can't be used in this team, only ${needsText(own.name, skill.needs, 'it')}`,
    ];
    return why.map((reason, n) => n === why.length - 1 && skill.text ? `${reason}: ${skill.text}` : reason);
  }

  // The same for a passive that isn't counted.
  const passiveReason = ({ luck, text }) => `${luck ? downToLuck(luck) : "Can't be worked out, so not counted"}: ${text}`;

  // What a passive of champion i's does that is counted.
  function passiveText(data, team, i, { at, boosts, needs, ...e }) {
    const { name } = team.champions[i], size = team.champions.length;
    const does = at ? `${effectText(name, size, 'none', { do: 'fill', ...e }, true)} at the end of each of its turns`
      : `Turn Meter fills ${boosts === 'received' ? 'this champion' : eachFor(e)} receives are ${percent(e.part)} stronger`;
    const isShared = boosts === 'team' && engine.areThere(data, team, i, { allies: 1, names: [name] });
    return [does, needs && needsText(name, needs), isShared && `but not twice with ${beside(name, [name])}`]
      .filter(Boolean).join(', ');
  }

  // A line each: its name, its Turn Meter fill, its MAX HP damage, what else moves the turns, what of it doesn't come
  // in this team, and why something isn't counted. The skill is champion i's, as `engine.member` has it.
  function skillTip(data, team, i, skill) {
    const { name } = team.champions[i], size = team.champions.length, { aim } = skill;
    const needs = e => e.needs && needsText(name, e.needs);
    const put = (...said) => said.filter(Boolean).join(', ');
    const here = e => put(effectText(name, size, aim, e), needs(e), e.first && 'the first time');

    // Effects that come here. One for any ally but a certain champion, and one for that champion, are told together.
    function list(effects) {
      const instead = e => e.notOn && effects.find(other => other.do === e.do && other.on === e.notOn);
      const told = effects.map(instead);
      return effects.filter(e => !told.includes(e))
        .map(e => instead(e) ? `${here({ ...e, notOn: undefined })}, or ${here(instead(e))}` : here(e)).join('; ');
    }

    // An effect that doesn't come here, after the reason: whom it needs, or the teammates that keep it from coming.
    function left(e) {
      const { unless, first } = e, does = effectText(name, size, aim, e, true);
      if (!unless || !engine.areThere(data, team, i, unless)) return `Only ${needs(e)}: ${does}`;
      const against = engine.among(data, team, i, unless).map(place => labels(data, team)[place]);
      const why = first ? ', who can place the same debuff' : '';
      return `Not beside ${series(against, 'and')}${why}: ${put(does, needs(e))}`;
    }

    const hits = [];            // one for each part of MAX HP, with all that deal it
    for (const e of skill.does.filter(e => e.do === 'hits')) {
      const same = hits.find(({ part, needs }) => part === e.part && needs === e.needs);
      if (same) same.count += e.count;
      else hits.push({ ...e });
    }
    const also = list(skill.does.filter(e => e.do !== 'hits' && e.do !== 'fill'));
    return [
      skill.name,
      `Turn Meter fill: ${list(skill.does.filter(e => e.do === 'fill')) || 'none'}`,
      `MAX HP damage: ${list(hits) || 'none'}`,
      also && `Also: ${also}`,
      ...skill.left.map(left),
      ...skillReasons(data, team, i, skill),
      hasNobody(skill, i, size) && 'There is nobody else in the team to use it on.',
    ].filter(Boolean).join('\n');
  }

  // ---- Who leads, the verdict and the ticks in words, for the page and for the terminal

  function auraName(aura) {
    const kind = kindFor(aura);
    return (aura.flat ? `+${aura.flat}` : percent(aura.part)) + (kind ? ` (${kind})` : '');
  }

  // Who leads, and with which aura, as "Nekmo Thaar 19%", or "none" where that is null.
  const leaderText = (data, team, names, leader) => leader === null ? 'none'
    : `${names[leader]} ${auraName(engine.champion(data, team.champions[leader].name).aura)}`;

  // For each champion, the speeds that work, or in a failing team the nearest that mends it.
  const speedsOf = (data, team, { works }) =>
    team.champions.map((_, i) => works ? engine.worksAt(data, team, i) : engine.fixedAt(data, team, i));

  const WORKS_AT = 'works at';

  const rangeText = ([least, most]) => most === null ? `${least}+` : least === most ? `${least}` : `${least}–${most}`;

  // A champion's speeds from `speedsOf`, with the words for what they are.
  function speedsText(works, speeds) {
    if (works) return `${WORKS_AT} ${rangeText(speeds)}`;
    return speeds === null ? '' : `fixed at ${speeds}`;
  }

  // One name or more, where what is said goes for each of them and not for all together.
  function eachOf(names) {
    if (names.length === 1) return names[0];
    return `${names.length === 2 ? 'both' : 'each of'} ${series(names, 'and')}`;
  }

  // The team with the speed typed for each of some places changed by a `step`, or null where one of them can't have it.
  const withStep = (data, team, places, step) => places.reduce((moved, i) =>
    moved && change(data, moved, { do: 'speed', i }, moved.champions[i].speed + step), team);

  // The changes of 1 speed that settle a tie, in words, but only those that bring more hits: one can move something else
  // too, and lose some.
  function tieChanges(data, team, names, { hits, better: { level, first } }) {
    const others = level.filter(who => who !== first), changes = [];
    function helps(places, step) {
      const moved = withStep(data, team, places, step);
      return moved !== null && engine.judge(data, moved).hits > hits;
    }
    if (helps([first], 1)) changes.push(`1 more speed for ${names[first]}`);
    if (helps(others, -1)) changes.push(`1 less${changes.length ? '' : ' speed'} for ${eachOf(others.map(i => names[i]))}`);
    return changes;
  }

  // The line for a tie that costs hits. With further ties to settle, fewer may land than it names.
  function tieText(data, team, names, judged) {
    const { ticks, better: { tick, level, first, hits: best } } = judged, changes = tieChanges(data, team, names, judged);
    let most = `up to ${best} hits land`;
    if (best === 1) most = '1 hit can land';
    if (best >= engine.HITS) most = `all ${engine.HITS} hits can land`;
    const [one, two] = changes, either = two ? `${one}, or ${two},` : one;
    return `${series(level.map(who => names[who]), 'and')} tie on tick ${tick + 1}, and the verdict counts the ` +
      `${level.length > 2 ? 'worst' : 'worse'} order: ${names[ticks[tick].who]} first. With ${names[first]} first, ${most}.` +
      (either ? ` ${either} helps.` : '');
  }

  // The verdict, then a line for what is down to luck, one for what else isn't counted, each `left` out with a text that
  // says why, one for a tie that costs a failing team hits, and one for who stands at the edge in a team that works.
  function verdictLines(data, team, judged, speeds) {
    const { works, hits, ahead, short, uncounted, better } = judged, names = labels(data, team);
    const missed = short.map(({ who, landed, planned }) => `${names[who]} lands ${landed} of ${planned}`);
    const why = missed.length ? ` (${missed.join(', ')})` : '';
    const lines = [{ says: works
      ? `Works: all ${engine.HITS} HP% hits land before the boss moves, the last one ` +
        `${ahead < 0.05 ? 'less than 0.1' : ahead.toFixed(1)} ahead of it`
      : `Fails: ${hits} of ${engine.HITS} HP% hits before the boss moves${why}` }];

    // A skill, for the reasons its own tooltip gives, or a passive.
    function leftOut({ who, source, form, slot, text, luck }) {
      const name = `${names[who]}'s ${source ?? slot + (form ? ' in the alt form' : '')}`;
      const reasons = source ? [passiveReason({ luck, text })]
        : skillReasons(data, team, who, engine.skillOf(engine.member(data, team, who).forms[form], slot));
      return { name: luck ? `${name} (${percent(luck)})` : name, text: reasons.join('\n') };
    }
    const [lucky, unsure] = [u => u.luck, u => !u.luck].map(is => uncounted.filter(is).map(leftOut));
    if (lucky.length) lines.push({ says: 'Down to luck, not counted: ', left: lucky, isLuck: true });
    if (unsure.length) lines.push({ says: 'Not counted, may change the turns: ', left: unsure });
    if (better) lines.push({ says: tieText(data, team, names, judged) });
    const atEdge = ([least, most], { speed }) => (speed === least && least > engine.LEAST_SPEED) || speed === most;
    const edge = works ? names.filter((_, i) => atEdge(speeds[i], team.champions[i])) : [];
    if (edge.length) {
      lines.push({ says: `At the edge of what works: ${edge.join(', ')}. ` +
        'The game lists speeds without their fraction, so this can go either way.' });
    }
    return lines;
  }

  const hasteText = held => `Increase SPD ${held.percent}%, ${counted(held.turns, 'more turn')}`;

  // What came in a turn, in the order it is told. Its user's own Extra Turn shows by the skill used in it.
  const CAME = {
    cut: ({ turns, skill }) => {
      if (skill) return `${skill}'s cooldown ${turns === null ? 'reset' : `cut by ${turns}`}`;
      return turns === null ? 'reset' : `cooldowns cut by ${turns}`;
    },
    fill: () => 'fill',
    haste: () => 'Increase SPD',
    spread: () => 'Increase SPD',
    prolong: () => 'Increase SPD longer',
    extra: ({ to }) => to === 'target' && 'Extra Turn',
  };

  // Who joined a turn with an A1, as ", with Nick's A1".
  function joinedText(names, { did, joined }) {
    const join = did.find(e => e.do === 'join');
    if (!join) return '';
    const whose = { all: "everyone's", others: "everyone else's", self: 'its own' }[join.to] ??
      series(joined.map(who => `${names[who]}'s`), 'and');
    return `, with ${whose} A1`;
  }

  // What a champion did in one or more turns on end, as "Gnut 1 A3: 3 hits (3 of 18)" or "Fyna A2 on Gnut 1: reset".
  function deed(data, team, names, turns) {
    const [{ who }] = turns, { forms } = engine.champion(data, team.champions[who].name);
    const used = turns.map(turn => {
      const { form, slot, on, waits, barred } = turn, name = buttonName(engine.skillOf(forms[form], slot));
      return name + (on === null ? '' : ` on ${names[on]}`) + (waits ? ` (${waits} on cooldown)` : '') +
        (barred ? ` (${barred} can't be used)` : '') + joinedText(names, turn);
    });
    const did = turns.flatMap(turn => turn.did);
    const came = Object.keys(CAME).flatMap(kind => did.filter(e => e.do === kind).map(CAME[kind])).filter(Boolean);
    const hits = turns.filter(turn => turn.hits)
      .map(({ hits, sum }) => `${counted(hits, 'hit')} (${sum} of ${engine.HITS})`);
    const told = [...new Set(came), ...hits].join(', ');
    return `${names[who]} ${used.join(', ')}${told && `: ${told}`}`;
  }

  // What was done on a tick: by the champion it gave its turn to, and after that by an ally with an Extra Turn.
  function action(data, team, names, turns) {
    const deeds = [];           // each the turns one champion had on end
    for (const turn of turns) {
      if (deeds.at(-1)?.[0].who === turn.who) deeds.at(-1).push(turn);
      else deeds.push([turn]);
    }
    return deeds.map(turns => deed(data, team, names, turns)).join('. ');
  }

  const withAura = (data, team, i, form, listed) => engine.speed(data, team, i, form, listed).toFixed(1);

  // The table of ticks. What heads a column is a name, and for a champion and the boss a speed. A row holds the turn
  // meters, the boss's last, for each champion the Increase SPD it holds, the places of all who act on the tick, what
  // they do, and whether a skill had to give way to another.
  function ticksTable(data, team, judged) {
    const names = labels(data, team), boss = names.length;
    const heads = [
      ['Tick'],
      ...team.champions.map(({ speed }, i) => [names[i], `${speed} (${withAura(data, team, i, 0, speed)})`]),
      ['Boss', data.bosses[team.boss]],
      ['Action'],
    ];
    const rows = judged.ticks.map(({ tm, haste, who, turns }, n) => {
      // Where nobody has a turn, nobody is at 100, however near.
      const shown = tm.map(value => value.toFixed(1)).map(text => who === null && text === '100.0' ? '99.9' : text);
      return {
        tick: n + 1, tm: shown, haste,
        acts: who === boss ? [boss] : turns.map(turn => turn.who),
        act: who === boss ? "the boss's first turn" : action(data, team, names, turns),
        isOff: turns.some(turn => turn.waits || turn.barred),
      };
    });
    return { heads, rows };
  }

  // ---- HTML

  const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = text => String(text).replace(/[&<>"']/g, c => ESCAPES[c]);

  const WITHOUT_END = ['img', 'input'];

  // An element, its attributes escaped. One that is `true` is only named; one that is false or missing is left out.
  function tag(name, attributes, ...html) {
    const given = Object.entries(attributes).filter(([, value]) => value !== false && value !== undefined)
      .map(([key, value]) => value === true ? ` ${key}` : ` ${key}="${esc(value)}"`);
    return `<${name}${given.join('')}>${WITHOUT_END.includes(name) ? '' : `${html.flat().join('')}</${name}>`}`;
  }

  const option = (value, text, chosen) => tag('option', { value, selected: value === chosen }, esc(text));

  // The attributes that tell `change` which control it is.
  const control = (what, at = {}) =>
    ({ 'data-do': what, ...Object.fromEntries(Object.entries(at).map(([key, value]) => [`data-${key}`, value])) });

  const headCell = (kind, says, html) => tag('th', { class: kind, tabindex: 0, 'data-tip': says }, tag('span', {}, html));

  // A link to each preset, by its name with capitals. The one that `here` names, as from `address`, is the present one.
  function presetsHtml(presets, here) {
    const links = Object.keys(presets).map(name => {
      const says = name.split('-').map(word => word[0].toUpperCase() + word.slice(1)).join(' ');
      return tag('a', { href: `#${name}`, 'aria-current': name === here && 'true', 'data-name': says }, esc(says));
    });
    return `Presets: ${links.join(' · ')}`;
  }

  // What the leader's aura gives, made stronger by Intimidating Presence.
  function auraSum(data, team) {
    if (team.leader === null) return '';
    const { aura, forms: [{ speed }] } = engine.champion(data, team.champions[team.leader].name);
    const gain = engine.speed(data, team, team.leader, 0, 0), each = eachFor(aura);
    return aura.flat ? `= ${+gain.toFixed(2)} speed for ${each}` : `= ${percent(gain / speed)} of ${each}'s base speed`;
  }

  // What a change can redraw comes in parts, each by the id of the element that holds it. These are the fight's.
  function fightParts(data, team) {
    const names = labels(data, team);
    const leaders = [...ableToLead(data, team), null]
      .map(i => option(i ?? '', leaderText(data, team, names, i), team.leader ?? ''));
    const bosses = Object.keys(data.bosses).map(boss => option(boss, boss, team.boss));
    const stars = data.presence.map((_, n) => option(n, n ? `${n}★` : 'none', team.presence));
    return {
      boss: tag('select', control('boss'), bosses),
      'boss-speed': `${data.bosses[team.boss]} speed`,
      leader: tag('select', control('leader'), leaders),
      presence: tag('select', control('presence'), stars),
      'aura-sum': esc(auraSum(data, team)),
    };
  }

  function fightHtml(data, team) {
    const parts = fightParts(data, team);
    const part = (id, kind) => tag('span', { class: kind, id }, parts[id]);
    const label = (name, id, says) =>
      tag('label', { 'data-tip': says }, tag('span', { class: 'what' }, name), ' ', part(id));
    const boss = label('Boss', 'boss', "The boss's speed is fixed by the difficulty. Decrease SPD doesn't work on it.");
    return [
      tag('div', {}, boss, ' ', part('boss-speed', 'dim')),
      label('Aura', 'leader',
        "The team leader's speed aura. It adds its percent of each champion's base speed, not of the speed listed."),
      label('Intimidating Presence', 'presence',
        'The blessing, on any champion of the team, at its number of stars. It makes the aura stronger: ' +
        `at ${data.presence.length - 1} stars, by ${percent(data.presence.at(-1))}. Commanding Presence does the same, ` +
        'so its stars go here.'),
      part('aura-sum', 'dim'),
    ].join('');
  }

  // The columns of the team's table: its head and what that explains, and the parts in each of its cells.
  const COLUMNS = [
    { head: 'Champion', parts: ['name'], kind: 'l', says: () =>
      "Click for a list of champions who fill the team's Turn Meters, have HP% hits or cut cooldowns, or type any " +
      'other name and press Enter. Each is taken as fully ascended, with all its skill books. The order in the team ' +
      "doesn't matter." },
    { head: 'Speed', parts: ['speed', 'speed2'], kind: 'l', says: () =>
      'Total SPD as the game lists it for the champion, without any aura. The game lists speeds without their ' +
      'fraction, so with the first or the last speed that works, the plan can go either way.' },
    { head: 'with aura', parts: ['aura'], kind: 'l', says: () =>
      "Speed in the fight: the speed listed plus the leader's aura." },
    { head: WORKS_AT, parts: ['works'], says: () =>
      `The speeds around the present one, as listed, that still land all ${engine.HITS} HP% hits before the boss while ` +
      "everyone else stays the same. Speeds further off may work too: type one to see. When the hits don't land: the " +
      'nearest speed that fixes it by itself, if there is one.' },
    { head: 'Supersonic', parts: ['supersonic'], kind: 'c', says: data =>
      `All 9 pieces of the set. Turn Meter fills this champion gives are ${percent(data.supersonic)} stronger.` },
    { head: 'Journal', parts: ['journal'], kind: 'c', says: data => {
      const levels = data.journal.slice(1).map(hundredths);
      return 'The relic Journal of Necrotos. Turn Meter fills this champion gives its allies are stronger by ' +
        `${series(levels, 'or')}%, at levels 1 to ${levels.length}.`;
    } },
    { head: 'Invigorated', parts: ['gems'], kind: 'c', says: data =>
      'The Invigorated gemstone: click one to light it. Each one lit makes the Turn Meter fills this champion ' +
      `receives ${percent(data.invigorated)} stronger. The Journal has room for one.` },
    { head: '100% crit', parts: ['crit'], kind: 'c', says: () =>
      'Every hit of this champion is critical, so what its skills do for each critical hit is counted. Unchecked, it ' +
      'is only named below as not counted.' },
    { head: 'Skills', parts: ['skills'], kind: 'l', says: () =>
      'Click a skill to give it the next number. Click it again to take the number away, and those after it move up.\n' +
      "On each turn, Extra Turns too, the champion uses the lowest number that isn't on cooldown, or A1 where there is " +
      "none. A1 needs no number and can't have one. Any other skill is used only with a number or the flag.\n" +
      'Point at a skill, A1 too, for its flag, and click the flag to set it or clear it. The champion starts with that ' +
      'skill, on its first turn, whether it has a number or not. After that, the numbers decide.\n' +
      'Morph is for a champion with an alt form. While it is lit, the champion morphs on its first turn, and the ' +
      'skills beside it are those of the alt form, without a flag. Each form keeps its numbers.' },
  ];

  function gemsHtml(data, team, names, i, lone) {
    const own = team.champions[i];
    return litGems(own, lone).map((lit, n) => {
      const blocked = isBlocked(own, n);
      return tag('button', {
        type: 'button', class: 'gem', id: `gem-${i}-${n}`, ...control('gem', { i, n }),
        role: 'checkbox', 'aria-checked': `${lit}`, 'aria-disabled': blocked && 'true',
        'aria-label': `${names[i]}: Invigorated ${n + 1}`,
        'data-tip': blocked ? 'The Journal of Necrotos has room for one Invigorated.'
          : `Invigorated: ${lit ? 'worn' : 'not worn'}`,
      }, tag('img', { src: data.images.invigorated, alt: '' }));
    }).join('');
  }

  const FLAG = tag('svg', { class: 'badge', viewBox: '-2 -2 14 14', 'aria-hidden': 'true' },
    tag('path', { d: 'M2.6 1.2v7.9', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.1, 'stroke-linecap': 'round' }),
    tag('path', { d: 'M3.1 1.4 8.6 3.4 3.1 5.6z', fill: 'currentColor' }));

  // One of champion i's skills, as from `engine.member`, in a form: its flag, which the alt form has no use for, its name, and
  // its number. The A1 can't have one, so its name is no button. A skill that can't be used can still lose what it has.
  // `renew` knows it again by its id.
  function skillHtml(data, team, who, i, form, skill) {
    const { slot, luck } = skill, { order, starts } = team.champions[i].skills[form], tip = skillTip(data, team, i, skill);
    const number = order.indexOf(slot) + 1, isFirst = starts === slot, isOut = !canUse(skill, i, team.champions.length);
    const button = (what, has, rest, ...html) => tag('button', {
      type: 'button', class: what, ...control(what, { i, slot }),
      'aria-pressed': `${has}`, 'aria-disabled': isOut && !has && 'true', 'data-tip': tip, ...rest,
    }, ...html);

    const when = isFirst ? `Starts with ${slot}, on its first turn. After that, the numbers decide.`
      : `Click to start with ${slot}, on its first turn.`;
    const flag = form ? ''
      : button('flag', isFirst, { 'aria-label': `${who} starts with ${slot}`, ...(!isOut && { 'data-tip': when }) }, FLAG);
    const name = slot === 'A1' ? tag('span', { class: 'number', tabindex: 0, 'data-tip': tip }, slot)
      : button('number', number > 0, { 'aria-label': `${who}: ${slot}${number ? `, number ${number}` : ''}` },
        esc(slot), number ? tag('span', { class: 'badge' }, number) : '');
    const isUsed = number > 0 || isFirst;
    const kinds = ['skill', number && 'lit', isFirst && 'first', isOut ? 'out' : isUsed && luck && 'luck'];
    return tag('span', { class: kinds.filter(Boolean).join(' '), id: `skill-${i}-${slot}` }, flag, name);
  }

  // The skills of the form that shows, then the Morph, where there is one, and whom a skill for one ally is used on.
  function skillsHtml(data, team, names, i) {
    const own = team.champions[i], record = engine.member(data, team, i), size = team.champions.length, who = names[i];
    const form = formShown(own), held = own.skills[form], morph = engine.morphOf(record);
    const forOne = skillForOne(record.forms[form], held, i, size);
    const all = record.forms.map(({ skills }) => skills.filter(skill => !engine.isMorph(skill))), shown = all[form];
    const seg = tag('span', { class: 'seg', role: 'group', 'aria-label': `${who}: skills${form ? ' of the alt form' : ''}` },
      shown.map(skill => skillHtml(data, team, who, i, form, skill)));
    // One form can have fewer skills than the other. The room it leaves keeps the Morph in its place.
    const gap = tag('span', { class: 'gap' }).repeat(Math.max(...all.map(skills => skills.length)) - shown.length);
    const parts = [seg + gap];

    if (morph) {
      const says = form
        ? "Click to stay in the base form. Now it morphs on its first turn, and its skills here are the alt form's."
        : "Click to morph on its first turn. Its skills here are then the alt form's.";
      parts.push(tag('button', {
        type: 'button', class: 'morph', id: `morph-${i}`, ...control('morph', { i }),
        'aria-pressed': `${form > 0}`, 'aria-label': `${who}: Morph`,
        'data-tip': `${says}\n\n${skillTip(data, team, i, morph)}`,
      }, buttonName(morph)));
    }
    if (forOne) {
      parts.push(tag('select', {
        ...control('on', { i }), id: `on-${i}`,
        'aria-label': `${who}: whom ${forOne.slot} is used on`,
        'data-tip': `Whom ${forOne.slot} is used on: ${names[held.on]}.`,
      }, engine.allies(forOne, i, size).map(place => option(place, names[place], held.on))));
    }
    return parts.join(' ');
  }

  // What stands in a champion's row, but for the speeds that work.
  function rowParts(data, team, i, lone) {
    const own = team.champions[i], record = engine.champion(data, own.name), names = labels(data, team), who = names[i];
    const input = (what, label, rest) => tag('input', { ...control(what, { i }), 'aria-label': label, ...rest });
    const speed = (what, label, says) => input(what, `${who}: ${label}`,
      { type: 'number', min: engine.LEAST_SPEED, max: engine.MOST_SPEED, step: 1, value: own[what], 'data-tip': says });
    const checkbox = (what, label) => input(what, `${who}: ${label}`, { type: 'checkbox', checked: own[what] });
    const parts = {
      // Without the hint a phone's keyboard can have a key to the next field in place of Enter. What it corrects by itself
      // could pass for a pick from the list.
      name: input('name', `Champion ${i + 1}`, {
        type: 'text', list: 'groups', autocomplete: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'done',
        value: own.name,
      }),
      speed: speed('speed', 'speed'),
      speed2: '',
      aura: tag('span', { class: 'dim' }, withAura(data, team, i, 0, own.speed)),
      supersonic: checkbox('supersonic', 'Supersonic'),
      journal: tag('select', { ...control('journal', { i }), 'aria-label': `${who}: Journal of Necrotos` },
        data.journal.map((_, level) => option(level, level ? `level ${level}` : 'none', own.journal))),
      gems: gemsHtml(data, team, names, i, lone),
      crit: checkbox('crit', '100% crit'),
      skills: skillsHtml(data, team, names, i),
    };
    if (hasTwoSpeeds(record)) {
      const [base, alt] = [own.speed, own.speed2].map((listed, form) => withAura(data, team, i, form, listed));
      parts.speed = speed('speed', 'speed', 'Speed in the base form, as the game lists it.');
      parts.speed2 = speed('speed2', 'speed in the alt form',
        'Speed in the alt form, as the game lists it. It moves with the first.');
      parts.aura = tag('span', {
        class: 'dim what', 'data-tip': `${base} in the base form, ${alt} in the alt form.`,
      }, `${base} / ${alt}`);
    }
    return parts;
  }

  function teamHtml(data, team) {
    const rows = team.champions.map((_, i) => {
      const drawn = rowParts(data, team, i);
      return tag('tr', {}, COLUMNS.map(({ kind, parts }) =>
        tag('td', { class: kind }, parts.map(what => tag('span', { id: `${what}-${i}` }, drawn[what])))));
    });
    const head = COLUMNS.map(({ kind, head, says }) => headCell(kind, says(data), head));
    return tag('thead', {}, tag('tr', {}, head)) + tag('tbody', {}, rows);
  }

  // What stands in the column headed "works at": a range alone, as the head says what it is, or "fixed at" in full.
  function worksHtml(works, speeds) {
    const text = works ? rangeText(speeds) : speedsText(works, speeds);
    return text && tag('span', { class: works ? 'dim' : 'fix' }, text);
  }

  function verdictHtml(data, team, judged, speeds = speedsOf(data, team, judged)) {
    const uncounted = ({ name, text }) => tag('span', { class: 'what', tabindex: 0, 'data-tip': text }, esc(name));
    const [verdict, ...notes] = verdictLines(data, team, judged, speeds);
    return tag('div', { class: `verdict ${judged.works ? 'works' : 'fails'}` }, esc(verdict.says)) +
      notes.map(({ says, left = [], isLuck }) =>
        tag('div', { class: isLuck ? 'fix' : 'note' }, esc(says), left.map(uncounted).join(', '))).join('');
  }

  // The icon of an Increase SPD with its turns left, or the room for one.
  function hasteHtml(data, held) {
    if (!held) return tag('span', { class: 'haste' });
    return tag('span', { class: 'haste', 'data-tip': hasteText(held) },
      tag('img', { src: data.images[`haste${held.percent}`], alt: 'Increase SPD' }), tag('b', {}, held.turns));
  }

  // What the head of champion i's column of ticks explains, where the head says `label`, with a line for each of its
  // passives that is counted, then for each of which something is left out on purpose.
  function meterTip(data, team, i, label) {
    const own = team.champions[i], { name, speed, speed2 } = own;
    const alt = speed2 === undefined ? ''
      : ` In the alt form: ${speed2}, ${withAura(data, team, i, 1, speed2)} with the aura.`;
    const passives = engine.formsSeen(engine.member(data, team, i), own).flatMap(form => form.passives);
    const counts = passives.filter(p => p.at || p.boosts).map(p => `Counted: ${passiveText(data, team, i, p)}`);
    const partly = passives.filter(p => p.partly).map(({ partly, luck, text }) =>
      `Some of ${partly} is left out on purpose${luck ? `, by a chance of ${percent(luck)}` : ''}: ${text}`);
    return [`${name}: ${speed} speed listed, ${withAura(data, team, i, 0, speed)} with the aura.${alt} ` +
      `Below: the Turn Meter at each tick, framed when ${label} acts.`, ...counts, ...partly].join('\n');
  }

  // The heads from `ticksTable`, each with what it explains. The columns here are in the same order.
  function ticksHead(data, team, heads) {
    const columns = [
      { says: () => "Each tick, every Turn Meter grows by 7% of its holder's speed. The highest at 100 or more takes a " +
        'turn. A tie with the boss goes to the boss.' },
      ...team.champions.map((_, i) => ({ says: label => meterTip(data, team, i, label) })),
      { kind: 'boss', says: () =>
        `The Abyss Devourer. All ${engine.HITS} HP% hits have to land before its first turn.` },
      { kind: 'l', says: () =>
        'Who acts on that tick, with which skill, on whom where it is for one ally, with whose A1 where others ' +
        'attack too, and what it does: Turn Meter fills, Increase SPD, cooldowns cut or reset, Extra Turns for an ' +
        "ally, and HP% hits with their count so far. What a passive fills at the end of a turn is told at the head of its " +
        "champion's column instead." },
    ];
    return heads.map(([label, speed], n) => {
      const { kind, says } = columns[n];
      const [, name, number] = label.match(/^(.*?)( \d+)?$/);  // the number stays where the name is cut short
      const html = speed ? `${tag('b', {}, tag('span', {}, esc(name)), number)} ${speed}` : label;
      return headCell(kind, says(label), html);
    });
  }

  function ticksHtml(data, team, judged) {
    const { heads, rows } = ticksTable(data, team, judged), boss = team.champions.length;
    const cell = (kind, side, html) => tag('td', { class: kind }, tag('div', { class: `cell ${side}` }, html));
    const drawn = rows.map(({ tick, tm, haste, acts, act, isOff }) =>
      tag('tr', { class: acts.includes(boss) && 'boss' },
        cell(undefined, 'r', tick),
        haste.map((held, i) =>
          cell(acts.includes(i) && 'goes', 'apart', hasteHtml(data, held) + tag('span', {}, tm[i]))),
        cell('boss', 'r', tm[boss]),
        cell(`l act${isOff ? ' off' : ''}`, 'l', tag('span', {}, esc(act)))));
    return tag('thead', {}, tag('tr', {}, ticksHead(data, team, heads))) + tag('tbody', {}, drawn);
  }

  // The names to pick from: the three groups, for an empty field, and everyone, for one with something typed. A browser
  // shows an option's label beside the name, or in place of it: then, with `onlyLabels`, a group's labels hold the names too.
  function listsHtml(data, onlyLabels = false) {
    const listed = (value, label) => tag('option', { value, label });
    const groups = GROUPS.map(({ key, label }) => data.champions.filter(c => c.groups.includes(key))
      .map(({ name }) => listed(name, onlyLabels ? `${name}: ${label}` : label)));
    const everyone = data.champions.map(({ name }) => listed(name, plainly(name) !== name && plainly(name)));
    return tag('datalist', { id: 'groups' }, groups.flat()) + tag('datalist', { id: 'everyone' }, everyone);
  }

  // ---- The document

  const DESCRIBED = 'aria-describedby';  // what a tooltip or a mark gives an element, and no HTML here has

  // Makes `old` hold what `next` does, and keeps each element that is in both, by its id, or else by its place. So what has
  // the focus, or a menu open, keeps it for as long as it is there. `typing` is a field to be left alone.
  function renew(old, next, typing) {
    let at = old.firstChild;
    function drop() {
      const gone = at;
      at = at.nextSibling;
      gone.remove();
    }
    for (const to of [...next.childNodes]) {
      let from = at;
      while (to.id && from && from.id !== to.id) from = from.nextSibling;
      if (from?.nodeName !== to.nodeName || (from.id && !to.id)) {
        old.insertBefore(to, at);
        continue;
      }
      while (at !== from) drop();
      at = from.nextSibling;
      if (from === typing) continue;
      if (to.nodeName === '#text') {
        if (from.data !== to.data) from.data = to.data;
        continue;
      }
      for (const { name } of [...from.attributes]) {
        if (!to.hasAttribute(name) && name !== DESCRIBED) from.removeAttribute(name);
      }
      for (const { name, value } of to.attributes) if (from.getAttribute(name) !== value) from.setAttribute(name, value);
      const { value } = to;     // before its options are taken from it
      renew(from, to, typing);
      // What was put in a field or picked from a menu counts for more than its attributes.
      if (to.type === 'checkbox') from.checked = to.checked;
      else if (['INPUT', 'SELECT'].includes(to.nodeName) && from.value !== value) from.value = value;
    }
    while (at) drop();
  }

  // Puts a box below and to the right of a place in the window, or else above or to the left, but not higher than `least`.
  function place(box, window, { left, right, top, bottom }, least = 8) {
    const x = left + box.offsetWidth > window.innerWidth - 8 ? right - box.offsetWidth : left;
    const y = bottom + box.offsetHeight > window.innerHeight - 8 ? top - box.offsetHeight : bottom;
    box.style.left = `${Math.max(8, x)}px`;
    box.style.top = `${Math.max(least, y)}px`;
  }

  // The place an element takes in the window, with a little room above and below it.
  function around(element) {
    const { left, right, top, bottom } = element.getBoundingClientRect();
    return { left, right, top: top - 6, bottom: bottom + 6 };
  }

  // What holds the tooltip for a place on the page, if there is one. An action has one only where it is cut short, which can
  // change with the window. Whole pixels, as `scrollWidth` has them, would miss one that is cut by less.
  function tipHolder(place) {
    const cell = place.closest('.act');
    if (cell) {
      const box = cell.firstChild, [room, width] = [box, box.firstChild].map(e => e.getBoundingClientRect().width);
      if (width > room) cell.setAttribute('data-tip', cell.textContent);
      else cell.removeAttribute('data-tip');
    }
    return place.closest('[data-tip]');
  }

  // One box for the tooltip of whatever is under the mouse, was tapped last, or has the keyboard's focus. It returns what
  // brings the box up to date with what is drawn.
  function tooltips(document, window) {
    const box = document.getElementById('tip');
    let shown = null;           // what the box is for
    // A field's gives way to the reason for a mark, which stands in the same place.
    function show(holder) {
      shown = holder?.matches('input') && document.getElementById('wrong').textContent ? null : holder;
      box.textContent = shown?.getAttribute('data-tip') ?? '';
      box.style.display = shown ? 'block' : 'none';
    }
    const hide = () => show(null);
    const placeBy = ({ clientX: x, clientY: y }) =>
      place(box, window, { left: x + 14, right: x - 14, top: y - 14, bottom: y + 14 });
    // A tap on what was tapped last, as after a drag that hid the box, brings no `mouseover`.
    for (const type of ['mouseover', 'mousedown']) {
      document.addEventListener(type, event => {
        show(tipHolder(event.target));
        placeBy(event);
      });
    }
    document.addEventListener('mousemove', event => { if (shown?.contains(event.target)) placeBy(event); });
    document.addEventListener('mouseout', ({ relatedTarget }) => { if (!relatedTarget) hide(); });
    document.addEventListener('focusin', ({ target }) => {
      const holder = target.matches(':focus-visible') && target.closest('[data-tip]');
      if (!holder) return;
      show(holder);
      place(box, window, around(holder));
      target.setAttribute(DESCRIBED, 'tip');
    });
    // On a tap the box is up before the focus leaves what was tapped last.
    document.addEventListener('focusout', ({ target }) => { if (target.closest('[data-tip]') === shown) hide(); });
    // Who types in a field has read its own.
    document.addEventListener('input', ({ target }) => { if (target === shown && target.matches('input')) hide(); });
    document.addEventListener('touchmove', hide);
    document.addEventListener('keydown', ({ key }) => { if (key === 'Escape') hide(); });
    return () => show(shown?.isConnected ? tipHolder(shown) : null);
  }

  function start(document, window, data, presets) {
    const $ = id => document.getElementById(id), renewTip = tooltips(document, window);
    let team;
    let entered;                // the team as it was when the field in use was entered, for typing to start from
    let lone = [];              // for each champion with one gem, which of the two it is
    let drawn = {};             // the HTML last put in each part
    let typing = null;          // the field in use, where what it holds is the user's and not the team's

    function put(id, html) {
      if (drawn[id] === html) return;
      const next = document.createElement('template');
      next.innerHTML = drawn[id] = html;
      renew($(id), next.content, typing);
    }

    function update() {
      const judged = engine.judge(data, team), speeds = speedsOf(data, team, judged), here = address(data, presets, team);
      const parts = { presets: presetsHtml(presets, here), ...fightParts(data, team) };
      team.champions.forEach((_, i) => {
        const row = { ...rowParts(data, team, i, lone[i]), works: worksHtml(judged.works, speeds[i]) };
        for (const what in row) parts[`${what}-${i}`] = row[what];
      });
      parts.verdict = verdictHtml(data, team, judged, speeds);
      parts.ticks = ticksHtml(data, team, judged);
      for (const id in parts) put(id, parts[id]);
      renewTip();
      try {
        window.history.replaceState(null, '', `#${here}`);
      } catch { /* the address stays as it is */ }
    }

    // What is said over the team, with its x, or null for nothing.
    function say(note) {
      $('note').textContent = note ?? '';
      $('close').hidden = !note;
    }

    function begin({ team: opened, note }) {
      team = entered = opened;
      lone = [];
      drawn = {};
      $('fight').innerHTML = fightHtml(data, team);
      $('team').innerHTML = teamHtml(data, team);
      $('wrong').textContent = '';
      update();
      say(note);
    }

    // Takes a team in place of the present one. Where it comes of typing, `entered` stays as it is.
    function take(next, typed = false) {
      if (next === team) return;
      team = next;
      if (!typed) entered = team;
      update();
      try {
        window.localStorage.setItem(STORED_AS, JSON.stringify(team));
      } catch { /* the team isn't remembered */ }
    }

    // A name field in use is empty, its champion's name showing through, so that its list has the three groups.
    function empty(field) {
      typing = field;
      field.placeholder = team.champions[field.dataset.i].name;
      field.value = '';
      field.setAttribute('list', 'groups');
    }

    // Marks the field in use with what is wrong with it, shown beside it and told to a screen reader. '' clears the mark.
    function mark(field, wrong) {
      field.setAttribute('aria-invalid', Boolean(wrong));
      if (wrong) field.setAttribute(DESCRIBED, 'wrong');
      else field.removeAttribute(DESCRIBED);
      if ($('wrong').textContent !== wrong) $('wrong').textContent = wrong;  // told once, not at each letter
      renewTip();
      placeReason();
    }

    // Keeps the reason for a mark by its field, but unseen while the middle of that is out of the window or of the box its
    // table is scrolled in. It isn't hidden then, or a screen reader would tell it again.
    function placeReason() {
      const box = $('wrong');
      if (!box.textContent) return;
      const field = around(typing), table = typing.closest('.scroll').getBoundingClientRect();
      place(box, window, field, -Infinity);  // rather out of the window than over what is typed
      const x = (field.left + field.right) / 2, y = (field.top + field.bottom) / 2;
      const isInSight = x >= table.left && x <= table.right && y >= 0 && y <= window.innerHeight;
      box.style.opacity = isInSight ? '' : '0';
    }
    // Heard on the way down, as the scrolling of a table doesn't come up to the window.
    for (const type of ['scroll', 'resize']) window.addEventListener(type, placeReason, true);

    // Puts the champion of that name, if there is one, in the row of the name field in use.
    function bring(field, name) {
      const next = change(data, entered, field.dataset, name);
      if (!next) return;
      field.value = field.placeholder = name;
      take(next, true);
    }

    document.addEventListener('focusin', ({ target }) => {
      entered = team;
      if (target.dataset.do === 'name') empty(target);
    });
    document.addEventListener('mousedown', ({ target }) => {
      if (target !== document.activeElement || target.dataset.do !== 'name') return;
      if (target.value === team.champions[target.dataset.i].name) empty(target);
    });
    document.addEventListener('input', ({ target, inputType }) => {
      const what = target.dataset.do, value = target.type === 'checkbox' ? target.checked : target.value;
      if (!what) return;
      if (!TYPED.includes(what)) return take(change(data, team, target.dataset, value));
      typing = target;
      if (what === 'name') {
        target.setAttribute('list', value ? 'everyone' : 'groups');
        mark(target, namedLike(data, value).length ? ''
          : `YABU doesn't have this champion at the moment. ${engine.whoIsIn(data)}`);
        // A pick from the list isn't typing: Chrome says nothing of how its text came, and Firefox that it replaced the old.
        if (!inputType || inputType === 'insertReplacementText') bring(target, value);
        return;
      }
      // While what is typed can't count, the speed the field was entered with does, and not the last digit that was deleted.
      const next = change(data, entered, target.dataset, value);
      take(next ?? entered, true);
      mark(target, next ? '' : `This has to be a whole number from ${engine.LEAST_SPEED} to ${engine.MOST_SPEED}. ` +
        `Until then, ${entered.champions[target.dataset.i][what]} counts.`);
    });
    // Where the entry picked is what the field holds already, no `input` comes. Chrome ends every pick with a `keyup` of no key.
    // One for a field that holds its row's champion, as any that was left does, has nothing to bring.
    document.addEventListener('keyup', ({ target, key }) => {
      if (key !== undefined || target.dataset.do !== 'name') return;
      if (target.value !== team.champions[target.dataset.i].name) bring(target, target.value);
    });
    // On Enter part of a name will do, where it is one champion's alone.
    document.addEventListener('keydown', ({ target, key }) => {
      if (key !== 'Enter' || target.dataset.do !== 'name') return;
      const typed = target.value, found = named(data, typed);
      if (found) bring(target, found.name);
      else if (loosely(typed) && namedLike(data, typed).length) mark(target, 'More than one champion has this in its name.');
    });
    // A field left shows what counts, whatever was typed.
    document.addEventListener('focusout', ({ target }) => {
      const { do: what, i } = target.dataset;
      if (!TYPED.includes(what)) return;
      typing = null;
      target.value = team.champions[i]?.[what] ?? '';
      mark(target, '');
      if (what === 'name') target.setAttribute('list', 'groups');
    });
    document.addEventListener('click', ({ target }) => {
      if (target.id !== 'close') return;
      $('title').focus({ preventScroll: true });  // or the focus would be lost with the button
      say(null);
    });
    document.addEventListener('click', ({ target }) => {
      const button = target.closest('button[data-do]');
      if (!button || button.getAttribute('aria-disabled') === 'true') return;
      const { do: what, i, n } = button.dataset;
      if (what !== 'gem') return take(change(data, team, button.dataset));
      const clicked = gemClick(team.champions[i], Number(n), lone[i]);
      lone[i] = clicked.lone;
      take(having(team, Number(i), { gems: clicked.gems }));
    });
    window.addEventListener('hashchange', () => begin(open(data, presets, window.location.hash, null, team)));

    let stored = null;
    try {
      stored = window.localStorage.getItem(STORED_AS);
    } catch { /* nothing is remembered */ }
    $('lists').innerHTML = listsHtml(data, window.navigator.userAgent.includes('Firefox'));
    $('key').innerHTML = hasteHtml(data, { percent: 30, turns: 2 });
    $('game').textContent = data.game;
    begin(open(data, presets, window.location.hash, stored));
  }

  return {
    labels, named, fresh, change, gemClick, tidy, encode, address, decode, open,
    leaderText, speedsOf, speedsText, verdictLines, hasteText, ticksTable,
    skillTip, presetsHtml, fightHtml, teamHtml, worksHtml, verdictHtml, ticksHtml, listsHtml, start,
  };
})();
if (typeof module !== 'undefined') module.exports = PAGE;
