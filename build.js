// Puts the page, its icon, its style, its scripts, the game's data and the presets into one file that needs nothing else:
// docs/index.html.
//   node build.js
const fs = require('node:fs');
const path = require('node:path');

const PRESETS = 'presets/*.json';  // the one part that is more than one file

const source = name => fs.readFileSync(path.join(__dirname, name), 'utf8');

// The teams of a folder, each by the name of its file without ".json", in the order of the names.
function presets(folder = path.join(__dirname, 'presets')) {
  const names = fs.readdirSync(folder).filter(file => file.endsWith('.json')).map(file => path.basename(file, '.json'));
  return Object.fromEntries(names.sort().map(name => [name, require(path.join(folder, `${name}.json`))]));
}

// What stands in page.html for each part, and what comes in its place, before the part and after it.
const PLACES = [
  ['<link rel="icon" type="image/svg+xml" href="icon.svg">', 'icon.svg',
    '<link rel="icon" type="image/svg+xml" href="data:image/svg+xml;base64,', '">'],
  ['<link rel="stylesheet" href="page.css">', 'page.css', '<style>\n', '</style>'],
  ['<script src="look.js"></script>', 'look.js', '<script>\n', '</script>'],
  ['<script type="application/json" id="data"></script>', 'data.json',
    '<script type="application/json" id="data">\n', '</script>'],
  ['<script type="application/json" id="preset-teams"></script>', PRESETS,
    '<script type="application/json" id="preset-teams">\n', '</script>'],
  ['<script src="engine.js"></script>', 'engine.js', '<script>\n', '</script>'],
  ['<script src="page.js"></script>', 'page.js', '<script>\n', '</script>'],
];

const ESCAPES = { '<': '\\u003c', '>': '\\u003e', '&': '\\u0026' };

// A part as it can stand there: the icon in base64, and all else without what would end its element early or keep it from
// ending.
function inside(name, text) {
  if (name.endsWith('.svg')) return Buffer.from(text).toString('base64');
  if (name.endsWith('.json')) return text.replace(/[<>&]/g, c => ESCAPES[c]);
  const [wrong] = text.match(/<!--|<\/script|<\/style/i) ?? [];
  if (wrong) throw new Error(`${name} can't hold "${wrong}"`);
  return text;
}

// The page as one file. `read` gives a source by its name, and `teams` are the presets by theirs.
function build(read = source, teams = presets()) {
  const textOf = name => name === PRESETS ? JSON.stringify(teams) : read(name);
  let html = read('page.html');
  for (const [place] of PLACES) {
    if (html.split(place).length !== 2) throw new Error(`page.html has to hold this once: ${place}`);
  }
  for (const [place, name, opens, ends] of PLACES) {
    const element = opens + inside(name, textOf(name)) + ends;
    html = html.replace(place, () => element);  // not the string itself, in which a "$" would mean something
  }
  return html;
}

if (require.main === module) {
  fs.mkdirSync(path.join(__dirname, 'docs'), { recursive: true });
  fs.writeFileSync(path.join(__dirname, 'docs/index.html'), build());
}

module.exports = { build, presets, source };
