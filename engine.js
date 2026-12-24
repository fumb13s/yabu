// The fight against the Abyss Devourer, tick by tick, up to the boss's first turn. No dependencies: it runs as it is in a
// browser and in Node.
const YABU = (function () {
  const TICK = 0.07;            // of the speed, added to a turn meter each tick
  const FULL = 100 - 1e-9;      // a turn meter that gives a turn
  const LEVEL = 1e-6;           // turn meters no further apart than this tie
  const HITS = 18;              // the HP% hits a team needs
  const MOST_TICKS = 400;       // past either of these, the next turn is the boss's
  const MOST_TURNS = 200;

  const champion = (data, name) => data.champions.find(c => c.name === name);

  const skillOf = (form, slot) => form.skills.find(s => s.slot === slot);

  // Whether an aura or a boost reaches a champion: some are for one affinity or faction alone.
  const isFor = (gift, record) =>
    (!gift.affinity || gift.affinity === record.affinity) && (!gift.faction || gift.faction === record.faction);

  // A champion's listed speed in a form, with the leader's aura.
  function speed(data, team, i, form, listed) {
    if (team.leader === null) return listed;
    const { aura } = champion(data, team.champions[team.leader].name);
    const record = champion(data, team.champions[i].name);
    if (!aura || !isFor(aura, record)) return listed;
    const gain = aura.flat ?? aura.part * record.forms[form].speed;
    return listed + gain * (1 + data.presence[team.presence]);
  }

  function fight(data, team, { speeds, late } = {}) {
    const boss = team.champions.length;
    const tm = Array(boss + 1).fill(0);
    const side = team.champions.map((own, who) => {
      const record = champion(data, own.name);
      const [first, second] = record.forms;
      const listed = [own.speed];
      if (second) listed.push(own.speed2 ?? own.speed + second.speed - first.speed);
      const moved = (speeds?.[who] ?? own.speed) - own.speed;
      return {
        who, own, record,
        form: 0,
        speeds: listed.map((s, form) => speed(data, team, who, form, s + moved)),
        cooldowns: record.forms.map(form => Object.fromEntries(form.skills.map(s => [s.slot, 0]))),
        picks: own.skills.flat(),
        haste: null,
      };
    });

    const ticks = [], uncounted = [], by = side.map(() => 0);
    let hits = 0, ahead = null, tied = false;
    let taken = 0;              // turns so far, the present one included
    let waiting = 0;            // Extra Turns still to come

    const passives = c => c.record.forms[c.form].passives;

    function note(who, source, text) {
      const noted = uncounted.some(u => u.who === who && u.source === source && u.text === text);
      if (!noted) uncounted.push({ who, source, text });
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
        if (!own.length || given.has(c.record)) continue;
        given.add(c.record);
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

    function takeTurn(c, tick) {
      const form = c.form, cooldowns = c.cooldowns[form];
      taken++;
      tm[c.who] = 0;
      for (const slot in cooldowns) cooldowns[slot] = Math.max(0, cooldowns[slot] - 1);

      const planned = c.picks[0];
      const waits = planned && cooldowns[planned.skill] > 0 ? planned.skill : null;
      const pick = planned && !waits ? c.picks.shift() : { skill: 'A1' };
      const skill = skillOf(c.record.forms[form], pick.skill);
      cooldowns[skill.slot] = skill.cooldown;
      if (skill.unsure || (!c.own.crit && skill.does.some(e => e.crits))) note(c.who, skill.name, skill.text);

      const reach = to => ({
        all: () => side,
        others: () => side.filter(other => other !== c),
        self: () => [c],
        target: () => [side[pick.on]],
      })[to]();
      const effects = {
        fill: e => fill(c, reach(e.to), e.part),
        haste: e => reach(e.to).forEach(other => hasten(other, e.percent, e.turns)),
        cut: e => reach(e.to).forEach(other => {
          const left = other.cooldowns[other.form];
          for (const s of other.record.forms[other.form].skills) {
            if (!s.fixed) left[s.slot] = Math.max(0, left[s.slot] - (e.turns ?? Infinity));
          }
        }),
        extra: e => { if (!e.once || !waiting) waiting++; },
        morph: () => { c.form = 1 - c.form; waiting++; },
        hits: e => {
          if (hits < HITS && hits + e.count >= HITS) ahead = tick.tm[c.who] - tick.tm[boss];
          hits += e.count;
          by[c.who] += e.count;
        },
      };
      const before = hits;
      for (const e of skill.does) {
        if (e.crits && !c.own.crit) continue;
        for (let n = e.crits ?? 1; n > 0; n--) effects[e.do](e);
      }

      for (const p of passives(c)) if (p.at === 'turn end') fill(c, reach(p.to), p.part);
      if (c.haste && c.haste.placed !== taken && --c.haste.turns === 0) c.haste = null;
      tick.turns.push({ who: c.who, form, slot: skill.slot, waits, hits: hits - before, sum: hits });
    }

    // Whose turn a tick gives: the highest's, the boss's where it is level with that, or nobody's.
    function next() {
      if (ticks.length > MOST_TICKS || taken >= MOST_TURNS) return boss;
      const top = Math.max(...tm);
      if (top < FULL) return null;
      const level = [...tm.keys()].filter(i => top - tm[i] <= LEVEL);
      if (level.includes(boss)) return boss;
      if (level.length > 1) tied = true;
      return level.at(late ? -1 : 0);
    }

    for (const c of side) {
      const morphs = c.picks.some(p => skillOf(c.record.forms[0], p.skill).does.some(e => e.do === 'morph'));
      for (const form of morphs ? c.record.forms : c.record.forms.slice(0, 1)) {
        for (const p of form.passives) if (p.unsure) note(c.who, p.unsure, p.text);
      }
    }

    for (;;) {
      for (const c of side) tm[c.who] += c.speeds[c.form] * (1 + (c.haste ? c.haste.percent / 100 : 0)) * TICK;
      tm[boss] += data.bosses[team.boss] * TICK;
      const haste = side.map(c => c.haste && { percent: c.haste.percent, turns: c.haste.turns });
      const tick = { tm: [...tm], haste, who: null, turns: [] };
      ticks.push(tick);
      tick.who = next();
      if (tick.who === boss) return { ticks, hits, ahead, by, tied, uncounted };
      if (tick.who === null) continue;
      takeTurn(side[tick.who], tick);
      while (waiting > 0 && taken < MOST_TURNS) {
        waiting--;
        takeTurn(side[tick.who], tick);
      }
    }
  }

  return { fight, champion, speed };
})();
if (typeof module !== 'undefined') module.exports = YABU;
