import type { View } from '../../core/types';
import { noise } from '../../design/glitch';
import { T } from '../../design/theme';
import { clamp, dots, ease, paint, pass, px, room, slip, stamp, trouble, wrap, type G } from './paint';

/** T.sky: blue, pale blue, cream, ochre, terracotta, shutter green, dark green, brick, white. */
type Sky = [string, string, string, string, string, string, string, string, string];

/** Top of the floors, and the two houses with the yard in between. */
const FLOORS = [48, 112, 176, 240, 304, 368], HOUSES = [{ x0: 0, x1: 256, color: 4 }, { x0: 512, x1: 768, color: 3 }] as const;
const YARD = { x0: 256, x1: 512 }, ROOF = 92;

export function backdrop(g: G): void {
  const [blue, pale, cream, ochre, terra, , pine, brick, white] = T.sky as readonly string[] as Sky;
  // noon, and the sky gets paler towards the roofs
  paint(g, [blue, pale, cream], (x, y) => clamp(0.15 + (y + 20) / 90 + Math.sin(x / 46) * 0.06, 0, 2));
  // the house at the back of the yard, in the sun above and in the shade below
  paint(g, [brick, terra, ochre, cream], (x, y) => {
    const sun = 2.5 - ease(ROOF, 330, y) * 1.9 - ease(60, 0, Math.min(x - YARD.x0, YARD.x1 - x)) * 0.5;
    return sun + (noise(x >> 2, y >> 1) < 0.05 ? -0.35 : 0);
  }, { x: YARD.x0, y: ROOF, w: YARD.x1 - YARD.x0, h: Math.max(1, room.y + room.h - ROOF) });
  tiles(g, YARD.x0 - 4, ROOF - 10, YARD.x1 - YARD.x0 + 8);
  px(g, brick, 322, ROOF - 34, 14, 26); px(g, terra, 322, ROOF - 34, 4, 26); px(g, pine, 319, ROOF - 37, 20, 3);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) window(g, 276 + c * 58, ROOF + 18 + r * 62, noise(r, c + 3) > 0.35, r * 4 + c);
  arch(g, 384, 368);
  // the galleries: a wall in the shade of the floor above, doors, shutters, pots
  for (const { x0, x1, color } of HOUSES) FLOORS.forEach((floor, f) => {
    const top = floor - 64, wall = T.sky[color]!;
    if (f === 0) { tiles(g, x0 - 2, top - 2, x1 - x0 + 4); }
    paint(g, [pine, brick, wall, cream], (x, y) => {
      const shade = ease(0, 46, y - top), yard = ease(150, 0, color === 4 ? x1 - x : x - x0);
      return 0.75 + shade * 0.75 + yard * 0.45 + (noise(x >> 3, y >> 2) < 0.06 ? -0.3 : 0);
    }, { x: x0, y: top + (f ? 2 : 8), w: x1 - x0, h: f ? 62 : 56 });
    for (let i = 0; i < 4; i++) {
      const x = x0 + 12 + i * 64, what = Math.floor(noise(f * 7 + i, color) * 3);
      if (what === 0) door(g, x, floor); else window(g, x + 4, floor - 46, what === 1, f * 5 + i + color, true);
      pot(g, x + 42, floor, f * 9 + i + color);
    }
    // the railing one leans on behind everybody
    px(g, pine, x0, floor - 17, x1 - x0, 1);
    for (let x = x0 + 3; x < x1; x += 7) px(g, pine, x, floor - 16, 1, 16);
  });
  // whatever is below the yard: cobbles
  if (room.y + room.h > 384) paint(g, [pine, brick, terra], (x, y) => 0.4 + (wrap(x + ((y >> 3) & 1) * 6, 12) < 10 && (y & 7) < 6 ? 0.7 : 0), { x: room.x, y: 384, w: room.w, h: room.y + room.h - 384 });
  for (const x of [YARD.x0 - 3, YARD.x1]) { px(g, white, x, 0, 3, 368); dots(g, ochre, 0.5, x, 0, 3, 368); px(g, brick, x + (x < 300 ? 3 : -1), 0, 1, 368); }
}

/** A roof edge of round tiles. */
function tiles(g: G, x: number, y: number, w: number): void {
  const [, , , ochre, terra, , pine, brick] = T.sky as readonly string[] as Sky;
  px(g, brick, x, y, w, 9); px(g, pine, x, y + 9, w, 2);
  for (let i = 0; i < w - 5; i += 8) { px(g, terra, x + i, y, 6, 7); px(g, ochre, x + i + 1, y, 2, 6); px(g, pine, x + i + 1, y + 6, 4, 2); }
}
/** Green shutters, open or closed against the sun. On the galleries they are in the shade: what one can stand on is brighter. */
function window(g: G, x: number, y: number, open: boolean, seed: number, shade = false): void {
  const [, pale, sand, ochre, , green, pine, , bright] = T.sky as readonly string[] as Sky, [cream, white] = shade ? [ochre, ochre] : [sand, bright];
  px(g, white, x + 5, y - 2, 22, 32); px(g, pine, x + 7, y, 18, 28);
  if (open) {
    dots(g, pale, 0.25, x + 8, y + 1, 16, 12); px(g, cream, x + 15, y, 2, 28); px(g, cream, x + 7, y + 12, 18, 1);
    if (seed % 3 === 0) { px(g, white, x + 8, y + 1, 5, 24); dots(g, cream, 0.5, x + 11, y + 1, 2, 24); }
  }
  for (const at of open ? [x - 4, x + 27] : [x + 7, x + 16]) {
    px(g, pine, at, y - 1, 9, 30); px(g, green, at + 1, y, 7, 28);
    for (let i = 2; i < 27; i += 3) px(g, pine, at + 2, y + i, 5, 1);
  }
  px(g, white, x + 2, y + 30, 28, 2); dots(g, pine, 0.4, x + 3, y + 32, 26, 2);
}
function door(g: G, x: number, floor: number): void {
  const [, , , ochre, , green, pine] = T.sky as readonly string[] as Sky;
  px(g, ochre, x + 4, floor - 46, 28, 46); px(g, pine, x + 6, floor - 44, 24, 44); px(g, green, x + 7, floor - 34, 22, 34);
  dots(g, ochre, 0.6, x + 8, floor - 42, 20, 6); px(g, pine, x + 17, floor - 44, 2, 44);
  for (const at of [x + 9, x + 20]) { px(g, pine, at, floor - 30, 7, 11); px(g, pine, at, floor - 15, 7, 10); }
  px(g, ochre, x + 15, floor - 18, 2, 2);
}
const LEAVES = ['#7fb069', '#4f8f5a'] as const, BLOOMS = ['#e0523e', '#f0b541', '#d98aa8'] as const;
function pot(g: G, x: number, floor: number, seed: number): void {
  const [, , , , terra, , pine, brick] = T.sky as readonly string[] as Sky;
  if (seed % 3 === 1) return;
  px(g, brick, x, floor - 9, 12, 9); px(g, terra, x, floor - 9, 8, 9); px(g, brick, x - 1, floor - 10, 14, 2);
  for (let i = 0; i < 16; i++) px(g, i % 3 ? LEAVES[i % 2]! : pine, x - 2 + noise(i, seed) * 14, floor - 21 + noise(seed, i) * 10, 3, 3);
  for (let i = 0; i < 4; i++) px(g, BLOOMS[seed % 3]!, x + noise(i, seed + 9) * 11, floor - 21 + noise(seed + 9, i) * 7, 2, 2);
}
/** The way out to the street. */
function arch(g: G, x: number, floor: number): void {
  const [blue, pale, cream, , terra, , pine, brick, white] = T.sky as readonly string[] as Sky;
  for (let y = 0; y < 58; y++) {
    const half = y < 24 ? Math.sqrt(1 - ((24 - y) / 24) ** 2) * 26 : 26;
    px(g, white, x - half - 3, floor - 58 + y, half * 2 + 6, 1);
    px(g, y < 30 ? pale : cream, x - half, floor - 58 + y, half * 2, 1);
    px(g, pine, x - half, floor - 58 + y, Math.min(7, half), 1);
  }
  dots(g, blue, 0.4, x - 18, floor - 52, 40, 20);
  px(g, terra, x - 2, floor - 30, 22, 30); px(g, brick, x + 12, floor - 30, 8, 30); px(g, pine, x + 2, floor - 24, 4, 6); px(g, pine, x + 2, floor - 11, 5, 11);
}

const CAT = ['k.k......k', 'kkk.....k.', 'kykkkkkkk.', 'kkkkkkkkk.', '..k.k.k.k.'];
const PIGEON = [['ww....ww', '.wwwwww.', '...ww...'], ['........', '..wwww..', 'ww.ww.ww']] as const;

/** Pigeons over the yard, a cat on its round, and dust in the sun. */
export function scene(g: G, { time, calm }: View): void {
  const [, , cream, , , , pine, , white] = T.sky as readonly string[] as Sky, t = calm ? 0 : time;
  for (let i = 0; i < 4; i++) {
    const x = pass(noise(i, 31) * 900 + t * (26 + i * 5), 30), y = 20 + i * 15 + Math.sin(t * 1.3 + i * 2) * 7;
    stamp(g, PIGEON[calm ? 0 : Math.floor(t * 7 + i) % 2]!, x, y, { w: white });
  }
  for (let i = 0; i < 16; i++) {
    const x = YARD.x0 + wrap(noise(i, 7) * 256 + t * 5, 256), y = 110 + noise(i, 8) * 230 + Math.sin(t * 0.8 + i * 1.7) * 9;
    px(g, cream, x, y, 1, 1);
  }
  const way = wrap(t * 14, 720), house = HOUSES[way < 360 ? 0 : 1], x = way % 360;
  if (x < 246) stamp(g, CAT.map(r => [...r].reverse().join('')), house.x0 + x, FLOORS[way < 360 ? 2 : 4]! - 10, { k: pine, y: cream }, 2);
  const bad = calm ? null : trouble(t, 7.5, 0.35, 3);
  if (bad !== null) for (let i = 0; i < 4; i++) slip(g, YARD.x0, 100 + Math.floor(noise(bad, i) * 240), 256, 3, (noise(bad, i + 5) - 0.5) * 26);
}
