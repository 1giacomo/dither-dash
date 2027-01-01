# Design system

See it live at `/design.html`. The style comes from the dithered sunset: hard pixels, few colors, 8×8 ordered dithering.

**The one rule: every world has its own colors, and what matters for playing looks the same in all of them.**

## The same everywhere (`src/design/palette.ts`)

| What | How it looks |
|---|---|
| Danger | `red` and `crimson` with near-white `ink` tips or sparks. No world uses this red for its ground, except the sunset. |
| The goal | `gold` and `ink`, with light around it. |
| You | A natural color of your own (`fox`, `moss`, `bat`, `radio`, `puffer`, `tiger`), always with a dark outline in `T.outline`. The outline does the work where the sky or the ground has a similar color. A test keeps every character far apart from that outline, and from each other. |
| Machines | Gadgets: `gold` and `ink` shapes on a dark body. |
| Power-ups | `power` and `powerShade`, a green-blue nothing else has: the box they lie in, and what they do to the character. What is left blinks `orange` at the end. See `power-ups.md`. |

## Different in every world (`src/design/theme.ts`)

A map has a theme: sky, ground, material. While drawing, read it from `T`:

| Color | Use |
|---|---|
| `T.sky` | The backdrop. May be bright. Keep it calm: the level has to stand out. It goes on below the level when the window is tall: see `src/maps/worlds/paint.ts`. |
| `T.edge` | 2 px on top of everything you can stand on, and nowhere else. |
| `T.light`, `T.mid`, `T.dark`, `T.deep` | The body below it, from lit to shadow. |
| `T.line` | Tracks, chains, wires. |
| `T.outline` | Dark rim around pieces and characters. Needed on bright skies. |
| `T.void`, `T.voidSpark` | The deadly void. |

`T.material` is what things are made of: rock, sandstone, tile, wood, cloud, brick, metal, candy, window, earth. It changes the texture of ground, platforms and blocks, never their shape.

Read `T` inside drawing functions only, never at the top of a file: it changes with the map.
Check every new piece in a dark world and in a bright one: `/design.html?theme=clouds`.

## Dither (`src/design/dither.ts`)

Never use transparency, blur or smooth gradients. Mix two colors with the pattern:
`ditherRect` for a flat amount, `ditherRamp` for a gradient, `ditherField` for a whole picture (slow, do it once).

## The picture (`src/game/size.ts`, `src/game/screen.ts`)

- The level is as wide as the window: 768 × 384 px, 48 × 24 tiles. Nothing is painted beside it, no scenery and no frame: the level itself is the picture.
- A window that is taller than the level shows a deeper bottom: more void, more ground, longer pillars, up to half of the level's height (`DEEPEST`). `view.bottom` says where the picture ends. What stands on the bottom (a mast, a pillar, a shaft) is drawn down to there. It is only to look at: whoever falls below the level is lost, as ever.
- Only windows wider than 2 : 1 or much taller than that get plain dark bars.
- The picture is enlarged to the next whole number with hard edges first, and then made smaller to the exact size. So all pixels look the same at any size of the window.

## Shape and motion

- Everything sits on whole pixels: round before drawing.
- A hazard's collider is a little smaller than its drawing. A platform's is exactly its drawing.
- Show what is about to happen: anything that falls, fires or flips gives a visible warning for at least 0.4 s.
- Nobody jumps blind: above the picture, a marker at the edge shows the player's head, right over where they are, and a dot for every tile they are away (`src/game/offscreen.ts`).
- Glitch (`src/design/glitch.ts`) is for things going wrong or jumping elsewhere: dying, crumbling, warping, pieces that are shuffled. Not for decoration.
- When `view.calm` is true: no shaking, flashing or tearing. The level must stay playable.

## Text and panels

Pixel text (`drawText`) in the level. HTML panels use `src/design/ui.css`: monospace, sentence case, square corners, one gold action per panel. Buttons say what they do.

## The menu (`src/game/menu.ts`)

A pause menu: the game stands still behind it, in the same pixels, under a veil of night that is dithered and never see-through. Esc or Start goes on at the very same spot. One thing is huge, and everything else is small at the top.

- **Characters** are a ring. The chosen one is by far the biggest and stands in the middle, as big as the window allows. The others are smaller to both sides. Whoever is missing in a collection one knows about is a dark shape, and counts in "8/14" below. Nobody else is there: whoever has met nobody yet sees the first six, and no number. They grow in whole pixels.
- **"Keep playing"** is the one golden button and has the focus. Left and right changes the character from there, up leads to "Collection", "Controls" and "Debug mode".
- Names stand on a small plate of night, so they can be read in front of anything.
- `src/game/menu-fit.ts` says how big everything gets.

## The collection (`src/game/collection/`)

Everything one has collected, in place of the menu and over the same veil. Characters live in a house, pieces are a building site. Both are one picture (`Look`): the building, and the name and one sentence about the chosen one below it.

- **Only the characters one knows about.** Their collections turn up with the first one of each, as a whole, with those who are missing. Until then nothing hints at it. The first ones live together in a room without a name, and each moves into its collection when that turns up (`groups.ts`).
- **All of the pieces**, from the beginning and always in the same place. Each plan has the level on it at which that piece comes, and the next one of all is golden.
- **It grows upwards.** The first collection is on the ground floor, and a new one goes on top. The picture is as big as fits, in whole pixels, and a high building scrolls to the chosen one (`plan.ts`).
- **The house** (`house.ts`): every room has the sky of one theme as its wallpaper (`WALLPAPER`: a new collection needs one). Whoever is missing is a dark shape.
- **The building site** (`site.ts`, `works.ts`): the scaffold has a bay for every set, in the colors of the factory. What one has stands in front of a finished wall of bricks. What is missing is a plan on blue paper with its level, over the slanted stripes that mean "still to come". A crane holds the chosen piece.
- **Light:** only the room of the chosen one is lit, the others are dimmed with dithered night. A full collection has its name in gold, and a full bay has lamps.
- **Everything is the real thing:** characters dance their own dance, pieces run in a small world of their own (`things.ts`). What is too big is drawn with every second or third pixel, never blended.
- **Nothing reads pixels back**, and nothing is drawn with an empty dither pattern (`ditherPattern` with an amount of 0; `ditherRect` takes care of that). After either of them the browser draws that canvas without the graphics card, and dithered rows take a hundred times longer.
- Real buttons lie over the picture for the mouse and for screen readers (`sheet.ts`). A new character or piece needs its sentence in `about.ts`. The tests say so when one is missing.

### When something is won (`moment.ts`)

The biggest moment of the game, so it gets the whole window: a darker veil than the menu (0.94 instead of 0.78, small words lie right on it), and one character or piece on a strip of golden ground. It fills its dark shape pixel by pixel, sparks fly in its own color, and then it dances.

- Below it, one after the other: its name in gold, its collection with everybody who is still missing as dark shapes, and the buttons. The new one blinks into its place, between four golden corners.
- "New collection" and "Collection complete" are in `ink`, any other name of a collection in `dim`. A complete one gets golden sparks as well.
- `placesOf` finds the sizes. Everything stays in whole pixels, from a phone to the widest screen.
- With reduced motion it is there at once: nothing fills up, flies or blinks.

## Keys and buttons (`src/design/caps.ts`)

Controls are shown as pictures, never as plain words. A key is a cream `ink` face with `night` letters in the middle, a side in `dim` below it, 2 px high, and a `night` rim of 1 px. Nothing about it is rounded. Pressed, it sinks by the height of its side and turns `gold`. Space is the same cap, only wide. W stands above A S D.

Gamepad buttons are made the same way, only their shape is the real one: round face buttons, shoulder buttons with one corner cut, triggers with two, a cross, sticks in a dark socket. So the key A and the button A never look alike. An arrow beside a stick means push it there, an arrow above that points at it means press it in.

| Where | Call |
|---|---|
| In the level | `drawCap(g, 'Space', x, y, pressed)`, in level pixels |
| In a line of pixel text | `drawCapText(g, 'Hold [Space] in the air', …)` |
| A key that is held | `drawHold(g, cap, 'another map', far, player, view)` in `src/game/hold.ts`: the key, what is coming, and blocks of gold that fill up |
| On the page | `capElement('Space')`, `capSentence('[F] makes them dance')`. `--cap` is the scale, 2 by default |

- **The whole gamepad** (`drawGamepad` in `src/design/gamepad.ts`) is the body with the caps at their real places. The ones somebody needs are bright, the others are only hinted at (`'quiet'`). `drawCross` is the d-pad on its own, big enough for four words around it.
- **"Controls" in the menu** (`src/game/controls-picture.ts`) is that picture with a line from each button to one or two words, once for running and once for building. With the keyboard in hand it is a keyboard, and a mouse for building. Never a table: every word is at the end of a line, stands there once, and two buttons that do the same meet at one word. W A S D and the arrows are `'gold'`, so they are seen to belong together. No line crosses a word or a bright key; a quiet key that a line runs through loses its sign.
- **Which cap to show:** ask `capsFor('jump')` in `src/game/controls.ts`. It knows what every key and button does, and whether a keyboard, an Xbox, PlayStation or Nintendo gamepad is in hand. A new control goes into its list `CONTROLS`, with the mode the menu shows it in. Its line goes into `drawPad` and `drawKeys`; the test says so when one is missing.
- **For screen readers** each picture keeps its word (`capWord`): "Space", "Cross", "Press the right stick".
