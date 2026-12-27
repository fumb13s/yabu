const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const YABU = require('../engine.js');
const PAGE = require('../page.js');
const GAME = require('../data.json');
const { build, presets, source } = require('../build.js');
const { PRESETS, LYSSANDRA, scratch, T } = require('./helpers.js');
const { browser } = require('./browser.js');

const BUILT = build();
const { folder, written } = scratch();

// The scripts of a page as a browser finds them, each ending at the first "</script": those that hold data, or those that run.
const elementsOf = (html, isData) => [...html.matchAll(/<script\b([^>]*)>(.*?)<\/script/gis)]
  .filter(([, attributes]) => attributes.includes('application/json') === isData).map(([, , held]) => held);
const dataOf = html => elementsOf(html, true);
const scriptsOf = html => elementsOf(html, false);
const headOf = html => html.split('<body>')[0];

// Runs a page's scripts with a document, a window and whatever else they are to find.
function run(scripts, found) {
  const context = vm.createContext(found);
  for (const script of scripts) vm.runInContext(script, context);
}

// The sources with one of them changed.
const withSource = (name, change) => wanted => wanted === name ? change(source(name)) : source(wanted);

test('docs/index.html is what the sources give', () => {
  assert.ok(source('docs/index.html') === BUILT, 'docs/index.html is out of date: run node build.js');
});

test('each part is in it, whole', () => {
  assert.deepEqual(dataOf(BUILT).map(JSON.parse), [GAME, PRESETS]);
  const holds = (html, name) => scriptsOf(html).some(script => script.trim() === source(name).trim());
  assert.ok(holds(headOf(BUILT), 'look.js') && holds(BUILT, 'engine.js') && holds(BUILT, 'page.js'));
  assert.ok(headOf(BUILT).includes(source('page.css')));
  const [, icon] = BUILT.match(/<link rel="icon" type="image\/svg\+xml" href="data:image\/svg\+xml;base64,([^"]*)">/);
  assert.equal(Buffer.from(icon, 'base64').toString(), source('icon.svg'));
});

test('a file more in the folder of presets is a preset more, by its name and in the order of the names', () => {
  // With the ".json" at its end "fast-too" would come before "fast".
  for (const name of ['two-words', 'fast-too', 'fast']) written(`${name}.json`, JSON.stringify({ ...T, boss: name }));
  written('notes.txt', 'no preset');
  const [, teams] = dataOf(build(source, presets(folder)));
  assert.deepEqual(Object.entries(JSON.parse(teams)),
    ['fast', 'fast-too', 'two-words'].map(name => [name, { ...T, boss: name }]));
});

test('the one file is enough to draw the page', () => {
  const page = browser(), [data, teams] = dataOf(BUILT);
  page.part('data').textContent = data;
  page.part('preset-teams').textContent = teams;
  run(scriptsOf(BUILT), { document: page.document, window: page.window, TextEncoder, btoa });
  assert.ok(page.says('verdict').startsWith('Works: all 18'));
  assert.equal(page.part('game').textContent, GAME.game);
  assert.equal(page.window.location.hash, '#fast-lyssandra');
  assert.equal(page.part('look').textContent.trim(), 'Auto');
  assert.equal(page.document.querySelectorAll('button[data-look]')[0].getAttribute('aria-pressed'), 'true');
});

test('the head alone gives the page its look, and the switch is made to work right after its place', () => {
  for (const [look, system, wanted] of [['dark', 'light', 'dark'], ['light', 'dark', 'light'], [null, 'light', 'light'],
    [null, 'dark', 'dark']]) {
    const { document: { documentElement }, window } = browser({ look, system });
    run(scriptsOf(headOf(BUILT)), { document: { documentElement }, window });  // nothing else of the document is there yet
    assert.equal(documentElement.getAttribute('data-look'), wanted);
  }
  // Not only after all the data, or on a slow line it would stand there with no button lit.
  assert.match(BUILT, /<div id="look"(?:(?!<\/div>).)*<\/div>\s*<script>LOOK\.wire\(/s);
});

// The part of the page that fits a pattern, on one line.
const partOf = pattern => BUILT.match(pattern)[0].replace(/\s+/g, ' ');

test('a banner over the title says how far to trust it, and what it tries to count', () => {
  const banner = partOf(/<p class="banner">.*?<\/p>(?=\s*<div class="top">\s*<h1)/s);
  for (const said of ['Experimental and untested', 'only tries to count Increase SPD and Turn Meter fills']) {
    assert.ok(banner.includes(said), said);
  }
});

test("its foot names what isn't counted, and what else of its kind is", () => {
  const foot = partOf(/<footer>.*?<\/footer>/s);
  for (const named of ['masteries', 'Battle Skills', 'gear other than Supersonic, the Journal of Necrotos and Invigorated',
    'blessings other than Intimidating and Commanding Presence']) {
    assert.ok(foot.includes(named), named);
  }
});

test('nothing in it loads from anywhere, or sends anything', () => {
  const team = LYSSANDRA, judged = YABU.judge(GAME, team);
  const drawn = [PAGE.presetsHtml(PRESETS, ''), PAGE.fightHtml(GAME, team), PAGE.teamHtml(GAME, team),
    PAGE.verdictHtml(GAME, team, judged), PAGE.ticksHtml(GAME, team, judged), PAGE.listsHtml(GAME)].join('');
  const markup = BUILT.replace(/(<(script|style)\b[^>]*>).*?(?=<\/\2)/gis, '$1') + drawn;
  const loading = new RegExp('\\s(?:src|srcset|imagesrcset|href|xlink:href|data|poster|background|manifest|action|' +
    'formaction|ping)\\s*=\\s*["\']?([^"\'\\s>]*)', 'gi');
  const addresses = [...markup.matchAll(loading)].map(([, address]) => address);
  assert.ok(addresses.length > 20);  // the icons among them
  // The presets' are inside the page.
  assert.deepEqual(addresses.filter(address => !address.startsWith('data:')), Object.keys(PRESETS).map(name => `#${name}`));
  assert.doesNotMatch(markup, /http-equiv|<base\b/i);

  assert.deepEqual([...BUILT.matchAll(/@import|url\(\s*["']?(?!data:).{0,40}/gi)].map(String), []);
  const sending = /\b(fetch|XMLHttpRequest|sendBeacon|WebSocket|EventSource|RTCPeerConnection|Worker|import)\b|https?:/g;
  assert.deepEqual([...scriptsOf(BUILT).join('').matchAll(sending)].map(String), []);
});

test('a page.html with the place of a part missing, or there twice, is not built', () => {
  for (const place of ['href="icon.svg"', 'href="page.css"', 'src="look.js"', 'id="data"', 'id="preset-teams"',
    'src="engine.js"', 'src="page.js"']) {
    const line = source('page.html').split('\n').find(line => line.includes(place));
    for (const changed of [line.replace(place, 'id="x"'), `${line}\n${line}`]) {
      assert.throws(() => build(withSource('page.html', html => html.replace(line, changed))), /page\.html/, changed);
    }
  }
});

test('a page with a part that is not there is not built', () => {
  for (const name of ['icon.svg', 'page.css', 'engine.js']) {
    const read = wanted => source(wanted === name ? `no-${name}` : wanted);
    assert.throws(() => build(read), { code: 'ENOENT' }, name);
  }
});

test('a part that would end its element early is not built in', () => {
  for (const [name, text] of [['engine.js', '</script>'], ['page.js', '</SCRIPT '], ['page.js', '<!-- <script>'],
    ['look.js', '</script>'], ['page.css', '</style>']]) {
    assert.throws(() => build(withSource(name, whole => `${whole}/* ${text} */`)), new RegExp(name.replace('.', '\\.')));
  }
  const odd = { text: "</script><!-- <script>&amp; $$ $' $`" };  // the last three mean something to `replace`
  const [data, teams] = dataOf(build(withSource('data.json', () => JSON.stringify(odd)), { odd }));
  assert.doesNotMatch(data + teams, /[<>&]/);
  assert.deepEqual([data, teams].map(JSON.parse), [odd, { odd }]);
});
