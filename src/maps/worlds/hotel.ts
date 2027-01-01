import type { View } from '../../core/types';
import { noise } from '../../design/glitch';
import { drawText } from '../../design/text';
import { T } from '../../design/theme';
import { along, dots, ease, paint, px, room, slip, stamp, trouble, wrap, type G } from './paint';

/** T.sky: dark green, wallpaper, pale wallpaper, dark wood, wood, brass, lamplight, plum, dusty blue. */
type Sky = [string, string, string, string, string, string, string, string, string];

/** Top of the floors. They are one tile thick, like the ground in `layouts.ts`. */
const FLOORS = [80, 176, 272, 368], HIGH = 80;
/** The two shafts, and the ballroom that is two floors high. */
const SHAFTS = [{ x: 112, y: 96, h: 272 }, { x: 560, y: -400, h: 672 }] as const, BALL = { x: 272, y: 96, w: 224, h: 176 };
/** The rooms of every floor, from wall to wall. */
const ROOMS: readonly (readonly (readonly [x0: number, x1: number])[])[] = [
  [[0, 112], [112, 224], [224, 336], [336, 448], [448, 560], [656, 768]],
  [[0, 112], [208, 272], [496, 560], [656, 768]],
  [[0, 112], [208, 272], [496, 560], [656, 768]],
  [[0, 112], [208, 320], [320, 432], [432, 544], [544, 656], [656, 768]],
];
/** Lamps hang from the ceiling, one per room. */
const lamp = (x0: number, x1: number, floor: number) => ({ x: Math.round((x0 + x1) / 2 + (x1 - x0 > 80 ? (noise(x0, floor) - 0.5) * 30 : 0)), y: floor - 66 });

export function backdrop(g: G): void {
  const [dark, wall, pale, umber, , brass, , plum, blue] = T.sky as readonly string[] as Sky;
  px(g, dark, room.x, room.y, room.w, room.h);
  FLOORS.forEach((floor, f) => ROOMS[f]!.forEach(([x0, x1], r) => {
    const top = floor - HIGH, paper = [wall, plum, blue, umber][(f * 3 + r) % 4]!, l = lamp(x0, x1, floor);
    // wallpaper in the light of a lamp, a different one in every room
    paint(g, [dark, paper, pale], (x, y) => {
      const lit = 1.05 * ease(84, 12, Math.hypot(x - l.x, (y - l.y - 12) * 1.1));
      const print = (f + r) % 2 ? wrap(x, 12) < 2 : wrap(x, 12) + wrap(y, 12) === 11 || wrap(x, 12) === wrap(y, 12);
      return 0.5 + lit * 0.9 + (print ? 0.25 : 0);
    }, { x: x0, y: top, w: x1 - x0, h: HIGH });
    panels(g, x0, x1, floor);
    px(g, dark, x0, top, x1 - x0, 5);
    px(g, umber, x1 - 3, top, 3, HIGH);
    px(g, dark, l.x, top, 1, l.y - top);
    if (x1 - x0 > 80) FURNITURE[(f * 4 + r * 5) % FURNITURE.length]!(g, x0 + 16, floor, f * 10 + r);
    else plant(g, (x0 + x1) / 2, floor);
  }));
  for (const { x, y, h } of SHAFTS) { // bricks nobody was supposed to see
    px(g, dark, x, y, 96, h);
    for (let row = 0; row < h / 8; row++) for (let i = 0; i < 6; i++) if (noise(row, i + x) < 0.35) dots(g, umber, 0.4, x + i * 16 + (row % 2) * 8 - 4, y + row * 8 + 1, 14, 6);
    for (const at of [x + 1, x + 94]) px(g, brass, at, y, 1, h);
  }
  ballroom(g);
  for (const i of along(32)) px(g, umber, i * 32, room.y, 3, Math.max(0, -20 - room.y)); // the attic
  px(g, umber, room.x, -20, room.w, 4);
}

/** Wooden panels along the foot of a wall. */
function panels(g: G, x0: number, x1: number, floor: number): void {
  const [dark, , , umber, wood] = T.sky as readonly string[] as Sky;
  px(g, umber, x0, floor - 13, x1 - x0, 13);
  for (let x = x0 + 4; x < x1 - 8; x += 14) { px(g, dark, x, floor - 10, 10, 8); px(g, wood, x, floor - 10, 10, 1); }
  px(g, wood, x0, floor - 14, x1 - x0, 1);
}
/** Tall windows with the night behind them, heavy curtains, and a light as big as a cart. */
function ballroom(g: G): void {
  const [dark, wall, pale, umber, wood, brass, , plum, blue] = T.sky as readonly string[] as Sky, { x, y, w, h } = BALL, mid = x + w / 2;
  paint(g, [dark, plum, pale], (a, b) => 0.5 + 0.9 * ease(150, 10, Math.hypot(a - mid, (b - y - 50) * 1.1)) + (wrap(a, 16) < 1 || (wrap(a, 16) === 8 && wrap(b, 16) < 2) ? 0.2 : 0), BALL);
  for (let i = 0; i < 3; i++) {
    const at = x + 14 + i * 74, wide = 48, top = y + 20;
    for (let r = 0; r < 126; r++) {
      const half = r < 24 ? Math.sqrt(1 - ((24 - r) / 24) ** 2) * 24 : 24;
      px(g, umber, at + wide / 2 - half - 2, top + r, half * 2 + 4, 1);
      px(g, dark, at + wide / 2 - half, top + r, half * 2, 1);
      if (r > 30) dots(g, blue, 0.1 + r / 420, at + wide / 2 - half, top + r, half * 2, 1);
    }
    for (let k = 0; k < 7; k++) px(g, pale, at + 4 + noise(k, i) * 40, top + 18 + noise(i, k) * 70, 1, 1);
    px(g, umber, at + wide / 2 - 1, top, 2, 126); for (const r of [44, 84]) px(g, umber, at, top + r, wide, 2);
    for (const side of [0, 1]) for (let r = 0; r < 138; r++) { // curtains, tied back
      const fall = r < 80 ? 15 - r * 0.11 : 6 + (r - 80) * 0.12, cx = side ? at + wide + 4 - fall : at - 4;
      px(g, r > 77 && r < 82 ? brass : wall, cx, top - 6 + r, fall, 1);
      if (r % 2) px(g, dark, cx + fall * 0.5, top - 6 + r, 1, 1);
    }
  }
  panels(g, x, x + w, y + h);
  for (const at of [x, x + w - 6]) { px(g, wood, at, y, 6, h); px(g, umber, at + 4, y, 2, h); px(g, brass, at - 1, y + 8, 8, 2); px(g, brass, at - 1, y + h - 18, 8, 2); }
  px(g, umber, x, y, w, 4); px(g, brass, x, y + 4, w, 1);
  px(g, brass, mid, y, 1, 22);
}

type Draw = (g: G, x: number, floor: number, seed: number) => void;
const FURNITURE: readonly Draw[] = [
  door, bed,
  (g, x, floor) => { // a bath tub, with somebody's duck
    const [, , pale, umber, , brass, light] = T.sky as readonly string[] as Sky;
    px(g, pale, x + 14, floor - 19, 52, 13); px(g, umber, x + 14, floor - 7, 52, 1);
    px(g, pale, x + 11, floor - 21, 58, 3); px(g, brass, x + 18, floor - 6, 4, 6); px(g, brass, x + 58, floor - 6, 4, 6);
    px(g, brass, x + 62, floor - 32, 2, 11); px(g, brass, x + 57, floor - 32, 6, 2);
    px(g, light, x + 32, floor - 26, 7, 5); px(g, light, x + 36, floor - 29, 4, 3); px(g, brass, x + 40, floor - 28, 2, 1);
  },
  door,
  (g, x, floor) => { // a piano
    const [dark, , pale, umber, wood, brass] = T.sky as readonly string[] as Sky;
    px(g, dark, x + 15, floor - 35, 52, 35); px(g, umber, x + 16, floor - 34, 50, 34); px(g, wood, x + 16, floor - 34, 50, 2);
    px(g, dark, x + 12, floor - 18, 58, 4);
    for (let i = 0; i < 18; i++) px(g, i % 3 === 1 ? dark : pale, x + 13 + i * 3, floor - 18, 2, 3);
    px(g, brass, x + 24, floor - 28, 10, 1); px(g, pale, x + 36, floor - 30, 12, 8);
  },
  (g, x, floor, seed) => { // a picture of the lift, and a plant
    const [dark, , pale, , , brass] = T.sky as readonly string[] as Sky;
    px(g, brass, x + 8, floor - 46, 28, 20); px(g, dark, x + 10, floor - 44, 24, 16);
    dots(g, pale, 0.4, x + 10, floor - 36, 24, 8); px(g, pale, x + 14 + (seed % 3) * 5, floor - 41, 4, 4);
    plant(g, x + 65, floor);
  },
];

function plant(g: G, x: number, floor: number): void {
  const [dark, wall, , umber, wood] = T.sky as readonly string[] as Sky;
  px(g, umber, x - 7, floor - 10, 14, 10); px(g, wood, x - 8, floor - 11, 16, 2);
  for (let i = 0; i < 7; i++) for (let j = 0; j < 14; j++) px(g, i % 2 ? wall : dark, x + (i - 3) * j * 0.36 - 1, floor - 12 - j * (1.5 - Math.abs(i - 3) * 0.2), 2, 2);
}
function door(g: G, x: number, floor: number, seed: number): void {
  const [dark, , , umber, wood, brass, light] = T.sky as readonly string[] as Sky;
  for (const [dx, number] of [[6, seed + 1], [50, seed + 2]] as const) {
    px(g, dark, x + dx - 2, floor - 42, 28, 42); px(g, wood, x + dx, floor - 40, 24, 40);
    px(g, umber, x + dx + 3, floor - 27, 18, 11); px(g, umber, x + dx + 3, floor - 13, 18, 10);
    px(g, brass, x + dx + 19, floor - 20, 2, 3);
    drawText(g, String(100 + number), x + dx + 12, floor - 36, light, 1, 'center');
  }
}
function bed(g: G, x: number, floor: number, seed: number): void {
  const [dark, , pale, , wood, brass, , plum, blue] = T.sky as readonly string[] as Sky;
  px(g, wood, x + 4, floor - 28, 4, 28); px(g, brass, x + 3, floor - 30, 6, 3);
  px(g, wood, x + 74, floor - 18, 4, 18); px(g, brass, x + 73, floor - 20, 6, 3);
  px(g, pale, x + 8, floor - 17, 66, 6); px(g, pale, x + 10, floor - 22, 16, 6);
  px(g, seed % 2 ? plum : blue, x + 26, floor - 19, 48, 11); dots(g, dark, 0.3, x + 26, floor - 13, 48, 5);
  px(g, dark, x + 8, floor - 8, 66, 2);
}

const GHOST = ['..www..', '.wwwww.', '.wkwkw.', '.wwwww.', '.wwwww.', '.w.w.w.'];

/** Lamps, one of them tired. And a guest who never checked out. */
export function scene(g: G, { time, calm }: View): void {
  const [dark, , , , , brass, light, , blue] = T.sky as readonly string[] as Sky;
  const t = calm ? 0 : time;
  FLOORS.forEach((floor, f) => ROOMS[f]!.forEach(([x0, x1], r) => {
    const { x, y } = lamp(x0, x1, floor), off = !calm && f === 1 && r === 3 && noise(Math.floor(t * 9), 4) > 0.6;
    px(g, brass, x - 5, y, 11, 2);
    px(g, brass, x - 3, y - 2, 7, 2);
    px(g, off ? dark : light, x - 3, y + 2, 7, 3);
    if (!off) for (let i = 1; i < 4; i++) dots(g, light, 0.16 - i * 0.03, x - 6 - i * 5, y + 5 + (i - 1) * 8, 13 + i * 10, 8);
  }));
  // the big light in the ballroom: two rings of candles that sway a little
  const mid = BALL.x + BALL.w / 2 + Math.round(Math.sin(t * 0.9) * 1.5), top = BALL.y + 22;
  for (const [y, wide, n] of [[12, 30, 5], [26, 52, 7]] as const) {
    px(g, brass, mid - wide / 2, top + y, wide, 2); px(g, brass, mid - 1, top, 2, y + 6);
    for (let i = 0; i < n; i++) {
      const x = mid - wide / 2 + (i * (wide - 2)) / (n - 1), up = calm || noise(i + y, Math.floor(t * 8)) > 0.25 ? 3 : 2;
      px(g, light, x, top + y - 3 - up, 2, up); px(g, brass, x, top + y - 3, 2, 3); px(g, light, x, top + y + 3 + (i % 2), 1, 2);
    }
  }
  for (let i = 1; i < 5; i++) dots(g, light, 0.12 - i * 0.02, mid - 24 - i * 9, top + 20 + i * 9, 48 + i * 18, 9);
  const walk = wrap(t * 11, 1300), f = Math.floor(walk / 325), x = walk % 325;
  if (x < 84) stamp(g, GHOST, (f % 2 ? 658 : 2) + x, FLOORS[f]! - 36 + Math.sin(t * 3) * 2, { w: blue, k: dark }, 2);
  const bad = calm ? null : trouble(t, 6.5, 0.4, 2);
  if (bad !== null) for (let i = 0; i < 4; i++) slip(g, i % 2 ? 368 : 0, 10 + Math.floor(noise(bad, i) * 280), 272, 3, (noise(bad, i + 5) - 0.5) * 30);
}
