# Modes

The menu offers four ways to play. `src/game/modes.ts` lists them, and says what a mode has to be able to do.

| Mode | What it is | State |
|---|---|---|
| Infinite | Levels made by the engine. The goal: as many rounds as you can. Any key on the title starts it. | ready, see below |
| Story | Fixed, chosen levels on a board, with medals, your own ghost and the best time to beat | being built |
| Gallery | Build levels, publish them, find them by number, race for the record | coming later |
| Multiplayer | Two to five players on one screen, or one keyboard in turns. Fits into Infinite too | coming later |

## How a mode fits in

- `main.ts` holds the one that is being played: `enter()` when it starts, `leave()` before another one does. After `leave()` nothing it was preparing may arrive, and nothing it draws may stay.
- A mode works through `GameApi`: it loads levels, listens to `sim`, `status` and `level`, and draws with `overlay` and `underlay`. It never changes the simulation.
- What it wants to remember is one field of `Saved` in `storage.ts`, named after the mode.
- Characters come from `roster.ts`: `mine()` for whoever can be picked, `unlock(id)` when somebody new joins.

## Infinite

**The title** (`title.ts`) has no menu. On a first visit and after a finished run, characters run through real levels on the keys that prove them. The first key, click or button takes over right there and already counts as a movement. Esc or Start opens the menu instead. Whoever comes back finds their level, round, difficulty and their character asleep at the start.

**Levels that are there at once** (`ready.ts`, `ready.json`): one gentle level for each map, and five lessons (`src/maps/lessons.ts`: jump, high jump, run, drop, wall jump) for somebody who has never been here. The lessons use no words: `signs.ts` hangs up pictures of the keys, or of the buttons of the gamepad in hand. Each carries the keys that beat it. `ready.test.ts` fails when a change to maps, pieces or movement breaks one: `npm run levels` mends those, `npm run levels:new` builds all of them anew.

**A run** (`run.ts`, `rounds.ts`, `flow.ts`): every win is a round, also a lesson. N takes another level and is not a round. The best round is remembered, and beating it is celebrated once per run. `start.ts` is the mode itself: opening, coming back, a new run, and `enter` and `leave`.

**Now and then**

| What | When | File |
|---|---|---|
| Golden pixel: brought through five levels without falling, it is yours. R and N lose it too | from round 4, one arriving level in nine that has room above the start | `golden.ts` |
| Broken level: the colours of another world, until it is beaten | from round 4, one level in thirty | `twist.ts` |
| Lights out: only the player, what hurts, power-ups and the flag give light | from round 8, one in ten of the levels that come back harder. Help turns the light on again | `twist.ts`, `dark.ts` |
| A choice of help: H goes from the help that came to the other kind, to none, and around again. After a no, no more help comes by itself | whenever help has come, not in lessons | `help.ts` |

All of this is only drawn, or picks between levels the engine has proven. The simulation knows nothing about it.

**What can be won** is counted in `prizes.ts`: `golden`, `broken`, and `stubborn` for a win after saying no to help. `onPrize` tells whoever wants to hand something out for it.

## Keys

| Key | Gamepad | Does |
|---|---|---|
| A D, arrows, Space, Shift, S | stick, A, X, down | move, jump, run, drop |
| R | Select | this level from the start |
| N | R3 | another level (Infinite). On the title: a new run, asks once |
| H | D-pad up | after help has come: another kind, or none (Infinite) |
| Esc | Start | menu |
| Tab | | debug mode |
| F | right stick, to be decided with the gestures | dance |
| G | right stick, to be decided with the gestures | a small gesture |
| C | | practice flag |
| T | | ghost on or off (Story) |
| M | | sound off (kept free for the sounds) |
| Q E, in the menu | LT RT | character before, character after |
