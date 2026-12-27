# YABU: Yet Another Beholder Utility

Does your RAID: Shadow Legends team land 18 HP% hits on the Abyss Devourer before the boss takes its first turn? YABU plays
the fight tick by tick up to that turn, and tells you.

An HP% hit is one that deals a part of the target's MAX HP. Gnut's Blessed Bash, for one, has three.

## How to use it

Open <https://fumb13s.github.io/yabu/> in a browser. The page sends nothing anywhere.

It has presets, teams to start from: click one on the line over the fight. Each has a short address of its own, as
<https://fumb13s.github.io/yabu/#slow-nekmo>. For a team of yours:

1. Pick your champions: click a name and choose from the list, or type any other name and press Enter. YABU has every
   mythical and legendary champion, every epic sure to fill the whole team's Turn Meters, and a few more epics and rares.
   Part of a name will do where only one champion has it, so look at the name you get: "Kael" brings Supreme Kael, as Kael
   isn't there. Where no champion has what you type in its name, the page says that YABU doesn't have this champion.
2. Choose the difficulty, whose aura leads the team, and the stars of Intimidating Presence, or of Commanding Presence, which
   does the same, if a champion has that blessing. When the leader is swapped out, or the first champion with a speed aura
   joins, YABU picks the aura that gives the team the most speed. Choose another, or "none", if that isn't your plan.
3. For each champion, type the speed as the game lists it. Some champions that can change from their base form to an alt form
   have a second speed beside the first, for the alt form. YABU works it out from the first. Change it if the game lists
   another. Then say whether the champion wears Supersonic, a Journal of Necrotos or Invigorated gems, and whether it has
   100% crit, that is, whether all its hits are critical.
4. Number the skills each champion uses. A click on a skill gives it the next number, and another click takes the number away.
   On each turn, Extra Turns too, the champion uses the lowest number that isn't on cooldown, or its A1 if there is none. The A1
   needs no number and can't have one. Any other skill is used only with a number or the flag.
   - **The flag** says which skill the champion starts with. Point at a skill, the A1 too, and the flag shows left of its name.
     Click it, and the champion uses that skill on its first turn, whether it has a number or not. After that, the numbers
     decide.
   - **Morph** stands beside the skills of a champion with an alt form. Click it, and the champion morphs on its first turn. The
     skills beside it are then those of the alt form, with numbers of their own but no flag. Click it again for the base form.
   - **A menu of whom** stands beside a skill that is used on one ally, once that skill has a number or the flag. It starts on the
     first ally the skill can go to. Choose another if that isn't your plan.

A faded skill can't be used before the boss's first turn, as one that revives, or it needs a champion who isn't in the team.
It can't get a number or the flag. One it had before that champion left stays until you click it, but the skill is passed over.
An amber dot on a skill with a number or the flag says that it does something by chance.

The verdict follows every change. In a team that works, "24.8 ahead of it" says how close it was: the champion whose turn
brought the last hit had 24.8 more Turn Meter than the boss. In a team that fails, "Gnut 3 lands 3 of 6" names a champion that
lands fewer HP% hits than two of its turns hold. For the 6, every skill counts as ready at the start of each of the two, and
the champion's Extra Turns count too.

"Works at" gives the speeds around the present one that each champion can have while the others stay as they are. Speeds further
off may work too: type one to see. In a team that fails it gives the nearest speed that mends the team by itself, as "fixed at
314", if there is one. The table at the bottom shows every tick. Point at a column's head, a skill or anything with a dotted
line under it, and the page explains it.

The page remembers the last team you changed. A look at a preset leaves that as it is. The page's address holds the team too, or
the preset's name for as long as nothing in the preset is changed, so a copy of the address opens the same team for anyone.
Where a team can't be shown, as when a champion in it is no longer in YABU, a note says why.

The switch beside the title makes the page always light (the sun) or always dark (the moon), or, on "Auto", as your system is set.
Your browser remembers the choice, but a link doesn't hold it.

## What it counts, and what it leaves out

**A verdict takes these for granted.** If one isn't so, don't trust it:

- Every champion is fully ascended and has all its skill books.
- You use the skills as the numbers say: on each turn the lowest one that isn't on cooldown, and the A1 only where there is none.
  On the first turn the flag comes before the numbers. A champion set to morph does that on its first turn, and from then on the
  numbers of its alt form decide, whatever its base form has.
- A champion with "100% crit" checked never fails to land a critical hit.
- Where a skill does something only as it places a debuff, the debuff lands. However high your accuracy, the game lets the
  boss resist about 3 in 100. And the boss holds 10 debuffs at most, after which no other lands. As the boss keeps a debuff,
  this counts the first time alone, and not at all beside a teammate who can place the same one. So YABU counts one Extra Turn
  from Sicia Flametongue's A3, but none beside Artak, who can place an HP Burn too, though the game may give it. The skill's
  tooltip says so.

**It counts** the leader's aura, Intimidating Presence or Commanding Presence, and Increase SPD; Turn Meter fills, with what
Supersonic, the Journal, Invigorated and some champions' passives add to them; Extra Turns, also those for an ally; cooldowns,
and what cuts or resets them; alt forms; skills with which others in the team attack too, each with its A1; and what a
skill does only with certain champions in the team, or only without them. Its tooltip says whom it needs, or who is in its
way.

The boss has 120 speed on Easy, 200 on Normal, 280 on Hard and 340 on Brutal. Decrease SPD doesn't work on it. Ruel the
Huntmaster and Theodosia the Disgraced can take a few points of its speed, which isn't counted. If the boss ties with a
champion, it goes first. If champions tie, the team works only if it does whichever of them goes first. Where such a tie costs
a failing team hits, a line under the verdict says so, and whether 1 more or 1 less speed helps.

**It names what it doesn't count,** which can help the plan or spoil it:

- Under the verdict, in amber, what comes by chance, as "Down to luck, not counted: Ithos's A1 (20%)".
- Under the verdict, after "Not counted, may change the turns", the skills and passives that depend on what YABU can't work
  out, or on critical hits of a champion without 100% crit.
- In tooltips alone, what is left out on purpose: what is done for an ally nobody can name beforehand, as a random one, or
  because of a debuff the boss is under, or a buff other than Increase SPD. A skill's stands in its own tooltip, a passive's
  in that of its champion's name over the ticks.

**It leaves these out**, so think of them yourself:

- Gear other than Supersonic, the Journal of Necrotos and Invigorated; blessings other than Intimidating Presence and
  Commanding Presence; masteries; and Battle Skills. Only what they add to the speed the game lists is counted.
- Hits that deal a part of MAX HP, or a bigger part of it, only because of something in the fight, as for each Poison on the
  target. They aren't among the 18.
- How much damage the hits do, and whether it is enough.
- A skill of the base form before a Morph, or a change back to the base form.
- Anything after the boss's first turn.

**Leave some room.** The game lists speeds without their fraction, so with a champion at the first or the last speed that
works, the plan can go either way. The page says so when one is.

## Not checked against a real fight

YABU's results haven't been checked against a real fight yet. A verdict is what the rules above come to, not a promise.

## The command

With [Node](https://nodejs.org) 22, a team in a file can be checked in the terminal:

```
node yabu.js presets/slow-nekmo.json
```

It prints whose aura leads, as "Aura: Nekmo Thaar 19%", then the page's table of ticks, the verdict, and the speeds around the
present ones that work or, in a team that fails, those that mend it, each as "fixed at 314". A cell with "+30% 2t" is a
champion that holds a 30% Increase SPD for 2 more of its turns. With six champions the table is about 150 characters wide, or
more. The exit code is 0 for a team that works, 1 for one that fails, and 2 where there is no verdict, as for a file that
can't be read or holds no team that can be played. Then a line says why.

To write a file for your own team, of one to six champions, start from `presets/slow-nekmo.json`. It needs every field in
there:

| Field | What it holds |
|---|---|
| `boss` | `"Easy"`, `"Normal"`, `"Hard"` or `"Brutal"` |
| `leader` | the place of the champion whose aura leads, **counted from 0**: `0` is the first in the list. `null` is for none. A champion without a speed aura gives way to the one whose aura gives the team the most speed, if there is one |
| `presence` | the stars of Intimidating Presence or Commanding Presence, 1 to 6, or `0` for none |
| `name` | the champion's full name, spelled as on the page |
| `speed` | as the game lists it, a whole number from 1 to 700 |
| `supersonic` | `true` or `false` |
| `journal` | the level of the Journal of Necrotos, 1 to 6, or `0` for none |
| `gems` | how many Invigorated gems, 0 to 2, or up to 1 beside a Journal |
| `crit` | `true` for 100% crit, else `false` |
| `skills` | a list with one entry, or, for a champion with an alt form, two: the base form's, then the alt form's |

An entry of `skills`, as `{"order": ["A3", "A2"], "starts": "A2", "on": 1}`, needs `order`, and can have the other two:

- `order`: the skills with a number, from 1 up, or `[]` for none. The A1 can't be one of them.
- `starts`: the skill with the flag, which can be the A1. Leave it out for none, and always for the alt form.
- `on`: for a skill that is used on one ally, that ally's place, counted from 0. Leave it out where no such skill has a number or
  the flag.

A champion with an alt form can have two more fields. `"morphs": true` has it morph on its first turn. Without that, it stays in
its base form. `speed2` gives the speed listed in the alt form, where the two forms differ in base speed. Without it, YABU works
it out from `speed`. Metamorph itself, which the page and the command call "Morph", can't have a number or the flag. It is
`"A4"`, but for the one that leads back in the alt forms of Gharol Bloodmaul and Mezomel Luperfang, which is `"A3"`.

## Building and testing

There is nothing to install but Node 22.

```
node build.js
node --test "tests/*.test.js"
```

The first puts `page.html`, `page.css`, `page.js`, `look.js`, `icon.svg`, `engine.js`, `data.json` and the teams in `presets/`
together into `docs/index.html`, which GitHub Pages serves. Run it after changing any of them, and commit the result with the
change: a test checks that the two agree.

A preset is a team file in `presets/`, like those the command takes. To add one, put its file there and run `node build.js`. The
file's name has small letters and digits, a letter first, and hyphens between words: `slow-nekmo.json` is "Slow Nekmo" on the
page and `#slow-nekmo` in its address. Don't change the name later, as links go by it. A test checks that each preset works and
that no field is missing, nor `speed2` where a champion has two speeds.

[design/design.md](design/design.md) says what the tool does and why, with the exact rules of the fight.

## The data

`data.json` holds the game's data for the version it names, which the page gives at its foot. After an update of the game,
champions that are new or have changed will be missing or wrong until that file is updated.

## Licence

The code is under the [MIT licence](LICENSE). YABU isn't affiliated with the makers of RAID: Shadow Legends. The icons and the
skill texts in `data.json` are theirs, and the licence doesn't cover them.
