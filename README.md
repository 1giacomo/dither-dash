# Dither Dash

A 2D platformer for the browser. The game builds a course out of platforms,
traps and gadgets, you try to get from the start to the goal, and it gets
harder when you win. When you are stuck, it offers help, and you decide.

```bash
npm install
npm run dev
```

Then open http://127.0.0.1:5180. The design system is at `/design.html`.

The title plays itself. Press any key and you take over right there, in that
level: the first of as many as you can, each new map a random one. Come
back later and your character sleeps where you left it.

| Key | Does |
|---|---|
| A D or ← → | Move |
| Space, W or ↑ | Jump (hold for higher). Against a wall: jump off it |
| Shift | Run |
| Jump again in mid-air | Use a power-up. Hold it for the glider. For the jetpack, just keep holding the first jump |
| S or ↓ | Drop through thin platforms |
| 1 to 9 | Change character |
| ← → or Q E | In the menu: the character before, the next one |
| R | Start again |
| N | Shuffle: the same map with new pieces. Hold it for another map. Neither counts as a level. On the title: a new run |
| H | Take the help that is offered after some falls. Again: more help. Hold it for no |
| C | Practice flag: R and falling lead back to it, and nothing counts from there. C at the flag takes it away. The first time you fall three times at the same place, the game puts one there |
| F, G | Dance, and small gestures. Any movement ends them |
| Tab | Change the level in the middle of the run: take an idea of the engine, or build it yourself |
| Esc | Menu and pause |

Or plug in a gamepad and press any button. "Controls" in the menu shows a picture of it with everything it does, while running and while building.

| Gamepad | Does |
|---|---|
| Stick | Move, down drops through thin platforms |
| Bottom button (A) | Jump |
| Left or right button (X or B), any shoulder button | Run |
| Top button (Y) | Start again |
| Up on the D-pad | Change the level in the middle of the run, see below |
| Right on the D-pad | Shuffle, or hold it for another map. On the title: a new run |
| Left on the D-pad | Yes: take the help that is offered, or play as whoever has just joined. Hold it for no |
| Down on the D-pad | Practice flag |
| Right stick up, or any other way | Dance, small gestures |
| LT RT (L2 R2, ZL ZR) | In the menu: the character before, the next one |
| Menu, Options or + | Menu and pause |

`npm run check` runs the type checker and the tests.

`npm run levels` mends the levels that are there at once when the page opens
(`src/game/ready.json`). Run it after changing maps, pieces or the movement: the
tests say so when one of them can no longer be beaten. `npm run levels:new`
builds all of them anew.

## Releases

Every pull request runs the types, all tests and a build on GitHub. Every merge
to `main` runs them again and, only when all are green, puts the game on GitHub
Pages. Then the live site is checked: both pages, their scripts and the worker
that builds the levels. It is all in `.github/workflows/release.yml`.

A release is done when "Check the live site" is green. If that one is red, the
new version is out but broken: revert the merge, and the old one goes back up.

To check a build here, with any path in place of `/some/where/`:

```bash
npm run build
npx vite preview --base /some/where/
node scripts/smoke.mjs http://127.0.0.1:4173/some/where/
```

GitHub Pages is switched on here. A copy of this repository needs it once: Settings → Pages → Source → GitHub Actions.
