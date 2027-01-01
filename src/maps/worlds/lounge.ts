import type { View } from '../../core/types';
import { noise } from '../../design/glitch';
import { drawText } from '../../design/text';
import { T } from '../../design/theme';
import { along, dots, ease, paint, px, room, slip, stamp, trouble, wrap, type G } from './paint';

/** T.sky: night, wall, wall in the light, dark couch, couch, couch in the light, lamplight, light of the television, paper. Wood is the theme's own. */
type Sky = [string, string, string, string, string, string, string, string, string];

const LAMP = { x: 622, y: 84 }, WINDOW = { x: 478, y: 22, w: 104, h: 118 };
/** Top of the couch's back, and how wide its cushions are. */
const COUCH = 208, WIDE = 192;
const backAt = (x: number) => { const u = wrap(x, WIDE) / WIDE; return COUCH + 12 * (2 * u - 1) ** 4; };

export function backdrop(g: G): void {
  const [night, wall, lit, deep, couch, soft, lamp, tv, paper] = T.sky as readonly string[] as Sky, wood = T.mid;
  const glow = (x: number, y: number) => ease(190, 10, Math.hypot(x - LAMP.x, (y - LAMP.y - 20) * 1.1));
  paint(g, [night, wall, lit, lamp], (x, y) => 0.55 + 0.3 * ease(0, 190, y) + glow(x, y) * 1.25 + (wrap(x, 20) === 0 || wrap(x + 10, 20) === 0 && wrap(y, 10) === 4 ? 0.22 : 0));
  window(g);
  poster(g, 166, 30, 66, 88, (x, y) => { stamp(g, ALIEN, x + 11, y + 16, { a: tv }, 4); drawText(g, 'THEY LAG', x + 33, y + 62, paper, 1, 'center'); });
  poster(g, 262, 44, 54, 70, (x, y) => { drawText(g, 'GAME', x + 27, y + 16, lamp, 1, 'center'); drawText(g, 'OVER', x + 27, y + 28, lamp, 1, 'center'); stamp(g, HEART, x + 16, y + 44, { a: '#c9505a' }, 3); });
  poster(g, 676, 26, 70, 92, (x, y) => { // a planet somebody has been to, at least in a game
    for (let r = -22; r < 22; r++) { const half = Math.sqrt(484 - r * r); px(g, '#8a5a9a', x + 35 - half, y + 42 + r, half * 2, 1); dots(g, '#d98a6a', 0.55 - r * 0.015, x + 35 - half, y + 42 + r, half * 1.3, 1); }
    for (let i = -32; i < 33; i++) px(g, paper, x + 35 + i, y + 42 + i * 0.28, 1, 2);
    drawText(g, 'LV 99', x + 35, y + 74, paper, 1, 'center');
  });
  // a shelf full of treasures, and what holds up the two one can stand on
  px(g, wood, 8, 92, 100, 4); px(g, night, 8, 96, 100, 2);
  stamp(g, ROBOT, 16, 64, { a: '#7d8ea6', b: '#c9505a', k: night }, 4);
  for (let i = 0; i < 7; i++) { const h = 20 + noise(i, 4) * 8; px(g, ['#c9505a', '#4d7fa8', '#c99a4a', '#5f8f5a'][i % 4]!, 48 + i * 6, 92 - h, 5, h); px(g, paper, 49 + i * 6, 92 - h + 4, 3, 2); }
  for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) px(g, ['#c9505a', '#c99a4a', '#4d7fa8', '#5f8f5a'][(x * 2 + y * 3) % 4]!, 92 + x * 5, 77 + y * 5, 4, 4);
  for (const [x, y] of [[14, 166], [92, 166], [346, 102], [416, 102]] as const) for (let i = 0; i < 14; i++) px(g, wood, x, y + i, i < 2 ? 14 - i : 3, 1), px(g, wood, x + 13 - i, y + i, 2, 1);
  // the lamp behind the couch
  px(g, wood, LAMP.x - 1, LAMP.y + 24, 3, 130);
  for (let i = 0; i < 26; i++) { const half = 13 + i * 0.5; px(g, lamp, LAMP.x - half, LAMP.y + i, half * 2, 1); dots(g, wood, 0.3, LAMP.x + half * 0.3, LAMP.y + i, half * 0.7, 1); }
  // the back of the couch: big soft cushions with a button in the middle
  paint(g, [night, deep, couch, soft], (x, y) => {
    const top = backAt(x);
    if (y < top) return null;
    if (y < top + 2) return 2.9;
    const u = wrap(x, WIDE), side = Math.min(u, WIDE - u), far = Math.hypot(u - WIDE / 2, (y - COUCH - 62) * 1.4);
    return 1.75 - ease(0, 130, y - top) * 0.7 - ease(16, 0, side) * 0.9 - ease(18, 2, far) * 0.8 + ease(44, 20, Math.abs(y - top - 18)) * 0.5;
  });
  for (const i of along(WIDE)) { px(g, night, i * WIDE, COUCH + 12, 1, room.y + room.h - COUCH); px(g, soft, i * WIDE + WIDE / 2 - 2, COUCH + 60, 5, 4); px(g, night, i * WIDE + WIDE / 2 - 2, COUCH + 64, 5, 1); }
}

const ALIEN = ['..a.....a..', '...a...a...', '..aaaaaaa..', '.aa.aaa.aa.', 'aaaaaaaaaaa', 'a.aaaaaaa.a', 'a.a.....a.a', '...aa.aa...'];
const HEART = ['.aa.aa.', 'aaaaaaa', 'aaaaaaa', '.aaaaa.', '..aaa..', '...a...'];
const ROBOT = ['..b..', '.aaa.', '.kak.', '.aaa.', 'aaaaa', '.aaa.', '.a.a.'];

function poster(g: G, x: number, y: number, w: number, h: number, draw: (x: number, y: number) => void): void {
  const [night, , , , , , , , paper] = T.sky as readonly string[] as Sky;
  px(g, night, x - 1, y - 1, w + 4, h + 4); px(g, '#25203c', x, y, w, h);
  draw(x, y);
  for (const [a, b] of [[x - 2, y - 2], [x + w - 6, y - 2]] as const) dots(g, paper, 0.75, a, b, 9, 4); // tape
}
/** The town is asleep as well. */
function window(g: G): void {
  const [night, , , , , , lamp, tv, paper] = T.sky as readonly string[] as Sky, wood = T.mid, { x, y, w, h } = WINDOW;
  px(g, night, x - 7, y - 7, w + 14, h + 14); px(g, wood, x - 6, y - 6, w + 12, h + 12);
  paint(g, [night, '#26305c', '#4a5688'], (_, b) => 0.3 + 1.5 * ease(y, y + h, b), WINDOW);
  for (let i = 0; i < 26; i++) px(g, paper, x + 2 + noise(i, 1) * (w - 4), y + 2 + noise(i, 2) * 70, 1, 1);
  for (let r = -12; r < 12; r++) { const half = Math.sqrt(144 - r * r), bite = Math.max(-half, 7 - Math.sqrt(Math.max(0, 132 - (r + 3) ** 2))); px(g, paper, x + 74 - half, y + 26 + r, half + bite - 2, 1); }
  for (let i = 0; i < 9; i++) {
    const top = y + h - 16 - noise(i, 7) * 30;
    px(g, night, x + i * 12, top, Math.min(12, w - i * 12), y + h - top);
    for (let k = 0; k < 4; k++) if (noise(i, k + 9) > 0.6) px(g, k % 2 ? lamp : tv, x + i * 12 + 2 + (k % 2) * 4, top + 4 + k * 5, 2, 2);
  }
  px(g, wood, x + w / 2 - 2, y, 4, h); px(g, wood, x, y + 56, w, 4); px(g, wood, x - 10, y + h + 4, w + 20, 5); px(g, night, x - 10, y + h + 9, w + 20, 1);
}

/** Lights on a string, a moth, and a film that goes on with nobody watching. */
export function scene(g: G, { time, calm }: View): void {
  const [night, , , , , , lamp, tv, paper] = T.sky as readonly string[] as Sky, t = calm ? 0 : time;
  // the television stands on this side of the room: one only sees its light
  const cut = Math.floor(t * 1.3), bright = calm ? 0.12 : 0.08 + noise(cut, 3) * 0.12 + noise(Math.floor(t * 12), 5) * 0.03;
  for (const i of along(16)) for (let k = 0; k < 6; k++) dots(g, tv, bright * (1 - k / 6), i * 16, backAt(i * 16 + 8) + 2 + k * 12, 16, 12);
  for (const i of along(24)) {
    const x = i * 24 + 6, y = 8 + Math.sin(((x % 192) / 192) * Math.PI) * 9;
    px(g, night, x - 12, y - 3, 24, 1);
    const on = calm || noise(i, Math.floor(t * 1.5)) > 0.3, color = ['#e0605a', '#f0c35a', '#6ac08a', '#6aa8e0'][((i % 4) + 4) % 4]!;
    px(g, on ? color : night, x, y - 2, 3, 4);
    if (on) dots(g, color, 0.18, x - 3, y - 5, 9, 10);
  }
  const mx = LAMP.x + Math.sin(t * 2.1) * 25 + Math.sin(t * 5.3) * 6, my = LAMP.y + 12 + Math.cos(t * 2.7) * 17;
  px(g, paper, mx, my, 2, 2); px(g, paper, mx + (Math.floor(t * 14) % 2 ? -2 : 2), my - 1, 2, 2);
  for (let i = 1; i < 4; i++) dots(g, lamp, 0.14 - i * 0.03, LAMP.x - 26 - i * 9, LAMP.y + 26 + (i - 1) * 14, 52 + i * 18, 14);
  const bad = calm ? null : trouble(t, 8, 0.4, 5);
  if (bad !== null) for (let i = 0; i < 4; i++) slip(g, 160, 30 + Math.floor(noise(bad, i) * 90), 160, 3, (noise(bad, i + 5) - 0.5) * 26);
}
