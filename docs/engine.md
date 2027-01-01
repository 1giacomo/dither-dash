# The engine

How `src/generator` makes levels, and how it plays against the player.

## Things that work together

About half of the levels are about something that takes several pieces: a black hole that throws you onto a trampoline, wind that carries you into a portal. There are no recipes for these (`stunt.ts`):

1. A few simple players run off an edge. Each jumps early, late or not at all.
2. A tool goes into one of their flights. The simple players fly again, and the next tool goes into the new flight.
3. The landing goes where they get with all the tools, and where nobody gets with one tool less.
4. The solver has the last word: it must manage with all the tools, and must not manage without any one of them.

A new gadget joins in by itself when it does something to a player in the air (`carries` in `theme.ts`).

Later the whole level is searched for ways that do without a tool. They get closed (`closeShortcuts` in `generate.ts`), or the level is not built around that combination.

A portal is never decoration. One that is not the way on is left out (`dropDoors`), and one that is the only tool is rare (`ALONE`).

## Filling a level

One way through takes up a part of a level only. When it stands, `fill.ts` looks at the level in squares of 6 × 6 tiles:

1. An empty square that is not too far out of the way gets something to stand on, one jump away from what is there already. So other ways come up.
2. Some of them get something to look out for.
3. The way that was there has to work as before. When a new one is less than 0.8 times as long, its steps go again. A trick that takes several pieces has to stay the only way: where it does not, only the hazards stay.

A new level has 14 to 20 pieces with that (`enoughOf` in `generate.ts`), wherever there is room.

## Maps made of parts

Six maps come in more than one shape (`src/maps/shapes.ts`): Sugar rush with two, three or four fountains and cakes of all heights, Happy trees with other trees, Cloud nine with one balloon or two, and most of them also the other way round. `generate` picks one with the seed of the level. The second other shape of a map is called `sugar-rush/2`, and `mapById` knows it. `worldOf` says which map it belongs to.

A function per map puts its parts together from a number. Not every number makes a good map: the list `good` has those that were looked at and that pass the tests every map has to pass (`shapes-*.test.ts`). To get another one, try numbers, add one to `good`, and run these tests. Put it at the end: levels that are stored know their shape by its place in the list.

## A machine is never the whole way

What a map brings along may carry the player far, but it must not lead to a flag on its own: then a level is only a matter of riding along. `alone.test.ts` lists the maps that are drawn that way and tries every start with every goal. What helps:

- **Two machines that don't meet** (`grand-hotel`): one elevator goes up to the ballroom, the other one starts on its far side, and the engine has to bridge what is in between. Floors are 6 tiles apart and solid, so nobody gets past the elevators.
- **Floors one step too high** (`laundry-day`): one-way floors 4 tiles apart are out of reach for a jump, a step of 1 or 2 tiles is enough. They have to be one-way from wall to wall: where a solid tile begins one can hold on.
- **A way that is only there at times** (`low-tide`): the foot of the cliff is as high as the sea gets, so everybody goes through below it while the sea is gone.

Pieces may stand in water: `occupies` of the tide names only its boats. Water is drawn in two parts, `drawBehind` the ground and the other pieces and `drawFront` of them (see `PieceDef`), so that one sees what lies in it.

## Playing against the player

- `habits.ts` remembers how the player got through. The same way twice is a habit. A way much shorter than the one the engine had in mind is a shortcut.
- `evolve(…, { close: way })` answers: it first makes sure that there is another way (the planned one, one the solver finds elsewhere, or a newly built one), and then closes the player's (`block.ts`).
- When that does not work out, the level just gets harder, and the next win is another chance.
- Most of the new trouble stands where the player went last time (`went`), not where the engine would go.

## How long a level stays

`director.ts` counts the seconds of all rounds on one level, falls included. Another level comes after 150 seconds, after a single round of 75 or with more than ten falls, and after ten rounds at the latest. So quick levels stay for 6 to 10 rounds and long ones for a few. When a win changes nothing any more, not even at a second try, the level is used up and another one comes at once (`harder` in `src/game/flow.ts`).

## Over the top

Nothing stops a player above the screen, and nothing can be built there. So who flies over everything needs an answer of their own:

- `over.ts` measures a way: how much of it had nothing above it, how much was outside the picture, and how many hazards were just passed over. `isOver` says whether a player would call that flying over it all.
- `habits.ts` remembers it, on other maps too. The usual answer is new trouble along the real way.
- Only after three of the last five wins went over the top, `sky.ts` closes the sky: a fence to go below, or a ceiling. It tries a few places and takes the most interesting one where a way below is there or can be built, and where the solver no longer gets over everything.
- The sky opens again after three rounds (`SKY_STAYS`), and then stays open for at least five wins.

Pieces with `sky` in their definition hang from the top edge and go on far above it. The generator never picks them for anything else.

## Power-ups

The engine works as if there were none (`{ powers: false }`). They come last, when nothing else in a level changes any more, and only where the runs that win without them still win. So a jetpack may help around a trick, but no level needs one. See `power-ups.md`.

Whoever gets one keeps it for at least five rounds (`STAYS` in `evolve.ts`), so that it gives the level its character:

- Its place stays free while the level changes. Afterwards it is proven again: the level can still be beaten past it, and with it.
- Half of the new trouble goes where the power-up leads (`Lure`). Wherever it goes, it must not come too close to the power-up, and must not make it useless.
- A way is closed so that it stays closed with the power-up there. When that does not work out, it moves by up to five tiles, and only when that does not help either does it go.
- When the engine's own run would pick it up and lose, the proof becomes a run that goes around it.

## Shortcuts of ice

While everything is frozen, what kills is solid (`power-ups.md`). The engine knows that and makes use of it (`ice.ts`):

1. It looks for two places on the way that are close, but where the way between them takes long.
2. Something deadly goes between them, or is there already, so that one could stand on it when it is frozen. For wide gaps that is a laser to run along.
3. A freeze goes shortly before it, where it does not spoil the usual way.
4. The solver has the last word: it must win over the ice, at least half a second sooner than without. The level must be beatable without the freeze, from nothing, and past it. And without the frozen step the freeze must not be worth as much.

Few levels have a place for one: one or two of 100 new ones. A level that gets harder is asked again each round as long as it has no power-up, so after six rounds it is about one in 25. New trouble does not turn the step into something else. A player who finds the shortcut may use it once. The second time it is a habit, and gets an answer.

The solver counts frozen hazards as ground and walls wherever there is a freeze. What moves is where it was at that very moment, so it also works out when to pick it up: a laser is only a bridge while it is on (`chance` in `solve.ts`).

## What a level carries

| Field | Meaning |
|---|---|
| `proof` | Keys that win. `solve` tries them first, because a combination is hard to find from nothing |
| `teams` | Ids of pieces that only work together |
| `closed` | How many ways have been closed |
| `rounds` of a piece | Power-ups and what closes the sky: how many rounds have been won since it came |

All of this is only a head start. A proof counts when the real physics confirm it.

## Speed

Building takes one or two seconds, at worst about four. `BUDGET` in `generate.ts` limits how many combinations are tried. Other maps and shuffled levels are built ahead while you play, in a worker of their own (`generateAhead`, see `src/game/ahead.ts`). Help is worked out as soon as it is due (`src/game/help.ts`).
