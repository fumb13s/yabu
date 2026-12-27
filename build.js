// Puts the page, its style, its scripts, the game's data and the presets into one file that needs nothing else:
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

// What stands in page.html for each part, and the element that takes its place.
const PLACES = [
  ['<link rel="stylesheet" href="page.css">', 'page.css', '<style>', '</style>'],
  ['<script type="application/json" id="data"></script>', 'data.json',
    '<script type="application/json" id="data">', '</script>'],
  ['<script type="application/json" id="preset-teams"></script>', PRESETS,
    '<script type="application/json" id="preset-teams">', '</script>'],
  ['<script src="engine.js"></script>', 'engine.js', '<script>', '</script>'],
  ['<script src="page.js"></script>', 'page.js', '<script>', '</script>'],
];

const ESCAPES = { '<': '\\u003c', '>': '\\u003e', '&': '\\u0026' };

// A part as it can stand inside its element, which these three would end early or keep from ending.
function inside(name, text) {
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
    const element = `${opens}\n${inside(name, textOf(name))}${ends}`;
    html = html.replace(place, () => element);  // not the string itself, in which a "$" would mean something
  }
  return html;
}

if (require.main === module) {
  fs.mkdirSync(path.join(__dirname, 'docs'), { recursive: true });
  fs.writeFileSync(path.join(__dirname, 'docs/index.html'), build());
}

module.exports = { build, presets, source };
