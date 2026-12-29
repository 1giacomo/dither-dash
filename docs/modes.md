# Modes

The menu offers four ways to play. `src/game/modes.ts` lists them, and says what a mode has to be able to do.

| Mode | What it is | State |
|---|---|---|
| Infinite | Levels made by the engine. The goal: as many rounds as you can. Any key on the title starts it. | the game as it was, being extended |
| Story | Fixed, chosen levels on a board, with medals, your own ghost and the best time to beat | being built |
| Gallery | Build levels, publish them, find them by number, race for the record | coming later |
| Multiplayer | Two to five players on one screen, or one keyboard in turns. Fits into Infinite too | coming later |

## How a mode fits in

- `main.ts` holds the one that is being played: `enter()` when it starts, `leave()` before another one does. After `leave()` nothing it was preparing may arrive, and nothing it draws may stay.
- A mode works through `GameApi`: it loads levels, listens to `sim`, `status` and `level`, and draws with `overlay` and `underlay`. It never changes the simulation.
- Practice does not count. While the flag is down, `game.restart()` leads back to it instead of the start. A mode asks `isPractice(game, event)` from `practice.ts` before it counts a win or a fall, and then only starts again. `game.practising` says whether the run that is going on began at the flag.
- What it wants to remember is one field of `Saved` in `storage.ts`, named after the mode.
- Characters come from `roster.ts`: `mine()` for whoever can be picked, `unlock(id)` when somebody new joins.

## Keys

| Key | Gamepad | Does |
|---|---|---|
| A D, arrows, Space, Shift, S | stick, A, X, down | move, jump, run, drop |
| R | Select | this level from the start |
| N | R3 | another level (Infinite) |
| Esc | Start | menu |
| Tab | | debug mode |
| F | right stick up | dance |
| G | right stick, any other way | a small gesture, another one each time |
| C | D-pad up | practice flag: put it down, move it, or take it away when standing at it |
| T | | ghost on or off (Story) |
| M | | sound off (kept free for the sounds) |
| Q E, in the menu | LT RT | character before, character after |
