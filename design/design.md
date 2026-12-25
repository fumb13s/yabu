# Yet Another Beholder Utility: design

YABU tells a RAID: Shadow Legends team whether its plan against the Abyss Devourer works: whether 18 hits that deal a part of
the boss's MAX HP land before the boss takes its first turn. It is one page, hosted on GitHub Pages, which sends nothing
anywhere.

## Why

A team that lets the boss act before the 18th hit has most likely wasted a key, and whether it will is hard to see by hand. It
turns on six speeds, the leader's aura, who fills whose turn meter and by how much, and when cooldowns are reset. The page
works it out tick by tick, again on every change.

## Goals

- Pick six champions, type their speeds, set the gear that touches turn meters, pick their skills, and see at once whether
  18 hits land.
- For each champion, the speeds that work with the others as they are, or the nearest one that mends a failing team.
- Any champion a player can own, second forms included.
- Whatever could change the turns and isn't counted is named on the page, never left out in silence.

## Non-goals

- Damage: critical damage, the boss's cap on a hit, Giant Slayer, Soul Reap.
- HP% damage that depends on something in the fight, as on Poisons or burns.
- Gear other than Supersonic, the Journal of Necrotos and Invigorated. Masteries, Battle Skills, blessings but Intimidating
  Presence and Commanding Presence.
- Anything after the boss's first turn.

## What counts

**The ticks.** Before each turn, every turn meter grows by speed × 0.07, at least once, then until the highest is at 100. The game
holds 0.07 as 300647710 / 2³², a hair less, so what makes exactly 100 on paper takes one more tick. The highest takes the turn. A
turn meter has no cap, and empties as its holder's turn starts, so what a champion gains in its own turn is kept. An Extra Turn
comes at once, with no tick before it, and empties the turn meter too.

**A tie** with the boss goes to the boss. Where champions tie, the team works only if it does whichever of them goes first.

**The boss** has 120 speed on Easy, 200 on Normal, 280 on Hard and 340 on Brutal. Nothing slows it or takes its turn meter.

**Speed.** The leader's aura adds its percent of each champion's *base* speed to the speed listed. Intimidating Presence, on
anyone in the team, makes the aura stronger: by 2.5% from 1 star, 7.5% from 3, 15% from 5, 35% at 6. Commanding Presence does
the same. Increase SPD adds 15 or 30% of the whole speed, aura included. It runs down at the end of each of its holder's turns,
but for the turn it was placed in. Of two, the stronger stays, however long either lasts; of two as strong, the one that lasts
longer.

**Fills.** What a champion receives is the skill's fill times 1 plus every boost, which add up: 30% where the giver wears
Supersonic; the giver's Journal, for anyone but the giver itself; and 10% for each Invigorated the receiver holds, two at
most, or one beside a Journal. A few champions' passives boost fills too. A passive's own fill is boosted like a skill's.

**Skills.** Each champion is fully ascended, with all its skill books. It uses the skills picked for it, in order. One still on
cooldown waits for the first turn it is ready, with the A1 in its place; with none left, it uses its A1. Cooldowns run down
as their holder's turns start, Extra Turns among them.

**Second forms.** Everyone starts in the base form. Metamorph takes a turn and gives an Extra Turn, in the other form. Buffs
stay, and the speed becomes the other form's. Whichever form a champion comes to, its skills are ready, whatever cooldown they
were left on, and only its Metamorph is on its full cooldown. Everything else applies to the form a champion is in at that moment.

**Critical hits.** With 100% crit checked, every hit is critical, so what a skill does "for each critical hit" on a single
enemy is counted. Unchecked, or for an attack on all enemies, it is named as not counted.

**An HP% hit** is one hit of a skill whose damage has a plain part of the target's MAX HP, with nothing it depends on.

**A team works** when 18 HP% hits land before the boss's first turn, in any order.

**Not counted.** A passive that could change the turns in a way that can't be worked out is always named, a second form's only
where a Metamorph is picked. What a skill does that can't be, as a chance under 100%, is named where the skill is used before the
boss's first turn.

## The page

**The fight:** the difficulty and its speed; whose aura leads, among the team's champions that have one, or none; the stars of
Intimidating Presence, or none, 6 in the default team; and the aura they come to. The aura that gives the team the most speed is
chosen by itself where the leader has none or is swapped out, or where the first champion with one joins the team. "None" stays
where the user chose it.

**The team,** a row a champion:

| Column | What it holds |
|---|---|
| Champion | a field with a list to pick from, and any other champion by typing, with names suggested. The champion changes on Enter or on a click in the list; a field left otherwise shows the old one again |
| Speed | as the game lists it, a whole number from 1 to 700; a second one for the other form, where its base speed differs, filled in by the difference. It moves with the first, also where other speeds are tried for "works at" |
| with aura | the two added up |
| works at | "314–456", the speeds that work with the others as they are, "314+" where even 700 does; in a failing team "fixed at 314", the nearest that mends it alone, or nothing |
| Supersonic | a checkbox |
| Journal | none, or level 1 to 6 |
| Invigorated | two gems, which light up or grey out on a click; the second blocked beside a Journal |
| 100% crit | a checkbox, on by default for champions with HP% hits |
| Before the reset, After the reset | a button a skill, "Morph" for Metamorph. A click on the lit one clears it. One that gives an Extra Turn opens the next set, "then"; one used on an ally, a menu of whom |

The list has three groups: champions sure to fill the whole team's turn meters, those with HP% hits, and those who cut or reset
allies' cooldowns.

**The verdict:** "Works: all 18 HP% hits land before the boss moves, the last one 5.5 ahead of it", the hitter's turn meter less
the boss's on that tick; or "Fails: 15 of 18 HP% hits before the boss moves (Gnut 3 lands 3 of 6)". Under it, what isn't
counted; in a team that fails, the champions whose tie costs it hits; and in a team that works, the champions whose speed is the
first or last that does. The game lists speeds without their fraction, so there the plan can go either way.

**The ticks,** a row a tick up to the boss's first turn. A column a champion, headed "**Gnut 1** 330 (355.4)", two of one
champion numbered; then the boss; then the action, as "Gnut 1 A3: 3 hits (3 of 18)", with the ally where a skill is used on one,
as "Fyna A2 on Gnut 1: reset". A cell gives the turn meter to one decimal, and the Increase SPD icon with its turns left where the
champion holds it: at the cell's left edge, the number at its right, level with the icon's middle, with as much space under the
turn count as over the icon. Rows alternate in shade, whoever acts is framed and bold, and the boss's row is red. A planned skill
still on cooldown is named in the action, in red.

**Tooltips.** Each column's header explains it, Speed's the hidden fraction too. A skill's gives its name, its Turn Meter fill,
its MAX HP damage per hit with the number of hits, each "none" where it has none, then what else moves the turns. The numbers are
the skill's own, without gear.

**The team in the link.** The page's address changes with the team, which is written after its "#", a part browsers don't send.
The page opens with the team in the link, else the last one typed in this browser, else its default. Where the link can't be read,
a note says so until the user closes it.

**The width.** Both tables fill the box they stand in, which has one width for every team, with room for the widest usual row on
one line. In a narrower window the box is as wide as that allows, and the tables scroll sideways in it.

The page follows the system's light or dark theme. Its foot gives the game version its data is from, says whether its results
were checked against a real fight, and that it isn't affiliated with the game's makers.

## The data file

`data.json` holds everything the page knows of the game.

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
  "text": "Attacks 1 enemy 3 times. …" }    only where it is unsure, or does something for each critical hit
```

What it does, `to` being "all", "others" (all but its user), "self" or "target":

| | |
|---|---|
| `{"do": "fill", "part": 0.3, "to": "all"}` | a fill of turn meters |
| `{"do": "haste", "percent": 30, "turns": 2, "to": "all"}` | Increase SPD, of 15 or 30 |
| `{"do": "cut", "turns": 3, "to": "others"}` | cooldowns cut by that many turns, all the way where `turns` is null |
| `{"do": "extra"}` | an Extra Turn; with `"once": true`, only where none is waiting |
| `{"do": "morph"}` | the other form, and an Extra Turn |
| `{"do": "hits", "count": 3, "part": 0.1}` | HP% hits, and the part of MAX HP of each |

A fill or a haste with `"crits": 3` comes once for each of three critical hits.

A passive is one of:

| | |
|---|---|
| `{"at": "turn end", "part": 0.15, "to": "all"}` | a fill at the end of each of its holder's turns |
| `{"boosts": "received", "part": 0.5}` | a boost of the fills its holder receives |
| `{"boosts": "team", "part": 0.2, "faction": "Samurai"}` | a boost of the fills everyone in the team receives, whoever gives them, or everyone of one faction; two of the same champion give it once |
| `{"unsure": "Rune of Haste [P]", "text": "Fills …"}` | one that can't be worked out |

## A team

The same JSON in the page's storage, in the link, in the command's file and in the tests:

```
{ "boss": "Brutal", "leader": 0, "presence": 6,                   leader: a champion's place, or null; presence: 0 for none
  "champions": [ {"name": "Gnut", "speed": 330, "supersonic": false, "journal": 0, "gems": 0, "crit": true,
                  "skills": [[{"skill": "A3"}], [{"skill": "A3"}]]} ] }                                 one to six
```

`skills` holds what is picked before the reset, then after it. A pick is `{"skill": slot}`, with `"on"`, a champion's place, for
one used on an ally. `speed2` is the listed speed in the other form.

## The repo

| File | What it is |
|---|---|
| `data.json` | the game's data |
| `engine.js` | the fight and the verdict, with no dependencies |
| `page.html`, `page.css`, `page.js` | the page |
| `build.js` | puts them into one file, `docs/index.html`, which GitHub Pages serves |
| `yabu.js` | the command: a team file's table and verdict in the terminal |
| `tests/` | the tests |

`engine.js` and `page.js` run as they are in a browser and in Node.

## Tests

- **Worked by hand:** `tests/cases.json`, small teams of made-up champions with the turns they have to give.
- **The page:** what it shows and what each control does, in Node, and by hand in a browser.
- **The build:** `docs/index.html` is what the sources give.
