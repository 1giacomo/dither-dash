# Dither Dash

A 2D platformer for the browser. The game builds a course out of platforms,
traps and gadgets, you try to get from the start to the goal, and it gets
harder when you win and easier when you are stuck.

```bash
npm install
npm run dev
```

Then open http://127.0.0.1:5180. The design system is at `/design.html`.

| Key | Does |
|---|---|
| A D or ← → | Move |
| Space, W or ↑ | Jump (hold for higher). Against a wall: jump off it |
| Shift | Run |
| Jump again in mid-air | Use a power-up. Hold it for the jetpack and the glider |
| S or ↓ | Drop through thin platforms |
| 1 to 9 | Change character |
| Q E | In the menu: the character before, the next one |
| R | Start again |
| N | New scenario |
| Tab | Debug mode |
| Esc | Menu and pause |

Or plug in a gamepad and press any button. The menu then shows its buttons.

| Gamepad | Does |
|---|---|
| Stick or D-pad | Move, down drops through thin platforms |
| Bottom or top button (A or Y) | Jump |
| Left or right button (X or B), any shoulder button | Run |
| View, Share or − | Start again |
| Press the right stick | New scenario |
| LT RT (L2 R2, ZL ZR) | In the menu: the character before, the next one |
| Menu, Options or + | Menu and pause |

`npm run check` runs the type checker and the tests.
