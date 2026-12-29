# Modes

The menu offers four ways to play. `src/game/modes.ts` lists them, and says what a mode has to be able to do.

| Mode | What it is | State |
|---|---|---|
| Infinite | Levels made by the engine. The goal: as many rounds as you can. Any key on the title starts it. | the game as it was, being extended |
| Story | Fixed, chosen levels on a board, with medals, your own ghost and the best time to beat. See `story.md` | two worlds with four levels each, and the level of the day |
| Gallery | Build levels, publish them, find them by number, race for the record | coming later |
| Multiplayer | Two to five players on one screen, or one keyboard in turns. Fits into Infinite too | coming later |

## How a mode fits in

- `main.ts` holds the one that is being played: `enter()` when it starts, `leave()` before another one does. After `leave()` nothing it was preparing may arrive, and nothing it draws may stay.
- A mode works through `GameApi`: it loads levels, listens to `sim`, `status` and `level`, and draws with `overlay` and `underlay`. It never changes the simulation.
- Practice does not count. While the flag is down, `game.restart()` leads back to it instead of the start. A mode asks `isPractice(game, event)` from `practice.ts` before it counts a win or a fall, and then only starts again. `game.practising` says whether the run that is going on began at the flag.
- It can take keys and buttons before `main.ts` does (`key`, `press`), for example to walk on a board. While it says `still`, the level behind stands still.
- What it wants to remember is one field of `Saved` in `storage.ts`, named after the mode.
- Characters come from `roster.ts`: `mine()` for whoever can be picked, `unlock(id)` when somebody new joins.

## Keys

| Key | Gamepad | Does |
|---|---|---|
| A D, arrows, Space, Shift, S | stick, A, X, down | move, jump, run, drop |
| R | Select | this level from the start |
| N | R3 | another level (Infinite) |
| Esc | Start | menu. In a level of the Story: back to the board |
| Tab | | debug mode |
| F | right stick up | dance |
| G | right stick, any other way | a small gesture, another one each time |
| C | D-pad up | practice flag: put it down, move it, or take it away when standing at it |
| Enter | L3 | play as whoever has just joined, while the card is there |
| T | | ghost on or off (Story) |
| M | | sound off (kept free for the sounds) |
| Q E, in the menu | LT RT | character before, character after |

## Meeting somebody new

Everybody starts with six characters. The other 63 join one by one, about every 6 to 8 rounds. `src/characters/index.ts` sorts them from common to rare.

| Way | What happens | Over when |
|---|---|---|
| `package` | A parachute brings a box to a place one can reach. Catch it and get to the flag | one falls, or wins without it |
| `stranger` | Somebody small and far away runs through the scenery. Win before they are gone | they leave the picture, or one falls |
| `carry` | Somebody sleeps in the level. Touch them, and they ride on your back to the flag | the level is won without them. A fall only puts them back |

- **How often** is all in `OFTEN` in `src/game/encounters/often.ts`: how early the first one comes, how many rounds lie between them, how rare each character is, and a weight for each way. 0 switches a way off.
- Only one of them at a time. All are a bonus: nobody is ever needed to win. Whoever was missed often comes again, and sooner.
- They live **outside the simulation**: they watch the `tick`, `status` and `level` events of the game and only draw. A level plays out the same way with and without them. Being carried weighs nothing.
- Places for the box and the sleeper are proven (`findPlace` in `src/generator/places.ts`): the solver gets there without a power-up, and from there to the flag. Where there is no such place, somebody comes another way.
- `Encounters` knows nothing about modes. `playMode` in `main.ts` switches it on for Infinite (`encounters.on`). Another mode only needs to do the same.
- In the browser console: `meet('package')`, `meet('carry', 'bug')`, `everybody()`, `nobody()`.
