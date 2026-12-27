# Yet Another Beholder Utility: design

YABU tells a RAID: Shadow Legends team whether its plan against the Abyss Devourer works: whether 18 hits that deal a part of
the boss's MAX HP land before the boss takes its first turn. It is one page, hosted on GitHub Pages, which sends nothing
anywhere.

## Why

A team that lets the boss act before the 18th hit has most likely wasted a key, and whether it will is hard to see by hand. It
turns on six speeds, the leader's aura, who fills whose turn meter and by how much, and when cooldowns are reset. The page
works it out tick by tick, again on every change.

## Goals

- Pick six champions, type their speeds, set the gear that touches turn meters, number their skills, and see at once whether
  18 hits land.
- For each champion, the speeds around its own that work with the others as they are, or the nearest one that mends a failing
  team.
- A few teams to start from, the presets, each with a short link of its own.
- Every mythical and legendary champion, alt forms included, and those epics and rares that are of use here.
- Whatever could change the turns and isn't counted is said on the page, never left out in silence: as a warning, or in a tooltip
  where it is left out on purpose.

## Non-goals

- Damage: critical damage, the boss's cap on a hit, Giant Slayer, Soul Reap.
- HP% damage that depends on something in the fight, as on Poisons or burns.
- Gear other than Supersonic, the Journal of Necrotos and Invigorated. Masteries, Battle Skills, blessings but Intimidating
  Presence and Commanding Presence.
- Anything after the boss's first turn.
- A skill of the base form before a Metamorph, or a Metamorph back. Next to no champion does something that counts in both forms.

## What counts

**The ticks.** Before each turn, every turn meter grows by speed × 0.07, at least once, then until the highest is at 100. The game
holds 0.07 as 300647710 / 2³², a hair less, so what makes exactly 100 on paper takes one more tick. The highest takes the turn. A
turn meter has no cap, and empties as its holder's turn starts, so what a champion gains in its own turn is kept. An Extra Turn
comes at once, with no tick before it, and empties the turn meter too. A few skills give one to an ally. Those that wait come in
the order they were given.

**A tie** with the boss goes to the boss. Where champions tie, the team works only if it does whichever of them goes first.

**The boss** has 120 speed on Easy, 200 on Normal, 280 on Hard and 340 on Brutal. Decrease SPD doesn't work on it, and nothing
takes its turn meter. Ruel the Huntmaster and Theodosia the Disgraced can take a few points of its speed. That isn't counted, so
the boss here is never slower than in the game.

**Speed.** The leader's aura adds its percent of each champion's *base* speed to the speed listed. Intimidating Presence, on
anyone in the team, makes the aura stronger: by 2.5% from 1 star, 7.5% from 3, 15% from 5, 35% at 6. Commanding Presence does
the same. Increase SPD adds 15 or 30% of the whole speed, aura included. It runs down at the end of each of its holder's turns,
but for the turn it was placed in. Of two, the stronger stays, however long either lasts; of two as strong, the one that lasts
longer. A skill can make the one held last some turns longer. A skill can also spread its user's to every ally, as strong and with
the turns it has left, by the same rule.

**Fills.** What a champion receives is the skill's fill times 1 plus every boost, which add up: 30% where the giver wears
Supersonic; the giver's Journal, for anyone but the giver itself; and 10% for each Invigorated the receiver holds, two at
most, or one beside a Journal. A few champions' passives boost fills too. A passive's own fill is boosted like a skill's.

**Skills.** Each champion is fully ascended, with all its skill books. Its skills can have numbers, from 1 up, no two the same.
Each turn, Extra Turns among them, it uses the one with the lowest number that isn't on cooldown, or its A1 where there is none.
A skill without a number is never used, and the A1 can't have one. One skill, which can be the A1, can have the flag: the
champion uses it on its first turn, with or without a number, and from then on the numbers decide. Cooldowns run down as their
holder's turns start, Extra Turns among them.

**Skills that can't be used.** Some have nothing to be used on before the boss's first turn, as those that revive, and some are
there only with a certain champion in the team. One that has a number or the flag all the same is passed over.

**Attacking together.** Some skills have others join with their A1: everyone, everyone else, or certain champions. A joined A1
does what it does in its owner's own turn, with its owner's gear and 100% crit, and its HP% hits are among the 18. But it is no
turn: no cooldown, turn meter or Increase SPD of its owner moves for it, and nothing that comes at a turn's end does. Where it
would have others join in turn, they don't. A skill that names who joins never means its own user, but does mean a second
champion of that name.

**Who else is in the team.** Some of what skills and passives do comes only with certain others in the team, so many of a faction
or of some names, or only without them. The champion itself isn't one of them, and two of one champion are two. Some of it depends
on which ally a skill is used on, and a fill can grow with the number of champions in the team.

**The first time.** What a skill does only where it places a debuff anew comes the first time its user uses it, for the boss keeps
a debuff until its turn. With anyone else in the team who can place the same debuff, it isn't counted at all. A debuff that isn't
down to luck is taken to land. The boss holds 10 debuffs at most, which isn't looked at.

**The alt form.** Everyone starts in the base form. A champion that is set to morph uses its Metamorph on its first turn, which
gives it an Extra Turn in the alt form, and stays there. Buffs stay, the speed becomes that form's, and all its skills are ready.
Everything else applies to the form a champion is in at that moment.

**Critical hits.** With 100% crit checked, every hit is critical, so what a skill does "for each critical hit" is counted, for the
boss alone where the attack is on all enemies. Unchecked, it is named as not counted.

**An HP% hit** is one hit of a skill whose damage has a plain part of the target's MAX HP, with nothing it depends on.

**A team works** when 18 HP% hits land before the boss's first turn, in any order.

**Not counted,** of three kinds:

- *What can't be worked out,* and could change the turns. A passive's is always named, an alt form's only for a champion that
  morphs, and one that needs others in the team only with them. A skill's is named where the skill is used before the boss's first
  turn, also as a joined A1.
- *What is down to luck,* a chance under 100% with every skill book. It is named likewise, but apart from the rest and more
  plainly.
- *What is left out on purpose:* what a skill or a passive does for an ally nobody can name beforehand, as a random one, or by a
  buff other than Increase SPD, or by a debuff on the boss. That is said in a tooltip alone, with the chance where there is one.

## The page

**A banner** over the title says that YABU is experimental and untested, and that of the game's effects it only tries to count
Increase SPD and Turn Meter fills, along with Extra Turns and cooldowns.

**The look.** At the right of the title, or under it in a narrow window, a switch of three: "Auto", a sun and a moon. The page is
light or dark as the system is set, or always light, or always dark. This browser remembers which, and a link doesn't hold it.
A page that opens is never seen in the other look first.

**The icon** in the browser's tab is a beholder: a dark purple body with a thin light edge, one glowing eye, four eyestalks and
teeth.

**The presets,** a line over the fight, "Presets: Fast Lyssandra · Slow Nekmo": a link a preset, in the order of their names, the
one whose team is on the page in bold. Nothing on the line moves as that changes.

**The fight:** the difficulty and its speed; whose aura leads, among the team's champions that have one, or none; the stars of
Intimidating Presence, or none, 6 in the default team; and the aura they come to. The aura that gives the team the most speed is
chosen by itself where the leader has none or is swapped out, or where the first champion with one joins the team. "None" stays
where the user chose it.

**The team,** a row a champion:

| Column | What it holds |
|---|---|
| Champion | a field with a list to pick from, and any other champion of the data by typing, with names suggested. The champion changes on Enter or on a click in the list; a field left otherwise shows the old one again. For a name that isn't there: "YABU doesn't have this champion at the moment. It has every mythical and legendary, as of 12.00.0, and some epics and rares.", with the version from the data |
| Speed | as the game lists it, a whole number from 1 to 700; a second one beside it for the alt form, where its base speed differs, filled in by the difference. It moves with the first, also where other speeds are tried for "works at". Their tooltips say which is for the base form and which for the alt form. A field is no wider than three digits need |
| with aura | the two added up, for each form where there are two speeds |
| works at | "314–456", the speeds around the present one that work with the others as they are, "314+" where even 700 does. Speeds further off may work too, and its tooltip says so. In a failing team "fixed at 314", the nearest that mends it alone, or nothing |
| Supersonic | a checkbox |
| Journal | none, or level 1 to 6 |
| Invigorated | two gems, which light up or grey out on a click; the second blocked beside a Journal |
| 100% crit | a checkbox, on by default for champions with HP% hits |
| Skills | one set of buttons, one a skill. A click gives the skill the next number, and a click on one that has a number takes it away, with those after it moving up. The A1 has no number to click for. Left of its name each skill has room for the flag, faint while the mouse is on the skill: a click sets it there, whichever skill had it, or clears it. Number and flag are round badges of one size. A mythical has "Morph" beside its skills, a switch: while it is lit, the champion morphs on its first turn, and the buttons are those of the alt form, without room for a flag. Each form keeps its numbers, and the base form its flag, while the other shows. Beside a skill for one ally that has a number or the flag, a menu of whom, its tooltip naming the skill and the ally chosen. A skill in use with something down to luck has an amber dot. A skill that can't be used is grey, its tooltip says why, and it can't get a number or the flag; one that had them before a teammate was swapped out keeps them, until it is clicked |

The list has three groups: champions sure to fill the whole team's turn meters, those with HP% hits, and those who cut or reset
allies' cooldowns.

A champion comes into the team with a 1 on its last skill that does one of these there, or none where that is its A1. Where only
its alt form has such a skill, it comes with Morph lit.

**The verdict:** "Works: all 18 HP% hits land before the boss moves, the last one 5.5 ahead of it", the turn meter of the champion
the tick gave its turn to less the boss's, also where the hit comes in an ally's Extra Turn or a joined A1; or "Fails: 15 of 18
HP% hits before the boss moves (Gnut 3 lands 3 of 6)", in the brackets each champion that lands fewer than two turns of it hold,
its Extra Turns with them, if every skill is ready at the start of each: all HP% hits it lands, those of an A1 that joined among
them, of those. The flag counts for the first of the two turns, and so does a Metamorph.
Under it, what is down to luck, in amber, as "Down to luck, not counted: Ithos's A1 (20%)"; what else isn't counted; in a team
that fails, the champions whose tie costs it hits; and in a team that works, the champions whose speed is the first or last that
does. The game lists speeds without their fraction, so there the plan can go either way.

**The ticks,** a row a tick up to the boss's first turn. A column a champion, headed "**Gnut 1**" with "330 (355.4)" under it, two
of one champion numbered; then the boss, headed likewise; then the action, as "Gnut 1 A3: 3 hits (3 of 18)", with the ally where a
skill is used on one, as "Fyna A2 on Gnut 1: reset", with those who join, as "Cardiel A3, with everyone's A1: 3 hits (3 of 18)",
and with an ally's Extra Turn after it, as "Shu-Zhen A2 on Gnut 1: Extra Turn. Gnut 1 A3: 3 hits (6 of 18)". A cell gives the turn
meter to one decimal, and the Increase SPD icon with its turns left where the champion holds it: at the cell's left edge, the
number at its right, level with the icon's middle, with as much space under the turn count as over the icon. Rows alternate in
shade, whoever acts is framed and bold, an ally with an Extra Turn too, and the boss's row is red. Where a champion uses its A1
because none of its numbers is ready, the action is red and names the first of them that can be used, as "Gnut 1 A1 (A3 on
cooldown)", or, where none can, the first, as "(A3 can't be used)". It says so too where the flag is on a skill that can't be used.

**Tooltips.** Each column's header explains it, Speed's the hidden fraction too. A skill's gives its name, its Turn Meter fill,
its MAX HP damage per hit with the number of hits, each "none" where it has none, then what else moves the turns. The numbers are
the skill's own, without gear, and as they are in this team. What needs others in the team says whom, whether they are there or
not. What isn't counted beside a teammate says so, and names the teammate. Where something isn't counted, the game's own text
follows, with why: it can't be worked out, it is down to luck, it is left out on purpose, or "100% crit" is unchecked. The names
under the verdict say it in the same words. What hangs on a debuff that has to land says so too, with the text. What a passive
does, counted or left out on purpose, is said where a champion's name heads its column of ticks.

**The team in the link.** The page's address changes with the team, which is written after its "#", a part browsers don't send.
Where the team is a preset's, its name stands there instead, as "#slow-nekmo": it gives way to the whole team on any change, and
comes back where the change is taken back. The page opens with the team in the link, else the last one typed in this browser,
else the preset "Fast Lyssandra". A click on a preset is like any link opened: the browser's Back leads to the team before it, and
the last one typed is still remembered. Where the link can't be read, a note says so until the user closes it. So it does where
the link's team or the last one can't be played, as with a champion the data doesn't have, and gives the reason.

**The width.** The box and every column of both tables have one width, whatever they hold, so nothing moves aside as a champion is
swapped, a skill clicked or a speed typed. Both tables fill the box. Where the window is too narrow for it, the box and the last
column of each table give way, down to what most of their rows need, and from there the tables scroll sideways. The Speed column
has room for two fields and "with aura" for two speeds, though most champions have one. A name too long for its column of ticks is
cut short there, but not the number after it, and in full in its tooltip. So is an action too long for its column, which has a
tooltip only then. Every row of either table is one line high, whatever is in it.

**The foot** gives the game version the page's data is from, says whether its results were checked against a real fight, and that it
isn't affiliated with the game's makers.

## The data file

`data.json` holds everything the page knows of the game. It has every mythical and legendary champion, every epic sure to fill
the whole team's turn meters, and a few more epics and rares.

```
{ "game": "12.00.0",
  "bosses": {"Easy": 120, "Normal": 200, "Hard": 280, "Brutal": 340},
  "presence": [0, 0.025, 0.025, 0.075, 0.075, 0.15, 0.35],        how much stronger the aura is, by stars
  "journal": [0, 0.15, 0.18, 0.21, 0.24, 0.27, 0.3],              by level
  "supersonic": 0.3, "invigorated": 0.1,
  "images": {"haste15": "data:image/png;base64,…", "haste30": "…", "invigorated": "…"},
  "champions": [ … ] }                                            in the order of their names
```

A champion:

```
{ "name": "Gnut", "short": "Gnut", "affinity": "Void", "faction": "Dwarves",
  "groups": ["hits"],                       of "fills", "hits" and "cooldowns"
  "aura": {"part": 0.19},                   or {"flat": 30}, or null; with "affinity" or "faction" where it is for one alone
  "forms": [ {"speed": 99, "skills": [ … ], "passives": [ … ]} ] }                                     one or two
```

A skill:

```
{ "slot": "A3", "name": "Blessed Bash", "cooldown": 4,
  "fixed": true,                            only where nothing can cut or reset its cooldown
  "aim": "enemy",                           or "ally", "other ally", "none"
  "does": [ … ],                            in the order they happen
  "unsure": true,                           only where it does something that can't be worked out
  "partly": true,                           only where something it does is left out on purpose; never beside "unsure"
  "luck": 0.5,                              only where something has a chance under 100%: the lowest there is, with all books
  "never": true,                            only where it can't be used before the boss's first turn
  "needs": {"allies": 1, "names": ["Zavia"]},   only where it is there with these in the team alone
  "text": "Attacks 1 enemy 3 times. …" }    only beside one of the marks above, or where something comes for each critical hit
                                            or the first time alone
```

`{"allies": 2, "faction": "Barbarians"}` or `{"allies": 1, "names": [ … ]}` stands for so many others in the team, or more,
beside the champion itself, of that faction or with one of those names. The page shows a faction as the game does: "Shadowkin" for
`Samurai`.

What a skill does, `to` being "all", "others" (all but its user), "self", "target", or "rest" (all but the target):

| | |
|---|---|
| `{"do": "fill", "part": 0.3, "to": "all"}` | a fill of turn meters; with `"each": 0.05`, so much more for every champion in the team, the user among them |
| `{"do": "haste", "percent": 30, "turns": 2, "to": "all"}` | Increase SPD, of 15 or 30 |
| `{"do": "prolong", "turns": 1, "to": "all"}` | the Increase SPD each of them holds lasts so many turns longer |
| `{"do": "spread"}` | the user's Increase SPD, if it holds one, for every ally |
| `{"do": "cut", "turns": 3, "to": "others"}` | cooldowns cut by that many turns, all the way where `turns` is null; with `"skill": "A3"`, that one alone |
| `{"do": "extra"}` | an Extra Turn; with `"once": true`, only where none is waiting; with `"to": "target"`, for the ally the skill is used on |
| `{"do": "morph"}` | the alt form, or from there the base form, and an Extra Turn |
| `{"do": "hits", "count": 3, "part": 0.1}` | HP% hits, and the part of MAX HP of each |
| `{"do": "join", "to": "all"}` | those join with their A1; `to` can also be a list of names |

A fill or a haste with `"crits": 3` comes once for each of three critical hits. Any of these can have conditions, and comes only
where all of them hold:

| | |
|---|---|
| `"needs": { … }`, `"unless": { … }` | only with those others in the team, only without them |
| `"on": "Conan the Barbarian"`, `"notOn": "Conan the Barbarian"` | only where the skill is used on that champion, only where it is used on another |
| `"first": true` | only the first time its user uses the skill, in that form. An `unless` beside it names all who can place the same debuff |

A passive is one of:

| | |
|---|---|
| `{"at": "turn end", "part": 0.15, "to": "all"}` | a fill at the end of each of its holder's turns |
| `{"boosts": "received", "part": 0.5}` | a boost of the fills its holder receives |
| `{"boosts": "team", "part": 0.2, "faction": "Samurai"}` | a boost of the fills everyone in the team receives, whoever gives them, or everyone of one faction; two of the same champion give it once |
| `{"unsure": "Bushido [P]", "text": "Increases …"}` | one that can't be worked out |
| `{"partly": "Rune of Haste [P]", "text": "Fills …"}` | one of which something is left out on purpose |

The last two can have `"luck": 0.25`, the chance it comes by, and they and a boost can have `"needs"`: it is there with those in
the team alone. What a passive does only as its champion uses a skill stands in that skill's `does`.

## A team

The same JSON in the page's storage, in the link, in the command's file and in the tests:

```
{ "boss": "Brutal", "leader": 0, "presence": 6,                   leader: a champion's place, or null; presence: 0 for none
  "champions": [ {"name": "Gnut", "speed": 330, "supersonic": false, "journal": 0, "gems": 0, "crit": true,
                  "skills": [{"order": ["A3"]}]} ] }                                                    one to six
```

`skills` holds one of these for each form: `{"order": ["A3", "A2"], "starts": "A2", "on": 1}`. `order` has the slots with a
number, from 1 up, and is empty for none. `starts` is the slot with the flag, in the base form alone, and is left out for none.
`on` is the place of the champion on whom the form's skill for one ally is used, and is needed where that skill has a number or
the flag; no form has two such skills. A champion with an alt form can have `"morphs": true`, and `speed2`, the listed speed in
that form.

A preset is such a file in `presets/`. The file's name is the preset's: `slow-nekmo.json` is "Slow Nekmo" on the page and
`#slow-nekmo` in a link. A file more is a preset more. Its name is to stay, as links go by it. One that is changed later changes
what its short link opens, while a link that holds the whole team never opens another.

## The repo

| File | What it is |
|---|---|
| `data.json` | the game's data |
| `presets/` | the presets, a team file each, which the page, the command and the tests share |
| `engine.js` | the fight and the verdict, with no dependencies |
| `page.html`, `page.css`, `page.js` | the page |
| `look.js` | its look: light, dark, or as the system is set |
| `icon.svg` | its icon |
| `build.js` | puts them into one file, `docs/index.html`, which GitHub Pages serves |
| `yabu.js` | the command: a team file's table and verdict in the terminal |
| `tests/` | the tests |

`engine.js` and `page.js` run as they are in a browser and in Node.

## Tests

- **Worked by hand:** `tests/cases.json`, small teams of made-up champions with the turns they have to give.
- **The page:** what it shows and what each control does, in Node, and by hand in a browser.
- **The presets:** each can be played, and works.
- **The build:** `docs/index.html` is what the sources give.
