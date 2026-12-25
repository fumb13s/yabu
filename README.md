# YABU: Yet Another Beholder Utility

Does your RAID: Shadow Legends team land 18 HP% hits on the Abyss Devourer before the boss takes its first turn? YABU plays
the fight tick by tick up to that turn, and tells you.

An HP% hit is one that deals a part of the target's MAX HP. Gnut's Blessed Bash, for one, has three.

## How to use it

Open <https://fumb13s.github.io/yabu/> in a browser. The page sends nothing anywhere.

1. Pick your champions: click a name and choose from the list, or type any other name and press Enter. YABU has every
   mythical and legendary champion, and some epics and rares. It says so under a name it doesn't have. Then choose the
   difficulty, whose aura leads the team, and the stars of Intimidating Presence if a champion has that blessing. Commanding
   Presence does the same, so its stars go in the same menu. YABU picks the aura that gives the team the most speed when the
   leader is swapped out or has no speed aura, and when the first champion with one joins the team. Choose another, or
   "none", if that isn't your plan.
2. For each champion, type the speed as the game lists it. Some champions that change form have a second speed, marked
   "Morph", for their other form. YABU works it out from the first. Change it if the game lists another. Then say whether the
   champion wears Supersonic, a Journal of Necrotos or Invigorated gems, and whether it has 100% crit, that is, whether all
   its hits are critical.
3. Pick the skills each champion uses, in order: those before the reset, then those after it. The names are for plans in which
   a teammate resets cooldowns in between, but YABU doesn't wait for that. A champion uses its next skill on its next turn,
   or, if the skill is still on cooldown then, on the first turn it is ready.

The verdict follows every change. In a team that works, "24.8 ahead of it" is how much more Turn Meter the champion with the
last hit had than the boss on that tick: the smaller, the closer. "Works at" gives the speeds each champion can have while the
others stay as they are. In a team that fails it gives the nearest speed that mends the team by itself, as "fixed at 314", if
there is one. The table at the bottom shows every tick. Point at a column's head, a skill or anything with a dotted line under
it, and the page explains it.

The page remembers your last team. Its address holds the team too, so a copy of the address opens the same team for anyone.
Where that team can't be shown, as when a champion in it is no longer in YABU, a note says why.

## What it counts, and what it leaves out

**A verdict takes these for granted.** If one isn't so, don't trust it:

- Every champion is fully ascended and has all its skill books.
- You use the skills picked, in that order. Where one is still on cooldown, the champion uses its A1 and keeps the skill for
  the first turn it is ready. With no skill left to use, it uses its A1.
- A champion with "100% crit" checked never fails to land a critical hit.

**It counts** the leader's aura, Intimidating Presence or Commanding Presence, and Increase SPD; Turn Meter fills, with what
Supersonic, the Journal, Invigorated and some champions' passives add to them; Extra Turns; cooldowns, and what cuts or
resets them; and second forms. The boss has 120 speed on Easy, 200 on Normal, 280 on Hard and 340 on Brutal, and nothing slows
it. If it ties with a champion, it goes first. If champions tie, the team works only if it does whichever of them goes first.
Where such a tie costs a failing team hits, a line under the verdict says who ties, how many hits can land in a better order,
and whether 1 more or 1 less speed helps.

**It names what it can't count.** Some skills and passives depend on chance, or on what happens in the fight. Those that could
change the turns stand under the verdict, after "Not counted, may change the turns". They can help the plan or spoil it.

**It leaves these out**, so think of them yourself:

- Gear other than Supersonic, the Journal of Necrotos and Invigorated; blessings other than Intimidating Presence and
  Commanding Presence; masteries; and Battle Skills. What they add to the speed the game lists is counted, as part of that
  speed. Anything else they do to speeds, Turn Meters or cooldowns isn't.
- Hits that deal a part of MAX HP only because of something in the fight, or a bigger part because of it. For example, a hit
  that deals more for each Poison on the target, or that needs a Poison there. These hits aren't among the 18.
- How much damage the hits do, and whether it is enough.
- Anything after the boss's first turn.

**Leave some room.** The game lists speeds without their fraction, so with a champion at the first or the last speed that
works, the plan can go either way. The page says so when one is.

## Not checked against a real fight

YABU's results haven't been checked against a real fight yet. A verdict is what the rules above come to, not a promise.

## The command

With [Node](https://nodejs.org) 22, a team in a file can be checked in the terminal:

```
node yabu.js tests/team.json
```

It prints whose aura leads, as "Aura: Nekmo Thaar 19%", then the page's table of ticks, the verdict, and the speeds that work
or, in a team that fails, those that mend it, each as "fixed at 314". A cell with "+30% 2t" is a champion that holds a 30%
Increase SPD for 2 more of its turns. With six champions the table is about 160 characters wide. The exit code is 0 for a team
that works, 1 for one that fails, and 2, with a line that says why, where the file can't be read or doesn't hold a team that
can be played. An error in the command itself gives 2 as well.

To write a file for your own team, of one to six champions, start from `tests/team.json`. It needs every field in there:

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
| `skills` | two lists, the skills before the reset and those after it, each in order, with up to 200 in the two together. Either can be empty |

A skill goes by its slot, as `{"skill": "A3"}`. Metamorph, which the page and the command call "Morph", is `"A4"`. After it,
the slots are those of the other form, where the Metamorph back is `"A4"` too, but `"A3"` for Gharol Bloodmaul and Mezomel
Luperfang. A skill used on one ally also needs that ally's place, counted from 0: `{"skill": "A2", "on": 1}`.

Where a champion's two forms differ in base speed, `speed2` can give the speed listed in the other form. Without it, YABU
works it out from `speed`.

## Building and testing

There is nothing to install but Node 22.

```
node build.js
node --test "tests/*.test.js"
```

The first puts `page.html`, `page.css`, `page.js`, `engine.js` and `data.json` together into `docs/index.html`, which GitHub
Pages serves. Run it after changing any of them, and commit the result with the change: a test checks that the two agree.

[design/design.md](design/design.md) says what the tool does and why, with the exact rules of the fight.

## The data

`data.json` holds the game's data for the version it names, which the page gives at its foot: every mythical and legendary
champion, every epic sure to fill the whole team's Turn Meters, and a few more epics and rares. After an update of the
game, champions that are new or have changed will be missing or wrong until that file is updated.

## Licence

The code is under the [MIT licence](LICENSE). YABU isn't affiliated with the makers of RAID: Shadow Legends. The icons and the
skill texts in `data.json` are theirs, and the licence doesn't cover them.
