# Dither Dash

2D platformer in TypeScript on a plain canvas. Vite and Vitest only: no game engine, no other packages.

- `npm run dev`: the game at `/`, the design system at `/design.html`
- `npm run check`: types and tests. Must pass on GitHub before every merge into `main`: each pull request runs it. Before a commit, run the types and the tests of what you touched.

## How it fits together

Start with `src/core/types.ts`: it holds the contracts between all parts.

| Folder | Owns |
|---|---|
| `src/core` | Contracts, constants, seeded random numbers, geometry |
| `src/design` | Palette, themes, dither, glitch, pixel text, UI styles, `/design.html` |
| `src/sim` | The world: creating, copying and stepping it |
| `src/motion` | Keyboard, gamepad and how the player moves |
| `src/pieces` | Components: `platforms`, `hazards`, `gadgets`, `landmarks` (a map's own machine), `powers` (see `docs/power-ups.md`) |
| `src/maps` | The fixed part of levels |
| `src/characters` | The three characters |
| `src/generator` | Building levels, solving them, adapting the difficulty, closing the player's favourite ways: `docs/engine.md` |
| `src/editor` | Debug mode |
| `src/game` | Loop, drawing order, menus, `GameApi`, the ways to play (see `docs/modes.md`) |

## Rules

- The level is 512 × 288 px, 32 × 18 tiles of 16 px, and always fits on one screen.
- The simulation is deterministic. No `Math.random`, `Date` or drawing state in `step`, `colliders` or `force`: only state, params, `dt` and `world.time`. The solver depends on it.
- A piece's state is a flat object of numbers and booleans.
- `src/sim`, `src/motion`, `src/pieces/**` logic and `src/generator` must run without a browser. Only `draw` functions touch the canvas.
- Drawing follows `docs/design-system.md`. Never blend, blur or use alpha: dither. World colors come from `T` in `src/design/theme.ts`, read while drawing.
- New pieces, maps and characters go into their folder's list. `/design.html` and the tests pick them up from there.
- Merges to `main` go live under a sub-path: load files with imports or `new URL(…, import.meta.url)`, never from `/…`. Releases: `README.md`.
