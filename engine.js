// The fight against the Abyss Devourer, tick by tick, up to the boss's first turn, and what it says of a team. No
// dependencies: it runs as it is in a browser and in Node.
const YABU = (function () {
  const TICK = 300647710 / 2 ** 32;  // of the speed, added to a turn meter each tick: the game's 0.07, a hair less
  const FULL = 100 - 1e-9;      // a turn meter that gives a turn
  const LEVEL = 1e-6;           // turn meters no further apart than this tie
  const ROUNDING = 1e-6;        // points of speed: more than rounding can add to a `room`
  const HITS = 18;              // the HP% hits a team needs
  const MOST_TICKS = 400;       // past either of these, the next turn is the boss's
  const MOST_TURNS = 200;
  const LEAST_SPEED = 1;        // as the game lists it, whole
  const MOST_SPEED = 700;
  const MOST_CHAMPIONS = 6;
  const MOST_GEMS = 2;          // of Invigorated

  const isWhole = (value, least, most) => Number.isInteger(value) && value >= least && value <= most;

  const isSpeed = value => isWhole(value, LEAST_SPEED, MOST_SPEED);

  // A Journal takes the place of one gem.
  const roomForGems = ({ journal }) => journal ? MOST_GEMS - 1 : MOST_GEMS;

  const champion = (data, name) => data.champions.find(c => c.name === name);

  // The places of the others in the team, beside champion i, of a faction or with one of some names.
  const among = (data, team, i, { faction, names }) => [...team.champions.keys()].filter(place => {
    const { name } = team.champions[place];
    return place !== i && (names ? names.includes(name) : champion(data, name).faction === faction);
  });

  // Whether so many of those others are in the team, or more.
  const areThere = (data, team, i, those) => among(data, team, i, those).length >= those.allies;

  // Whom each word for `to` means in the data: whether the champion at a place is one of them, where champion i uses its skill
  // `on` the one at another, if on any.
  const REACHES = {
    all: () => true,
    others: (place, i) => place !== i,
    self: (place, i) => place === i,
    target: (place, i, on) => place === on,
    rest: (place, i, on) => place !== on,
  };

  // The places of all whom an effect of champion i's reaches, in the team's order. One without a `to` is for champion i alone,
  // but Increase SPD to share is for all others. A list of names never means champion i itself.
  function reached(data, team, i, { do: what, to = what === 'spread' ? 'others' : 'self' }, on) {
    return Array.isArray(to) ? among(data, team, i, { names: to })
      : [...team.champions.keys()].filter(place => REACHES[to](place, i, on));
  }

  // Champion i's record as it is in its team: whether each skill is `usable`, what of it comes here in `does` and the rest in
  // `left`, and only the passives that are there.
  function member(data, team, i) {
    const record = champion(data, team.champions[i].name);
    const holds = ({ needs, unless }) =>
      (!needs || areThere(data, team, i, needs)) && (!unless || !areThere(data, team, i, unless));
    const inTeam = skill => ({
      ...skill,
      usable: !skill.never && holds(skill),
      does: skill.does.filter(holds),
      left: skill.does.filter(e => !holds(e)),
    });
    const forms = record.forms.map(form =>
      ({ ...form, skills: form.skills.map(inTeam), passives: form.passives.filter(holds) }));
    return { ...record, forms };
  }

  const skillOf = (form, slot) => form.skills.find(s => s.slot === slot);

  const isMorph = skill => skill.does.some(e => e.do === 'morph');

  // The skill that leads a champion from its base form to its alt form, where it has one.
  const morphOf = ({ forms: [base] }) => base.skills.find(isMorph);

  // The cooldowns in a form, by slot, with every skill ready.
  const allReady = ({ skills }) => Object.fromEntries(skills.map(s => [s.slot, 0]));

  // Puts a champion in its alt form.
  function morph(c) {
    c.form = 1;
    c.cooldowns = allReady(c.record.forms[1]);
  }

  // What a skill does for each critical hit comes only where its user has 100% crit.
  const comes = (effect, own) => !effect.crits || own.crit;

  // Whether what the data asks of an effect is so: critical hits, the first use of the skill, one ally or any other (`name` is
  // that of the one it is used on), no Extra Turn waiting for its user. An A1 that `joins` has nobody join in turn.
  const isMet = (e, own, { isFirst, name, isWaiting, joins }) => comes(e, own) && (!e.first || isFirst) &&
    (!e.on || e.on === name) && (!e.notOn || e.notOn !== name) && (!e.once || !isWaiting) && (e.do !== 'join' || !joins);

  const isForOne = ({ aim }) => aim === 'ally' || aim === 'other ally';

  // The places in a team of `size` that champion i's skill can be used on, or null where it isn't used on one ally.
  const allies = (skill, i, size) => isForOne(skill)
    ? [...Array(size).keys()].filter(place => place !== i || skill.aim === 'ally') : null;

  // What the game lists for the alt form of a champion with this listed speed.
  const otherSpeed = ({ forms: [base, other] }, speed) => speed + other.speed - base.speed;

  // Whether an aura or a boost reaches a champion: some are for one affinity or faction alone.
  const isFor = (gift, record) =>
    (!gift.affinity || gift.affinity === record.affinity) && (!gift.faction || gift.faction === record.faction);

  // The aura of the team's leader, or null for none.
  const leadersAura = (data, team) => team.leader === null ? null : champion(data, team.champions[team.leader].name).aura;

  // What an aura adds to a champion's speed, by its form.
  function gains(data, team, aura, record) {
    const reaches = aura && isFor(aura, record), stronger = 1 + data.presence[team.presence];
    return record.forms.map(({ speed }) => reaches ? (aura.flat ?? aura.part * speed) * stronger : 0);
  }

  // A champion's listed speed in a form, with the leader's aura.
  const speed = (data, team, i, form, listed) =>
    listed + gains(data, team, leadersAura(data, team), champion(data, team.champions[i].name))[form];

  // The forms that count for a champion: the alt form only where it morphs.
  const formsSeen = (record, own) => own.morphs ? record.forms : record.forms.slice(0, 1);

  // The skill a champion uses on its next turn, after so many `turns`: on its first the Metamorph, where it morphs, or else the
  // one with the flag; then the one with the lowest number that is ready; and the A1 where there is none. Beside it stand the
  // place of the ally it is used `on`, or null, and the skill that gave way, if any did: `barred`, one that can't be used, or
  // `waits`, one on cooldown.
  function choose({ own, record, form, turns, cooldowns }) {
    const { order, starts, on: chosen } = own.skills[form], skillAt = slot => skillOf(record.forms[form], slot);
    const canUse = slot => skillAt(slot).usable;
    const opener = turns === 0 ? (own.morphs ? morphOf(record).slot : starts) : undefined;
    const wanted = opener ? [opener, ...order] : order;
    const slot = wanted.find(slot => canUse(slot) && cooldowns[slot] === 0) ?? 'A1';
    const skill = skillAt(slot), on = isForOne(skill) ? chosen : null;
    // On a first turn nothing is on cooldown yet.
    if (opener) return { skill, on, waits: null, barred: slot === opener ? null : opener };
    const waits = slot === 'A1' ? order.find(canUse) ?? null : null;
    return { skill, on, waits, barred: slot === 'A1' && !waits ? order[0] ?? null : null };
  }

  // The places of those level with the highest turn meter, each at 100 itself, not only level with one who is.
  function levelIn(tm, top = Math.max(...tm)) {
    const level = [];
    for (let who = 0; who < tm.length; who++) if (tm[who] >= FULL && top - tm[who] <= LEVEL) level.push(who);
    return level;
  }

  // What all the fights of a team have in common, whatever the speeds.
  function prepare(data, team) {
    const aura = leadersAura(data, team);
    const champions = team.champions.map((own, who) => {
      const record = member(data, team, who);
      const [base, other] = record.forms;
      const listed = [own.speed];
      if (other) listed.push(own.speed2 ?? otherSpeed(record, own.speed));
      return {
        who, own, record, listed,
        gains: gains(data, team, aura, record),
        cooldowns: allReady(base),
        unsure: formsSeen(record, own).flatMap(form => form.passives.filter(p => p.unsure)),
      };
    });
    return { data, team, champions, bossSpeed: data.bosses[team.boss] };
  }

  // Plays a fight up to the boss's first turn, or until `enough` hits have landed.
  //   speeds  listed speeds in place of the team's, by place
  //   first   picks who goes first of those who tie
  //   watch   {who, step, room}: `room` is narrowed to how many points the listed speed of `who` has to go, up for a `step`
  //           of 1 or down for -1, before a tick can give another turn
  function play({ data, team, champions, bossSpeed }, { speeds, first, watch, enough = Infinity }) {
    const boss = champions.length;
    const tm = Array(boss + 1).fill(0);
    const side = champions.map(({ who, own, record, listed, gains, cooldowns }) => {
      const moved = (speeds?.[who] ?? own.speed) - own.speed;
      return {
        who, own, record,
        form: 0,
        speeds: listed.map((s, form) => s + moved + gains[form]),
        perSpeed: 0,            // what each point of its speed has added to its turn meter
        cooldowns: { ...cooldowns },  // of the form it is in
        turns: 0,               // how many it has had
        known: [],              // the skills it has used, each form's its own
        haste: null,
      };
    });

    const ticks = [], uncounted = [];
    const by = side.map(() => 0);  // each one's hits, also with an A1 that joined
    let hits = 0, ahead = null, tied = false;
    let tick = null;            // the present one
    let turn = null;            // the present one: `joined`, the places of those who joined, `did`, the effects that came
    let taken = 0;              // turns so far, the present one included
    const waiting = [];         // those with an Extra Turn still to come, in the order they were given

    const formOf = c => c.record.forms[c.form];
    const passives = c => formOf(c).passives;
    const skillAt = (c, slot) => skillOf(formOf(c), slot);

    // Those whom an effect of `c`'s reaches. `target` is the one it uses its skill on, if any.
    const reach = (e, c, target) => reached(data, team, c.who, e, target?.who).map(place => side[place]);

    // Notes, once, something of a champion's that isn't counted: a passive by its name, a skill by its form and slot.
    function note(named, { text, luck }) {
      const noted = uncounted.some(u => u.text === text && Object.keys(named).every(key => u[key] === named[key]));
      if (!noted) uncounted.push({ ...named, text, ...(luck && { luck }) });
    }

    // The boosts of what `to` receives from `giver`, added up. Two of one champion boost the team once.
    function boost(giver, to) {
      let sum = to.own.gems * data.invigorated;
      if (giver.own.supersonic) sum += data.supersonic;
      if (giver !== to) sum += data.journal[giver.own.journal];
      for (const p of passives(to)) if (p.boosts === 'received') sum += p.part;
      const given = new Set();
      for (const c of side) {
        const own = passives(c).filter(p => p.boosts === 'team');
        if (!own.length || given.has(c.record.name)) continue;
        given.add(c.record.name);
        for (const p of own) if (isFor(p, to.record)) sum += p.part;
      }
      return sum;
    }

    function fill(giver, to, part) {
      for (const c of to) tm[c.who] += 100 * part * (1 + boost(giver, c));
    }

    // A stronger Increase SPD takes the place of a weaker one; of two as strong, the one held stays only if it lasts longer.
    function hasten(c, percent, turns) {
      const held = c.haste;
      if (held && (held.percent > percent || (held.percent === percent && held.turns > turns))) return;
      c.haste = { percent, turns, placed: taken };
    }

    // What each effect does to those it reaches, `to`, where `c` uses the skill, or joins with it.
    const effects = {
      fill: ({ part, each = 0 }, to, c) => fill(c, to, part + each * side.length),
      haste: ({ percent, turns }, to) => to.forEach(other => hasten(other, percent, turns)),
      prolong: ({ turns }, to) => { for (const { haste } of to) if (haste) haste.turns += turns; },
      spread: (e, to, c) => to.forEach(other => hasten(other, c.haste.percent, c.haste.turns)),
      cut: ({ turns, skill }, to) => to.forEach(other => {
        const left = other.cooldowns;
        for (const { slot, fixed } of formOf(other).skills) {
          if (!fixed && (!skill || slot === skill)) left[slot] = Math.max(0, left[slot] - (turns ?? Infinity));
        }
      }),
      extra: (e, to) => waiting.push(...to),
      morph: (e, to, c) => { morph(c); waiting.push(c); },
      hits: ({ count }, to, c) => {
        if (hits < HITS && hits + count >= HITS) ahead = tick.tm[tick.who] - tick.tm[boss];
        hits += count;
        turn.hits += count;
        turn.sum += count;
        by[c.who] += count;
      },
      join: (e, to) => {
        turn.joined.push(...to.map(({ who }) => who));
        for (const other of to) use(other, skillAt(other, 'A1'), { joins: true });
      },
    };

    // Plays what a skill does, used by `c` on `target`, if on any, in its turn, or as the A1 with which it `joins` in a turn,
    // its own or another's.
    function use(c, skill, { target, joins = false }) {
      if (skill.unsure || skill.luck || !skill.does.every(e => comes(e, c.own))) {
        note({ who: c.who, form: c.form, slot: skill.slot }, skill);
      }
      const isFirst = !c.known.includes(skill), name = target?.record.name;
      if (isFirst) c.known.push(skill);
      // Whether there is anything for it to do: not where it reaches nobody, where its user has no Increase SPD to share, or
      // where nobody has one to make longer.
      const hasUse = (e, to) => to.length > 0 && (e.do !== 'spread' || c.haste) &&
        (e.do !== 'prolong' || to.some(other => other.haste));
      for (const e of skill.does) {
        const to = reach(e, c, target);
        if (!isMet(e, c.own, { isFirst, name, isWaiting: waiting.includes(c), joins }) || !hasUse(e, to)) continue;
        turn.did.push(e);
        for (let n = e.crits ?? 1; n > 0; n--) effects[e.do](e, to, c);
      }
    }

    function takeTurn(c) {
      const { form, cooldowns } = c;
      taken++;
      tm[c.who] = 0;
      c.perSpeed = 0;
      for (const slot in cooldowns) cooldowns[slot] = Math.max(0, cooldowns[slot] - 1);

      const { skill, on, waits, barred } = choose(c);
      c.turns++;
      cooldowns[skill.slot] = skill.cooldown;
      turn = { who: c.who, form, slot: skill.slot, on, waits, barred, joined: [], did: [], hits: 0, sum: hits };
      tick.turns.push(turn);
      use(c, skill, { target: side[on] });

      for (const p of passives(c)) if (p.at === 'turn end') fill(c, reach(p, c), p.part);
      if (c.haste && c.haste.placed !== taken && --c.haste.turns === 0) c.haste = null;
    }

    // Whose turn a tick gives: the highest's, the boss's where it is level with that, or nobody's.
    function next() {
      if (ticks.length > MOST_TICKS || taken >= MOST_TURNS) return boss;
      const top = Math.max(...tm);
      if (top < FULL) return null;
      if (top - tm[boss] <= LEVEL) return boss;
      const level = levelIn(tm, top);
      if (level.length === 1) return level[0];
      tied = true;
      return first(level);
    }

    // Narrows the room to what this tick leaves. What comes in a turn, with the A1s that join in it and the Extra Turns after
    // it, goes by the turns so far, never by a speed. So while each tick before gave its turn to the same champion, each point
    // of the watched one's speed adds `perSpeed` to its turn meter here, and nothing to any other.
    // Going up, it can only take a turn that isn't its own, for which it has to be at 100 and level with the highest of the
    // rest. Going down, it can only lose its own, once it is below 100 or level with the highest of the rest. Either way
    // the higher of the two is where the turn can change. In a tie the turn can be either's, so level counts from LEVEL
    // below the highest on the way up, and from LEVEL above it on the way down.
    function narrow() {
      const { who, step } = watch, isOwn = tick.who === who;
      if (isOwn !== (step < 0)) return;
      const rest = Math.max(...tm.filter((_, i) => i !== who));
      const gap = isOwn ? tm[who] - Math.max(FULL, rest + LEVEL) : Math.max(FULL, rest - LEVEL) - tm[who];
      watch.room = Math.min(watch.room, gap / side[who].perSpeed);
    }

    for (const { who, unsure } of champions) for (const p of unsure) note({ who, source: p.unsure }, p);

    for (;;) {
      for (const c of side) {
        const pace = 1 + (c.haste ? c.haste.percent / 100 : 0);
        tm[c.who] += c.speeds[c.form] * pace * TICK;
        c.perSpeed += pace * TICK;
      }
      tm[boss] += bossSpeed * TICK;
      const haste = side.map(c => c.haste && { percent: c.haste.percent, turns: c.haste.turns });
      tick = { tm: [...tm], haste, who: null, turns: [] };
      ticks.push(tick);
      tick.who = next();
      if (watch) narrow();
      if (tick.who === null) continue;
      if (tick.who === boss) break;
      takeTurn(side[tick.who]);
      while (waiting.length && taken < MOST_TURNS) takeTurn(waiting.shift());
      if (hits >= enough) break;
    }
    return { ticks, hits, ahead, by, tied, uncounted };
  }

  function fight(data, team, { speeds, late } = {}) {
    return play(prepare(data, team), { speeds, first: level => level.at(late ? -1 : 0) });
  }

  // The fights a team can have: at each tie, each of those level in turn goes first.
  function* orders(prepared, options) {
    const path = [];            // for each tie, who goes first, then who is still to try
    let tie;
    function first(level) {
      if (tie === path.length) path.push(level);
      return path[tie++][0];
    }
    do {
      tie = 0;
      yield play(prepared, { ...options, first });
      while (path.at(-1)?.length === 1) path.pop();
      path.at(-1)?.shift();
    } while (path.length);
  }

  // The tie at which a fight of a team first parts from another: its place among the ticks, who is level there, who goes
  // first in the other fight, and the other's hits.
  function parting(fight, other) {
    const tick = fight.ticks.findIndex(({ who }, n) => who !== other.ticks[n].who);
    return { tick, level: levelIn(fight.ticks[tick].tm), first: other.ticks[tick].who, hits: other.hits };
  }

  // The HP% hits that two turns of a champion hold, its first and one more, each with every skill ready at its start, with the
  // Extra Turns the champion gives itself, and with its own A1 where its skill has that join. In one of the two no skill comes
  // twice but the A1, which gives no more Extra Turns then, or there could be no end.
  function hitsPlanned({ data, team, champions }, { who, own, record }) {
    const c = { own, record, form: 0, turns: 0 }, known = [];
    let hits = 0;
    let left;                   // the turns still to come, the present one included

    // Counts what a skill used `on` a place, if on any, brings its user, in its turn, or as the A1 with which it `joins` there,
    // which starts no cooldown.
    function use(skill, { on, joins = false }) {
      const isFirst = !known.includes(skill), isAgain = c.cooldowns[skill.slot] > 0, name = champions[on]?.record.name;
      known.push(skill);
      if (!joins) c.cooldowns[skill.slot] = 1;
      for (const e of skill.does) {
        if (!isMet(e, own, { isFirst, name, isWaiting: left > 1, joins })) continue;
        if (!reached(data, team, who, e, on).includes(who)) continue;
        if (e.do === 'hits') hits += e.count;
        if (e.do === 'join') use(skillOf(record.forms[c.form], 'A1'), { joins: true });
        if (e.do === 'morph') morph(c);
        if (e.do === 'morph' || (e.do === 'extra' && !isAgain)) left++;
      }
    }

    for (let nth = 0; nth < 2; nth++) {
      c.cooldowns = allReady(record.forms[c.form]);
      for (left = 1; left > 0; left--) {
        const { skill, on } = choose(c);
        c.turns++;
        use(skill, { on });
      }
    }
    return hits;
  }

  // The worst fight a team can have, whether the team works, and who lands fewer hits than two turns of theirs hold. In a team
  // that fails, `better` is where the fight with the most hits parts from the worst, or null where none has more than the worst.
  function judge(data, team) {
    const prepared = prepare(data, team), { champions } = prepared;
    let worst = null, best = null;
    for (const fight of orders(prepared)) {
      if (!worst || (fight.hits - worst.hits || fight.ahead - worst.ahead) < 0) worst = fight;
      if (!best || fight.hits > best.hits) best = fight;
    }
    const works = worst.hits >= HITS;
    const short = champions.map((c, who) => ({ who, landed: worst.by[who], planned: hitsPlanned(prepared, c) }));
    return {
      ...worst, works, short: short.filter(c => c.landed < c.planned),
      better: !works && best.hits > worst.hits ? parting(worst, best) : null,
    };
  }

  // The first listed speed, from champion i's present one up for a `step` of 1 or down for -1, at which the team works, or
  // at which it doesn't, as `wanted`. Null where there is none.
  // It skips the speeds that can't have another verdict. The fights at one speed all narrow the same `room`, so short of its
  // end each of them can still be had, turn for turn. Where one fails, the team goes on failing, whatever its other fights
  // do. Where all work, it goes on working, for there are no others: a tie changes only as champion i comes level with
  // someone or stops being so, and the room ends at the first of these, or before. The next speed tried is the first whole
  // one at that end or past it. In a tie there is no room, and it is the very next.
  function seek(data, team, i, step, wanted) {
    const prepared = prepare(data, team), speeds = [];
    let { speed } = team.champions[i];
    while (isSpeed(speed)) {
      speeds[i] = speed;
      const watch = { who: i, step, room: Infinity };
      let works = true;
      for (const fight of orders(prepared, { speeds, watch, enough: HITS })) {
        works = fight.hits >= HITS;
        if (!works) break;
      }
      if (works === wanted) return speed;
      speed += step * Math.max(1, Math.ceil(watch.room - ROUNDING));
    }
    return null;
  }

  // The whole listed speeds around champion i's present one with which the team works: [least, most], the most null where
  // the highest speed there is works too. Null where the team fails.
  function worksAt(data, team, i) {
    const below = seek(data, team, i, -1, false);
    if (below === team.champions[i].speed) return null;
    const above = seek(data, team, i, 1, false);
    return [below === null ? LEAST_SPEED : below + 1, above === null ? null : above - 1];
  }

  // The listed speed nearest to champion i's present one with which the team works, the higher of two as near, or null.
  function fixedAt(data, team, i) {
    const { speed } = team.champions[i];
    const above = seek(data, team, i, 1, true), below = seek(data, team, i, -1, true);
    if (above === null || below === null) return above ?? below;
    return above - speed <= speed - below ? above : below;
  }

  const isObject = value => typeof value === 'object' && value !== null && !Array.isArray(value);
  const wholeFrom = (least, most) => `a whole number from ${least} to ${most}`;

  // Text from anywhere, made safe to print in a line.
  const printable = text => text.replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '?');
  const quoted = text => `"${printable(text.slice(0, 40))}"`;

  // Which champions the data has, to say where one is missing.
  const whoIsIn = data => `It has every mythical and legendary, as of ${data.game}, and some epics and rares.`;

  // Why a team can't be played, in one line, or null. The team can be anything that JSON can hold.
  function problem(data, team) {
    if (!isObject(team)) return "This isn't a team";
    const { boss, leader, presence, champions } = team;
    if (typeof boss !== 'string' || !Object.hasOwn(data.bosses, boss)) {
      return `The boss has to be one of ${Object.keys(data.bosses).join(', ')}`;
    }
    if (!Array.isArray(champions) || !isWhole(champions.length, 1, MOST_CHAMPIONS)) {
      return 'A team needs one to six champions';
    }
    const last = champions.length - 1, stars = data.presence.length - 1;
    if (leader !== null && !isWhole(leader, 0, last)) {
      const places = last ? `0 to ${last}` : '0';
      return `The leader has to be a champion's place in the team, counted from 0, so ${places}, or null for none`;
    }
    if (!isWhole(presence, 0, stars)) return `Intimidating Presence has to be ${wholeFrom(0, stars)}`;
    for (const [i, own] of champions.entries()) {
      const place = `Champion ${i + 1}`;
      if (!isObject(own) || typeof own.name !== 'string') return `${place} has no name`;
      const record = champion(data, own.name);
      if (!record) return `${place}: YABU doesn't have ${quoted(own.name)} at the moment. ${whoIsIn(data)}`;
      const wrong = problemOfGear(data, own, record) ?? problemOfSkills(own, record, i, champions.length);
      if (wrong) return `${place} (${record.name}): ${wrong}`;
    }
    return null;
  }

  function problemOfGear(data, own, record) {
    const levels = data.journal.length - 1, speeds = wholeFrom(LEAST_SPEED, MOST_SPEED);
    if (!isSpeed(own.speed)) return `the speed has to be ${speeds}`;
    if (own.speed2 !== undefined) {
      if (record.forms.length === 1) return 'it has no alt form for a second speed';
      if (!isSpeed(own.speed2)) return `the speed in the alt form has to be ${speeds}`;
    }
    if (typeof own.supersonic !== 'boolean') return 'Supersonic has to be true or false';
    if (typeof own.crit !== 'boolean') return '100% crit has to be true or false';
    if (!isWhole(own.journal, 0, levels)) return `the Journal has to be ${wholeFrom(0, levels)}`;
    if (!isWhole(own.gems, 0, MOST_GEMS)) return `the Invigorated gems have to be ${wholeFrom(0, MOST_GEMS)}`;
    const room = roomForGems(own);
    if (own.gems > room) return `beside a Journal there is room for ${room} Invigorated gem, not ${own.gems}`;
    return null;
  }

  function problemOfSkills({ skills, morphs }, record, i, size) {
    const isText = value => typeof value === 'string';
    if (!Array.isArray(skills) || skills.length !== record.forms.length) {
      return 'the skills have to be a list, with one entry for each of its forms';
    }
    if (!skills.every(entry => isObject(entry) && Array.isArray(entry.order) && entry.order.every(isText))) {
      return 'each entry of its skills needs "order", a list of those with a number, as ["A3", "A2"], or [] for none';
    }
    if (!skills.every(({ starts }) => starts === undefined || isText(starts))) {
      return '"starts" has to be the skill with the flag, as "A3". Leave it out for none';
    }
    for (const [form, { order, starts, on }] of skills.entries()) {
      const where = record.forms.length > 1 ? ` in its ${form ? 'alt' : 'base'} form` : '';
      if (form && starts !== undefined) return 'only a skill of its base form can have the flag';
      for (const slot of starts === undefined ? order : [...order, starts]) {
        const skill = skillOf(record.forms[form], slot);
        if (!skill) return `it has no skill ${quoted(slot)}${where}`;
        if (isMorph(skill)) return `its ${slot} can't have a number or the flag, as it is its Metamorph`;
        const reached = allies(skill, i, size);
        if (reached && !reached.includes(on)) {
          return `its ${slot} needs ${skill.aim === 'ally' ? 'an' : 'another'} ally to be used on`;
        }
      }
      if (order.includes('A1')) return "its A1 can't have a number";
      const twice = order.find((slot, n) => order.indexOf(slot) < n);
      if (twice) return `its ${twice} has more than one number`;
    }
    if (morphs !== undefined && typeof morphs !== 'boolean') return 'whether it morphs has to be true or false';
    if (morphs && record.forms.length === 1) return 'it has no alt form to morph to';
    return null;
  }

  return {
    fight, judge, worksAt, fixedAt, problem, whoIsIn, champion, among, areThere, member, speed,
    formsSeen, skillOf, isMorph, morphOf, comes, allies, otherSpeed, isObject, isWhole, isSpeed, roomForGems, printable,
    HITS, LEAST_SPEED, MOST_SPEED, MOST_GEMS,
  };
})();
if (typeof module !== 'undefined') module.exports = YABU;
