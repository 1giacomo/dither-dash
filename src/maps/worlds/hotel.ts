import type { View } from '../../core/types';
import { noise } from '../../design/glitch';
import { drawText } from '../../design/text';
import { T } from '../../design/theme';
import { along, dots, ease, paint, px, room, slip, stamp, trouble, wrap, type G } from './paint';

/** T.sky: dark green, wallpaper, pale wallpaper, dark wood, wood, brass, lamplight, plum, dusty blue. */
type Sky = [string, string, string, string, string, string, string, string, string];

/** Top of the floors, and where the rooms begin and end. The shaft is in between. */
const FLOORS = [48, 112, 176, 240, 304], WIDE = 136, SHAFT = { x: 272, w: 96 };
/** Two rooms on each side of it. The house goes on next door. */
const rooms = () => [-2, -1, 0, 1, 2, 3, 4, 5].map(r => ({ r: r & 3, x0: r * WIDE + (r > 1 ? SHAFT.w : 0) }))
  .filter(({ x0 }) => x0 + WIDE > room.x && x0 < room.x + room.w).map(({ r, x0 }) => ({ r, x0, x1: x0 + WIDE }));
/** Lamps hang from the ceiling, one per room. */
const lamp = (x0: number, x1: number, floor: number) => ({ x: Math.round((x0 + x1) / 2 + (noise(x0, floor) - 0.5) * 30), y: floor - 58 });

export function backdrop(g: G): void {
  const [dark, wall, pale, umber, wood, , , plum, blue] = T.sky as readonly string[] as Sky;
  px(g, dark, room.x, room.y, room.w, room.h);
  FLOORS.forEach((floor, f) => rooms().forEach(({ x0, x1, r }) => {
    const top = floor - 64, paper = [wall, plum, blue, umber][(f * 3 + r) % 4]!, l = lamp(x0, x1, floor);
    // wallpaper in the light of a lamp, a different one in every room
    paint(g, [dark, paper, pale], (x, y) => {
      const lit = 1.05 * ease(74, 12, Math.hypot(x - l.x, (y - l.y - 12) * 1.15));
      const print = (f + r) % 2 ? wrap(x, 12) < 2 : wrap(x, 12) + wrap(y, 12) === 11 || wrap(x, 12) === wrap(y, 12);
      return 0.5 + lit * 0.9 + (print ? 0.25 : 0);
    }, { x: x0, y: top + 6, w: x1 - x0, h: 58 });
    px(g, umber, x0, floor - 13, x1 - x0, 13); // panels
    for (let x = x0 + 4; x < x1 - 8; x += 14) { px(g, dark, x, floor - 10, 10, 8); px(g, wood, x, floor - 10, 10, 1); }
    px(g, wood, x0, floor - 14, x1 - x0, 1);
    px(g, dark, x0, top, x1 - x0, 6);
    px(g, umber, x1 - 3, top, 3, 64);
    px(g, dark, l.x, top + 6, 1, l.y - top - 6);
    FURNITURE[(f * 4 + r * 5) % FURNITURE.length]!(g, x0 + 26, floor, f * 10 + r);
  }));
  for (const i of along(32)) px(g, umber, i * 32, room.y, 3, Math.max(0, -20 - room.y)); // the attic
  px(g, umber, room.x, -20, room.w, 4);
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
  (g, x, floor, seed) => { // a picture of the lift, a plant, and a chair
    const [dark, wall, pale, umber, wood, brass] = T.sky as readonly string[] as Sky;
    px(g, brass, x + 8, floor - 46, 28, 20); px(g, dark, x + 10, floor - 44, 24, 16);
    dots(g, pale, 0.4, x + 10, floor - 36, 24, 8); px(g, pale, x + 14 + (seed % 3) * 5, floor - 41, 4, 4);
    px(g, umber, x + 58, floor - 10, 14, 10); px(g, wood, x + 57, floor - 11, 16, 2);
    for (let i = 0; i < 7; i++) for (let j = 0; j < 14; j++) px(g, i % 2 ? wall : dark, x + 64 + (i - 3) * j * 0.36, floor - 12 - j * (1.5 - Math.abs(i - 3) * 0.2), 2, 2);
  },
];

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
  FLOORS.forEach((floor, f) => rooms().forEach(({ x0, x1, r }) => {
    const { x, y } = lamp(x0, x1, floor), off = !calm && f === 1 && r === 2 && noise(Math.floor(t * 9), 4) > 0.6;
    px(g, brass, x - 5, y, 11, 2);
    px(g, brass, x - 3, y - 2, 7, 2);
    px(g, off ? dark : light, x - 3, y + 2, 7, 3);
    if (!off) for (let i = 1; i < 4; i++) dots(g, light, 0.16 - i * 0.03, x - 6 - i * 5, y + 5 + (i - 1) * 8, 13 + i * 10, 8);
  }));
  const walk = wrap(t * 11, 1625), f = Math.floor(walk / 325), x = walk % 325;
  if (x < 116) stamp(g, GHOST, (f % 2 ? 372 : 4) + x, FLOORS[f]! - 36 + Math.sin(t * 3) * 2, { w: blue, k: dark }, 2);
  const bad = calm ? null : trouble(t, 6.5, 0.4, 2);
  if (bad !== null) for (let i = 0; i < 4; i++) slip(g, i % 2 ? 368 : 0, 10 + Math.floor(noise(bad, i) * 280), 272, 3, (noise(bad, i + 5) - 0.5) * 30);
}
