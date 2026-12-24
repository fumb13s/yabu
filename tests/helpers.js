const assert = require('node:assert/strict');
const YABU = require('../engine.js');
const DATA = require('./made_up.json');

const near = (got, want, within = 1e-6) => assert.ok(Math.abs(got - want) < within, `${got}, not ${want}`);

// The slots picked before the reset, and after it.
const picks = (before = [], after = []) => [before, after].map(slots => slots.map(skill => ({ skill })));

// A team's champion, with no gear but what is given.
const own = (name, speed, skills, gear) =>
  ({ name, speed, supersonic: false, journal: 0, gems: 0, crit: false, skills, ...gear });

// A team on Easy, with no aura and no gear: each champion's name, its speed and the slots picked for it.
const team = (...champions) => ({
  boss: 'Easy', leader: null, presence: 0,
  champions: champions.map(([name, speed, ...slots]) => own(name, speed, picks(slots))),
});

// 18 hits land, the last one 5.5 ahead of the boss.
const T = {
  boss: 'Brutal', leader: 0, presence: 6,
  champions: [
    own('Fast', 333, picks(['A3', 'A2'], ['A3', 'A2']), { supersonic: true, journal: 5, gems: 1 }),
    ...[330, 327, 324].map(speed => own('Hits', speed, picks(['A3'], ['A3']))),
    own('Second', 304, picks(['A3']), { supersonic: true, journal: 4, gems: 1 }),
    own('Clock', 289, picks(['A3']), { supersonic: true, journal: 4, gems: 1 }),
  ],
};
// That team, or another, with a champion changed, or its speed.
const having = (n, change, of = T) =>
  ({ ...of, champions: of.champions.map((c, i) => i === n ? { ...c, ...change } : c) });
const at = (n, speed) => having(n, { speed });

// The made-up data with some of its champions changed.
function dataWith(changes) {
  const data = structuredClone(DATA);
  for (const [name, change] of Object.entries(changes)) change(YABU.champion(data, name));
  return data;
}

// What a reader sees of some HTML.
const plain = text => text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
  .replace(/&amp;/g, '&');
const text = html => plain(html.replace(/<[^>]*>/g, ''));

// As much of a browser as the page needs: its parts by id, with how often each was drawn; which control has the focus; and
// a user who does things to controls.
function browser({ hash = '', stored = null, blocked = false } = {}) {
  const parts = new Map(), heard = {}, store = new Map(stored ? [['yabu', stored]] : []);
  const refuse = () => { throw new Error('blocked'); };
  function getAttribute(name) { return this[name] ?? null; }
  function part(id) {
    let html = '';
    if (!parts.has(id)) parts.set(id, {
      drawn: 0, focused: 0, style: {}, textContent: '', getAttribute,
      get innerHTML() { return html; },
      set innerHTML(next) {
        html = next;
        this.drawn++;
        if (document.activeElement?.inside === id) does('focusout', document.activeElement);  // it is gone
      },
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
    getAttribute,
    matches: () => false,
    closest(selector) {
      const fits = { 'button[data-do]': this.tagName === 'BUTTON', '[data-tip]': this['data-tip'] !== undefined };
      return fits[selector] ? this : null;
    },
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

module.exports = { DATA, near, picks, own, team, T, having, at, dataWith, plain, text, browser };
