# Design system

See it live at `/design.html`. The style comes from the dithered sunset: hard pixels, few colors, 8×8 ordered dithering.

**The one rule: the world is warm, danger is red and flickers, and only you are cool.**

## Color (`src/design/palette.ts`)

| Use | Colors |
|---|---|
| Background | `night`, `plum`. Keep it dark and quiet: the level has to stand out. |
| Ground and platforms | `orange` into `red` and `crimson`, always with a 2 px `gold` top edge. Gold edge = you can stand here. |
| Hazards | `red` and `crimson` with `ink` (near white) tips or sparks. No gold edge. |
| Gadgets | `gold` and `ink` shapes on a dark body, so they read as machines. |
| Goal | `gold` and `ink`, with light around it. |
| Characters | `blue`, `mint`, `violet` and their shades. Nothing else in a level may be cool. |

## Dither (`src/design/dither.ts`)

Never use transparency, blur or smooth gradients. Mix two colors with the pattern:
`ditherRect` for a flat amount, `ditherRamp` for a gradient, `ditherField` for a whole picture (slow, do it once).

## Shape and motion

- Everything sits on whole pixels: round before drawing.
- A hazard's collider is a little smaller than its drawing. A platform's is exactly its drawing.
- Show what is about to happen: anything that falls, fires or flips gives a visible warning for at least 0.4 s.
- Glitch (`src/design/glitch.ts`) is for things going wrong: dying, crumbling, warping. Not for decoration.
- When `view.calm` is true: no shaking, flashing or tearing. The level must stay playable.

## Text and panels

Pixel text (`drawText`) in the level. HTML panels use `src/design/ui.css`: monospace, sentence case, square corners, one gold action per panel. Buttons say what they do.
