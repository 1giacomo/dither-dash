# Modes

The menu offers four ways to play. `src/game/modes.ts` lists them, and says what a mode has to be able to do.

| Mode | What it is | State |
|---|---|---|
| Infinite | Levels made by the engine. The goal: as many rounds as you can. Any key on the title starts it. | ready, see below |
| Story | Fixed, chosen levels on a board, with your own ghost and the best time to beat. See `story.md` | two worlds with four levels each, and the level of the day |
| Gallery | Build levels, publish them, find them by number, race for the record | coming later |
| Multiplayer | Two to five players on one screen, or one keyboard in turns. Fits into Infinite too | coming later |

## How a mode fits in

- `main.ts` holds the one that is being played: `enter()` when it starts, `leave()` before another one does. After `leave()` nothing it was preparing may arrive, and nothing it draws may stay.
- A mode works through `GameApi`: it loads levels, listens to `sim`, `status` and `level`, and draws with `overlay` and `underlay`. It never changes the simulation.
- Practice does not count. While the flag is down, `game.restart()` leads back to it instead of the start. A mode asks `isPractice(game, event)` from `practice.ts` before it counts a win or a fall, and then only starts again. `game.practising` says whether the run that is going on began at the flag.
- It can take keys and buttons before `main.ts` does (`key`, `press`), for example to walk on a board. While it says `still`, the level behind stands still.
- What it wants to remember is one field of `Saved` in `storage.ts`, named after the mode.
- Characters come from `roster.ts`: `mine()` for whoever can be picked, `unlock(id)` when somebody new joins. Pieces one may place come from `stock.ts`, which works the same way.

## Infinite

**The title** (`title.ts`) has no menu. On a first visit and after a finished run, characters run through real levels on the keys that prove them. The first key, click or button takes over right there and already counts as a movement. Only a first visit always begins with the first lesson. Esc or Start opens the menu instead. Whoever comes back finds their level, round, difficulty and their character asleep at the start.

**Levels that are there at once** (`ready.ts`, `ready.json`): one gentle level for each map, and six lessons (`src/maps/lessons.ts`: walk and run, jump, big steps, drop, wall jump, start again) for somebody who has never been here. The last one is a trap: the first way down to the flag leads into a cellar without a way out, and only there the key for starting again shows up. The title never shows that one. Whoever didn't fall for it is told by `stuck.ts` the first time a try takes 25 seconds. Once the key has been used, that is remembered and nobody mentions it again. The lessons use no words: `signs.ts` hangs up pictures of the keys, or of the buttons of the gamepad in hand. Each carries the keys that beat it. `ready.test.ts` fails when a change to maps, pieces or movement breaks one: `npm run levels` mends those, `npm run levels:new` builds all of them anew.

**A run** (`run.ts`, `rounds.ts`, `flow.ts`): every win is a round, also a lesson. N takes another level and is not a round. The best round is remembered, and beating it is celebrated once per run. `start.ts` is the mode itself: opening, coming back, a new run, and `enter` and `leave`.

**Now and then**

| What | When | File |
|---|---|---|
| A piece to win: see below | on every map that stays for four rounds or more, in the last four | `loot.ts` |
| Broken level: the colours of another world, until it is beaten | from round 4, one level in thirty | `twist.ts` |
| Lights out: only the player, what hurts, power-ups and the flag give light | from round 8, one in ten of the levels that come back harder. Help turns the light on again | `twist.ts`, `dark.ts` |
| A choice of help: H goes from the help that came to the other kind, to none, and around again. After a no, no more help comes by itself | whenever help has come, not in lessons | `help.ts` |

All of this is only drawn, or picks between levels the engine has proven. The simulation knows nothing about it.

**Marks** are counted in `prizes.ts`: `broken`, and `stubborn` for a win after saying no to help. `onPrize` tells whoever wants to hand something out for it.

## Keys

| Key | Gamepad | Does |
|---|---|---|
| A D, arrows, Space, Shift, S | stick, A, X or RT, stick down | move, jump, rush, drop |
| R | Y | this level from the start, at once |
| N | D-pad down | another level: a new one in Infinite, the board in the Story. On the title: a new run, asks once |
| H | D-pad, in the first 3 seconds, while the question is on the screen: left yes, right no, down another kind | after help has come: another kind, or none (Infinite) |
| Esc | Start | menu |
| Tab | | debug mode |
| F | right stick up | dance |
| G | right stick, any other way | a small gesture, another one each time |
| C | D-pad up | practice flag: put it down, move it, or take it away when standing at it |
| Enter | D-pad left, or right for no | play as whoever has just joined, while the card is there |
| T | | ghost on or off (Story) |
| M | | sound off (kept free for the sounds) |
| Q E, in the menu | LT RT | character before, character after |

The right thumb does everything while playing: jump, rush, and from the start again. The d-pad moves nobody. It answers: up practice flag, left yes, right no, down something else.

## Collecting

Two things are collected in Infinite, and both are remembered for good: characters and pieces.

| | Characters | Pieces |
|---|---|---|
| At the start | six | the trampoline and the single block |
| To get | 63, one by one | 32, one by one |
| How | somebody sleeps in a level: carry them to the flag | win the last four rounds on a map without falling |
| Who has what | `roster.ts` | `stock.ts` |
| How rare | `STRANGERS` in `src/characters/index.ts` | `PIECES_TO_WIN` in `stock.ts` |
| What belongs together | `COLLECTIONS` in `src/characters/collections.ts`: 17 groups | `PIECE_SETS` in `stock.ts`: 7 groups |

A new character has to go into one collection, a new piece into `PIECES_TO_WIN` and one set. The tests say so when one is missing. Collections have 3 to 6 members: an animal together with its odd versions, or whatever belongs in the same place.

### Meeting somebody new

Now and then somebody sleeps in the level. Touch them, and they ride on your back to the flag, where they wake up and stay. A fall only puts them back. Whoever wins the level without them has missed them.

- **How often** is all in `OFTEN` in `src/game/encounters/often.ts`: how early the first one comes, how many rounds lie between them (about 8), how rare each character is.
- **When on a map**: rather late, when the level has become interesting. `chances` says how likely whoever is due really comes in the first round of a map, in the second and so on. The rounds they waited are taken off the next wait, so they are as many as before, only later.
- **When the level changes** in the middle of a run, because of some help or because somebody builds, they stay, and so does the piece to win. Nobody has to tell them: they look at `game.level` themselves. When something stands in their place now, they move to another proven one, or sleep on right on top of it.
- Only one of them at a time, and nobody is ever needed to win. Whoever was missed often comes again, and sooner.
- They live **outside the simulation**: `Encounters` watches the `tick`, `status` and `level` events of the game and only draws. A level plays out the same way with and without them. Being carried weighs nothing.
- Places for the sleeper are proven (`findPlace` in `src/generator/places.ts`): the solver gets there without a power-up, and from there to the flag. Where there is no such place, the next round gets a chance.
- `Encounters` knows nothing about modes. `visitors` in `main.ts` switches it on (`encounters.on`) while a run of Infinite goes on: not behind the title, and not in a lesson. Another mode only has to be added there.

### Winning a piece

When four rounds are left on a map, a piece floats above the start, in a golden frame. Jump into it and it follows you. Win these four rounds without falling, and you may place it from then on. The fourth is the last round on that map: when a map stays for seven rounds, the piece appears in the fourth.

- A fall loses it, and so do R, N, debug mode and a fall that leads back to the practice flag. It does not come again on that map, but often on one of the next.
- When somebody builds in its place, it moves up or down a little, or stays on top. Rounds on such a level count like any others.
- Whoever leaves it above the start and wins has left it behind. As long as nobody has taken it, a fall does nothing to it.
- How many rounds a map stays is planned by the director when it comes, and corrected with every round (`left` in `src/generator/director.ts`). As soon as the piece is there, that is a promise (`hold`): four rounds more, however quick or slow they are, also when the engine finds nothing more to change. After a loss it is decided as always again.
- A map that stays for less than four rounds brings none. Nor does a lesson, or a start without room above it.
- The run remembers it (`piece` in `run.ts`), so it is still there after a break.
- It is only drawn. The simulation, the solver and the levels never hear of it.

`stock.ts` is for whoever lets the player place pieces: `stock.mine()` are the types one may place, `stock.has(type)`, `stock.unlock(type)`, and `stock.onChange(listener)`.

**To try things** in the browser console: `meet()`, `meet('bug')`, `everybody()`, `nobody()`, `flow.tryPiece('gadget.fan')`, `stock.unlock('gadget.fan')`, `stock.everything()`, `stock.nothing()`.
