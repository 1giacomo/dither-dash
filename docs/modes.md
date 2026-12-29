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
| F | right stick, to be decided with the gestures | dance |
| G | right stick, to be decided with the gestures | a small gesture |
| C | | practice flag |
| T | | ghost on or off (Story) |
| M | | sound off (kept free for the sounds) |
| Q E, in the menu | LT RT | character before, character after |
