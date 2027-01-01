# The story

Fixed levels in a fixed order, on a board that connects the worlds. Everything is in `src/game/story/`; `index.ts` connects it to the page.

It is away for the moment: nothing in the game leads here, and it is not in what the browser loads. `modes.md` says what it takes to bring it back. Its tests and tools still run.

## On the board

| | Keyboard | Gamepad | Mouse |
|---|---|---|---|
| Walk | ← → or A D | Stick, D-pad | Click a place, or a dot in the strip at the bottom |
| The level of the day | ↑, back with ↓ | Up, down | Click the calendar |
| Play | Space or Enter | Jump | Click where you already are |
| To the menu | Esc | Start | |

- A place is a small picture of its level. Your best time stands below it. Its frame lights up when it is beaten, and turns gold when nobody is faster than you.
- The next three levels that are not done yet are always open (`SKIP` in `board.ts`), so one hard level never blocks the way.
- The strip at the bottom shows all levels as dots, and where you are.

## In a level

- **Clock:** simulated ticks, 60 a second, never the time on the wall. Slow motion and a stuttering computer change nothing.
- **Ghost:** your best run comes along as loose pixels. T turns it on and off, and the halfway time with it. A run is only its list of keys, played again in a world of its own (`ghost.ts`). When its keys no longer win, because the movement or the level has changed, it stays at home.
- **Halfway:** how far ahead (-) or behind (+) you are, compared with when the ghost was where you are. Whoever goes another way sees it when the ways meet again, or not at all.
- **Your time** is what the finish screen is about, in hundredths and as big as it fits, so that one can show it to others later. `times.ts` writes all times.
- **WR:** the best time there is, with the name of whoever it belongs to. For now that is Dither, the engine, or you. For records from the internet, write another `Records` (`records.ts`).
- **R**, or Y, starts again at once, also at the flag.
- At the flag, Space, Jump or a click lands you straight in the next level. After the last one it is one that is still to be beaten, or the first.
- **N**, or right on the d-pad, goes to the board, also from the flag. Esc and Start open the menu.
- A run with practice help, in debug mode, in slow motion or on a changed level never counts.

Best runs are kept by the id of the level, with a checksum of it. Change a level, and its old times are gone.

## The level of the day

The date picks map, seed and difficulty: gentle on Monday, hard on Sunday (`daily.ts`). The engine builds it in a worker, which takes a few seconds, and everybody gets the same one. Only the time of older days is kept, not their ghost.

It relies on every browser calculating the same. `Math.hypot`, `Math.sin` and the like may differ in the last digit between browsers, and that can lead to another level.

## Making levels

Quality comes from choosing. The tool builds many, sorts out the boring ones, and somebody looks at the rest.

1. `node tools/story.mjs make <map> --count 10` builds candidates for each of the eight places and measures them (`make/measure.ts`): how many different things one uses, tricks that take several pieces, hazards one gets past by a hair, length. The first place prefers levels that need the machine of the map. `--nr 3` is only for place 3, `--seed 50` for other ones.
2. `npm run dev`, then `/tools/story.html`: the best candidates with the way through. A click plays it.
3. `node tools/story.mjs keep <map> <nr> <seed> "<name>"` looks for the fastest run (`make/polish.ts`) and stores the level in `src/game/story/levels/<map>.json`.

A test plays the proof of every stored level. When the movement, a piece or a map has changed and it fails: `node tools/story.mjs check` says which ones, `node tools/story.mjs renew` looks for new best runs for those, and `renew <map>` for all of one world. Levels that cannot be beaten any more have to be made again.
