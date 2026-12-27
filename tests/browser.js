// As much of a browser as the page needs: a document read from page.html, and a user who goes about it with keys, a mouse
// or a finger. Events come in the order they have in Chrome. What it doesn't know, it refuses.
const assert = require('node:assert/strict');
const { source } = require('../build.js');
const { plain } = require('./helpers.js');

const WITHOUT_END = ['IMG', 'INPUT'];
const TYPED_IN = ['text', 'number'];

// What leads from one node to others is private, or a failed assertion would print them all.
class Node {
  #parent = null;
  get parentNode() { return this.#parent; }
  set parentNode(parent) { this.#parent = parent; }
  get isConnected() { return this.parentNode?.isConnected ?? false; }
  get nextSibling() {
    const { childNodes } = this.parentNode;
    return childNodes[childNodes.indexOf(this) + 1] ?? null;
  }
  remove() {
    const { childNodes } = this.parentNode;
    childNodes.splice(childNodes.indexOf(this), 1);
    this.parentNode = null;
  }
}

class Text extends Node {
  nodeName = '#text';
  constructor(data) { super(); this.data = data; }
  get textContent() { return this.data; }
}

class Element extends Node {
  style = {};
  #document;
  #nodes = [];
  #value = null;                // what a user or a script has put in it, in place of what its attributes say
  #checked = null;              // likewise
  #known = '';                  // the value the last `change` was for

  constructor(document, name, attributes = []) {
    super();
    this.#document = document;
    this.nodeName = this.tagName = name.toUpperCase();
    this.given = new Map(attributes);
    if (this.nodeName === 'TEMPLATE') this.content = new Element(document, '#document-fragment');
    this.#known = this.value;
  }

  get document() { return this.#document; }
  get childNodes() { return this.#nodes; }
  get attributes() { return [...this.given].map(([name, value]) => ({ name, value })); }
  hasAttribute(name) { return this.given.has(name); }
  getAttribute(name) { return this.given.get(name) ?? null; }
  setAttribute(name, value) { this.given.set(name, String(value)); }
  removeAttribute(name) { this.given.delete(name); }
  get id() { return this.getAttribute('id') ?? ''; }
  get type() { return this.getAttribute('type') ?? ''; }
  set placeholder(text) { this.setAttribute('placeholder', text); }
  get placeholder() { return this.getAttribute('placeholder') ?? ''; }
  set hidden(on) { if (on) this.setAttribute('hidden', ''); else this.removeAttribute('hidden'); }
  get hidden() { return this.hasAttribute('hidden'); }
  get dataset() {
    const own = this.attributes.filter(({ name }) => name.startsWith('data-'));
    return Object.fromEntries(own.map(({ name, value }) => [name.slice(5), value]));
  }

  get isConnected() { return this === this.document.body || super.isConnected; }
  get firstChild() { return this.childNodes[0] ?? null; }
  insertBefore(node, next) {
    node.parentNode?.childNodes.splice(node.parentNode.childNodes.indexOf(node), 1);
    this.childNodes.splice(next ? this.childNodes.indexOf(next) : this.childNodes.length, 0, node);
    node.parentNode = this;
  }
  // The focus is lost with what has it, of which not every browser tells.
  remove() {
    const { document } = this, had = this.contains(document.activeElement) ? document.activeElement : null;
    super.remove();
    if (!had) return;
    document.activeElement = document.body;
    if (document.tellsOfLoss) document.fire('focusout', had);
  }
  contains(node) {
    for (; node; node = node.parentNode) if (node === this) return true;
    return false;
  }
  // The elements in it that pass a test, in their order.
  all(passes, found = []) {
    for (const node of this.childNodes) {
      if (!(node instanceof Element)) continue;
      if (passes(node)) found.push(node);
      node.all(passes, found);
    }
    return found;
  }
  first(passes) {
    for (const node of this.childNodes) {
      const found = node instanceof Element && (passes(node) ? node : node.first(passes));
      if (found) return found;
    }
    return null;
  }

  matches(selector) {
    if (selector === ':focus-visible') return this === this.document.activeElement && this.document.byKey;
    const known = selector.match(/^([a-z]*)(?:\.([a-z]+))?(?:\[([a-z-]+)\])?$/);
    assert.ok(known, `unknown selector ${selector}`);
    const [, name, kind, attribute] = known, kinds = (this.getAttribute('class') ?? '').split(' ');
    return (!name || name.toUpperCase() === this.nodeName) && (!kind || kinds.includes(kind)) &&
      (!attribute || this.hasAttribute(attribute));
  }
  closest(selector) { return this.matches(selector) ? this : this.parentNode?.closest(selector) ?? null; }

  get textContent() { return this.childNodes.map(node => node.textContent).join(''); }
  set textContent(text) {
    for (const node of [...this.childNodes]) node.remove();
    if (text) this.insertBefore(new Text(text), null);
  }
  set innerHTML(html) {
    const into = this.content ?? this;
    for (const node of [...into.childNodes]) node.remove();
    into.#read(html);
  }
  #read(html) {
    const open = [this];
    let read = 0;
    for (const found of html.matchAll(/<(\/?)([a-z]\w*)((?:\s+[\w-]+(?:="[^"]*")?)*)\s*>|([^<]+)/g)) {
      assert.equal(found.index, read, `not HTML: ${html.slice(read, read + 80)}`);
      read += found[0].length;
      const [, end, name, attributes, text] = found, parent = open.at(-1);
      if (text) parent.insertBefore(new Text(plain(text)), null);
      else if (end) assert.equal(open.pop().nodeName, name.toUpperCase());
      else {
        const given = [...attributes.matchAll(/([\w-]+)(?:="([^"]*)")?/g)];
        const element = new Element(this.document, name, given.map(([, name, value = '']) => [name, plain(value)]));
        parent.insertBefore(element, null);
        if (!WITHOUT_END.includes(element.nodeName)) open.push(element);
      }
    }
    assert.deepEqual([read, open.length], [html.length, 1], 'HTML that ends too early');
  }

  // For a menu, the option chosen, as long as there is one with that value. For a box "on", whether it is ticked or not.
  get value() {
    const unsaid = this.type === 'checkbox' ? 'on' : '';
    if (this.nodeName !== 'SELECT') return this.#value ?? this.getAttribute('value') ?? unsaid;
    const chosen = this.childNodes.find(option => option.value === this.#value) ??
      this.childNodes.find(option => option.hasAttribute('selected')) ?? this.childNodes[0];
    return chosen?.value ?? '';
  }
  set value(value) { this.#known = this.#value = String(value); }
  get checked() { return this.#checked ?? this.hasAttribute('checked'); }
  set checked(on) { this.#checked = on; }

  // What a user puts in it. A script that sets the value leaves no change to tell of.
  edit(value) { this.#value = value; }
  tell() {
    if (!TYPED_IN.includes(this.type) || this.value === this.#known) return;
    this.#known = this.value;
    this.document.fire('change', this);
  }

  get takesFocus() {
    return !this.hidden && (['BUTTON', 'INPUT', 'SELECT'].includes(this.nodeName) || this.matches('a[href]') ||
      this.hasAttribute('tabindex'));
  }
  focus() { this.document.focus(this); }
  // Nothing is laid out here: where an element is, and how large, is for a test to say. One that isn't shown has no size.
  size = { width: 0, height: 0 };
  get offsetWidth() { return this.style.display === 'none' ? 0 : this.size.width; }
  get offsetHeight() { return this.style.display === 'none' ? 0 : this.size.height; }
  getBoundingClientRect() { return { left: 0, right: 0, top: 0, bottom: 0 }; }
}

// What is remembered from before: the team as `stored`, and the look. The `system` is set to light or dark, or null in a browser
// that can't say.
function browser({
  hash = '', stored = null, look = null, system = 'light', blocked = false, agent = '', tellsOfLoss = true,
} = {}) {
  const heard = {}, store = new Map([['yabu', stored], ['yabu-look', look]].filter(([, value]) => value !== null));
  const refuse = () => { throw new Error('blocked'); };
  const listen = (type, listener) => (heard[type] ??= []).push(listener);

  const document = {
    byKey: false, tellsOfLoss, addEventListener: listen,
    createElement: name => new Element(document, name),
    getElementById: id => document.body.first(element => element.id === id),
    querySelectorAll: selector => document.documentElement.all(element => element.matches(selector)),
    fire: (type, target, more) => { for (const listener of heard[type] ?? []) listener({ type, target, ...more }); },
    // The field left tells of its change, then the focus leaves, and only then does it come to the next, if that is there.
    focus(next) {
      const last = document.activeElement;
      if (next === last) return;
      document.activeElement = document.body;
      if (last !== document.body) {
        last.tell();
        document.fire('focusout', last);
      }
      if (!next?.isConnected) return;
      document.activeElement = next;
      document.fire('focusin', next);
    },
  };
  document.documentElement = new Element(document, 'html');
  document.body = document.activeElement = new Element(document, 'body');
  document.documentElement.insertBefore(document.body, null);
  document.body.innerHTML = source('page.html').match(/<body>(.*)<\/body>/s)[1];

  const onSystem = [];          // what hears of a change of the system's setting
  function matchMedia(query) {
    assert.equal(query, '(prefers-color-scheme: dark)');
    return {
      get matches() { return system === 'dark'; },
      addEventListener(type, listener) {
        assert.equal(type, 'change');
        onSystem.push(listener);
      },
    };
  }

  const window = {
    ...(system && { matchMedia }),
    location: { hash }, navigator: { userAgent: agent }, innerWidth: 1400, innerHeight: 900, addEventListener: listen,
    history: { replaceState: (state, title, url) => blocked ? refuse() : void (window.location.hash = url) },
    get localStorage() {
      if (blocked) refuse();
      return {
        getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value),
        removeItem: key => store.delete(key),
      };
    },
  };

  // ---- The user

  let selected = false;         // whether all in the field is selected, as Tab leaves it

  // A key goes down, does what it does, and comes up on whatever has the focus by then.
  function key(name, act = () => {}) {
    document.byKey = true;
    document.fire('keydown', document.activeElement, { key: name });
    act(document.activeElement);
    document.fire('keyup', document.activeElement, { key: name });
  }
  const controls = () => document.body.all(element => element.takesFocus && element.getAttribute('tabindex') !== '-1');

  let over = null;              // what the mouse is on, or what was tapped last, which is the same to a browser
  function moveTo(on, { x = 0, y = 0 } = {}) {
    const at = { clientX: x, clientY: y };
    if (on !== over) {
      if (over) document.fire('mouseout', over, { ...at, relatedTarget: on });
      over = on;
      document.fire('mouseover', on, at);
    }
    document.fire('mousemove', on, at);
    return at;
  }

  // Goes to an address inside the page, which is told of it where it is another than the present one.
  const before = [];            // the addresses that Back leads to
  function goTo(hash, isBack = false) {
    const from = window.location.hash;
    if (hash === from) return;
    if (!isBack) before.push(from);
    window.location.hash = hash;
    document.fire('hashchange', window);
  }

  // A click by the mouse or by Enter. A link leads where it says once the page has heard of the click.
  function press(on) {
    document.fire('click', on);
    const to = on.closest('a[href]')?.getAttribute('href') ?? null;
    if (to === null) return;
    assert.ok(to.startsWith('#'), `a link out of the page: ${to}`);
    goTo(to);
  }

  // What is drawn as the mouse goes down can move what it is on, and then no click comes. Two parts of the page take no room.
  const words = () => document.body.childNodes.filter(({ id }) => !['tip', 'wrong'].includes(id))
    .map(node => node.textContent).join('');
  function click(on, place) {
    const at = moveTo(on, place), among = words();
    document.byKey = selected = false;
    document.fire('mousedown', on, at);
    let next = on;
    while (next && !next.takesFocus) next = next.parentNode;
    document.focus(next);
    document.fire('mouseup', on);
    if (!on.isConnected || among !== words()) return;
    if (on.type === 'checkbox') on.checked = !on.checked;
    press(on);
    if (on.type === 'checkbox') document.fire('input', on);
  }

  return {
    document, window,
    part: document.getElementById,
    says: id => document.getElementById(id).textContent,
    kept: () => store.has('yabu') ? JSON.parse(store.get('yabu')) : null,
    lookKept: () => store.get('yabu-look') ?? null,
    // All that Tab stops at, or the control for something, by its `data-` attributes.
    controls,
    find(what, i, more) {
      const wanted = Object.entries({ do: what, i, ...more }).filter(([, value]) => value !== undefined);
      return document.body.first(({ dataset }) => wanted.every(([key, value]) => dataset[key] === String(value)));
    },

    hover: moveTo,
    leaveWindow() {
      document.fire('mouseout', over, { relatedTarget: null });
      over = null;
    },
    scroll() { document.fire('scroll', document); },
    resize() { document.fire('resize', window); },
    setSystem(to) {
      if (to === system) return;
      system = to;
      for (const listener of onSystem) listener({ type: 'change', matches: to === 'dark' });
    },
    click,
    // The finger is up before anything of the mouse comes. After a drag nothing of it does.
    tap(on, place) {
      document.fire('touchstart', on);
      document.fire('touchend', on);
      click(on, place);
    },
    drag(on) { for (const type of ['touchstart', 'touchmove', 'touchend']) document.fire(type, on); },
    tab(back = false) {
      key('Tab', from => {
        const stops = controls();
        document.focus(stops[stops.indexOf(from) + (back ? -1 : 1)]);
        selected = true;
      });
    },
    // Letters go to whatever has the focus, and nowhere where that is no field.
    type(text) {
      for (const letter of text) {
        key(letter, field => {
          if (!TYPED_IN.includes(field.type)) return;
          field.edit(selected ? letter : field.value + letter);
          selected = false;
          document.fire('input', field, { inputType: 'insertText' });
        });
      }
    },
    escape() { key('Escape'); },
    enter() { key('Enter', on => on.nodeName === 'BUTTON' || on.matches('a[href]') ? press(on) : on.tell()); },
    // Puts whole values into the field in use, or picks from the menu in use.
    fill(...values) {
      for (const value of values) {
        const field = document.activeElement;
        const offered = field.nodeName === 'SELECT' && field.childNodes.map(option => option.value);
        assert.ok(offered ? offered.includes(value) : TYPED_IN.includes(field.type), `${value} into ${field.nodeName}`);
        field.edit(value);
        document.fire('input', field, offered ? {} : { inputType: 'insertText' });
      }
    },
    // Picks from the list of the field in use. Chrome sends keys that are none, and only where the text changes tells of it.
    // With an `inputType`, '' for none, it is a browser that sends no keys, and tells of the change as the field is left.
    choose(value, inputType) {
      const field = document.activeElement, list = document.getElementById(field.getAttribute('list'));
      assert.ok(list.childNodes.some(option => option.value === value), `${value} isn't in the list`);
      const changes = field.value !== value;
      field.edit(value);
      if (inputType !== undefined) return changes && document.fire('input', field, { inputType });
      document.fire('keydown', field);
      if (changes) document.fire('input', field);
      field.tell();
      document.fire('keyup', field);
    },
    goTo: hash => goTo(hash),
    back() { goTo(before.pop(), true); },
  };
}

module.exports = { browser };
