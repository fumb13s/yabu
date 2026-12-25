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
  // The focus is lost with what has it.
  remove() {
    const { document } = this, had = this.contains(document.activeElement) ? document.activeElement : null;
    super.remove();
    if (!had) return;
    document.activeElement = document.body;
    document.fire('focusout', had);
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
    const known = selector.match(/^([a-z]*)(?:\[([a-z-]+)\])?$/);
    assert.ok(known, `unknown selector ${selector}`);
    const [, name, attribute] = known;
    return (!name || name.toUpperCase() === this.nodeName) && (!attribute || this.hasAttribute(attribute));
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

  // For a menu, the option chosen, as long as there is one with that value.
  get value() {
    if (this.nodeName !== 'SELECT') return this.#value ?? this.getAttribute('value') ?? '';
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

  get takesFocus() { return ['BUTTON', 'INPUT', 'SELECT'].includes(this.nodeName) || this.hasAttribute('tabindex'); }
  focus() { this.document.focus(this); }
  getBoundingClientRect() { return { left: 0, right: 0, top: 0, bottom: 0 }; }
}

function browser({ hash = '', stored = null, blocked = false, agent = '' } = {}) {
  const heard = {}, store = new Map(stored ? [['yabu', stored]] : []);
  const refuse = () => { throw new Error('blocked'); };
  const listen = (type, listener) => (heard[type] ??= []).push(listener);
  const tasks = [];

  const document = {
    byKey: false, addEventListener: listen,
    createElement: name => new Element(document, name),
    getElementById: id => document.body.first(element => element.id === id),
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
  document.body = document.activeElement = new Element(document, 'body');
  document.body.innerHTML = source('page.html').match(/<body>(.*)<\/body>/s)[1];

  const window = {
    location: { hash }, navigator: { userAgent: agent }, innerWidth: 1400, innerHeight: 900, addEventListener: listen,
    setTimeout: task => void tasks.push(task),
    history: { replaceState: (state, title, url) => blocked ? refuse() : void (window.location.hash = url) },
    get localStorage() {
      if (blocked) refuse();
      return { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) };
    },
  };

  function rest() {
    while (tasks.length) tasks.shift()();
  }

  // ---- The user

  let selected = false;         // whether all in the field is selected, as Tab leaves it

  function key(name) {
    document.byKey = true;
    document.fire('keydown', document.activeElement, { key: name });
  }
  const controls = () => document.body.all(element => element.takesFocus);
  function goBy(back) {
    key('Tab');
    const stops = controls();
    document.focus(stops[stops.indexOf(document.activeElement) + (back ? -1 : 1)]);
    selected = true;
  }
  // Letters go to whatever has the focus, and nowhere where that is no field.
  function letters(text) {
    for (const letter of text) {
      key(letter);
      const field = document.activeElement;
      if (!TYPED_IN.includes(field.type)) continue;
      field.edit(selected ? letter : field.value + letter);
      selected = false;
      document.fire('input', field);
    }
  }

  // What is drawn while the mouse is down can move what it is on, and then no click comes. A menu opens as the mouse goes down,
  // and the page may not be told that it goes up.
  const words = () => document.body.childNodes.filter(({ id }) => id !== 'tip').map(node => node.textContent).join('');
  let pressed = null;
  function mouseDown(on) {
    document.byKey = selected = false;
    pressed = { on, among: words() };
    document.fire('mousedown', on);
    for (let next = on; ; next = next.parentNode) if (!next || next.takesFocus) return document.focus(next);
  }
  function mouseUp() {
    const { on, among } = pressed;
    document.fire('mouseup', on);
    if (!on.isConnected || among !== words()) return;
    if (on.type === 'checkbox') on.checked = !on.checked;
    document.fire('click', on);
    if (on.type === 'checkbox') document.fire('input', on);
  }
  function press(on) {
    document.fire('mouseover', on);
    document.fire('pointerdown', on, { buttons: 1 });
    mouseDown(on);
    rest();
  }
  function release() {
    if (pressed.on.nodeName === 'SELECT') return;
    document.fire('pointerup', pressed.on, { buttons: 0 });
    mouseUp();
    rest();
  }

  return {
    document, window, words, press, release,
    part: document.getElementById,
    says: id => document.getElementById(id).textContent,
    kept: () => store.has('yabu') ? JSON.parse(store.get('yabu')) : null,
    // All that takes the focus, or the control for something, by its `data-` attributes.
    controls,
    find(what, i, more) {
      const wanted = Object.entries({ do: what, i, ...more }).filter(([, value]) => value !== undefined);
      return document.body.first(({ dataset }) => wanted.every(([key, value]) => dataset[key] === String(value)));
    },

    click(on) { press(on); release(); },
    // The finger is up before anything of the mouse comes, and that all at once.
    tap(on) {
      document.fire('pointerdown', on, { buttons: 1 });
      document.fire('touchstart', on);
      document.fire('pointerup', on, { buttons: 0 });
      document.fire('touchend', on);
      rest();
      document.fire('mouseover', on);
      mouseDown(on);
      mouseUp();
      rest();
    },
    tab(back = false) { goBy(back); rest(); },
    type(text) { letters(text); rest(); },
    tabAndType(text) { goBy(false); letters(text); rest(); },  // too fast for anything to come between
    enter() { key('Enter'); document.activeElement.tell(); rest(); },
    // Puts whole values into the field in use, or picks from the menu in use.
    fill(...values) {
      for (const value of values) {
        const field = document.activeElement;
        const offered = field.nodeName === 'SELECT' && field.childNodes.map(option => option.value);
        assert.ok(offered ? offered.includes(value) : TYPED_IN.includes(field.type), `${value} into ${field.nodeName}`);
        field.edit(value);
        document.fire('input', field);
        rest();
      }
    },
    goTo(hash) {
      window.location.hash = hash;
      document.fire('hashchange', window);
      rest();
    },
  };
}

module.exports = { browser };
