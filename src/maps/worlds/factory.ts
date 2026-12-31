import type { View } from '../../core/types';
import { noise } from '../../design/glitch';
import { T } from '../../design/theme';
import { along, dots, ease, once, paint, px, room, slip, sprite, trouble, wrap, type G } from './paint';

/** T.sky: dark, hall, lighter hall, daylight in the windows, lamp, steam. */
type Sky = [string, string, string, string, string, string];
const GEARS = [{ x: 118, y: 186, r: 50, teeth: 14, back: false }, { x: 178, y: 228, r: 25, teeth: 7, back: true }, { x: 384, y: 92, r: 42, teeth: 12, back: false }, { x: 344, y: 142, r: 25, teeth: 7, back: true }, { x: 512, y: 200, r: 38, teeth: 11, back: true }, { x: -30, y: 92, r: 32, teeth: 9, back: false }];
const LAMPS = [92, 366, 494, -36];

export function backdrop(g: G): void {
  const [dark, hall, lighter, window, lamp] = T.sky as readonly string[] as Sky;
  paint(g, [dark, hall, lighter], (x, y) => 0.7 + 0.5 * ease(260, 40, y) - ((x & 63) < 2 ? 0.5 : 0) + (noise(x >> 3, y >> 2) - 0.5) * 0.12);
  // tall windows with broken panes
  for (const i of along(85)) paint(g, [dark, hall, lighter, window], (x, y) => {
    const cx = 44 + i * 85, dx = Math.abs(x - cx), top = 40 + (dx / 24) ** 2 * 12;
    if (dx > 25 || y < top - 2) return null;
    if (dx > 23 || y < top || (x - cx + 24) % 12 === 0 || (y - 40) % 16 === 0) return 0;
    const pane = noise(Math.floor((x - cx + 24) / 12) + i * 9, (y - 40) >> 4);
    return pane < 0.13 ? 0.3 : 1.7 + 1.1 * ease(150, 30, y) + (pane - 0.5) * 0.7 + ((x + y) % 34 < 5 ? 0.4 : 0);
  }, { x: 18 + i * 85, y: 30, w: 52, h: 116 });
  // girders and pipes
  for (const y of [18, 156]) {
    px(g, dark, room.x, y, room.w, 10);
    px(g, lighter, room.x, y, room.w, 1);
    px(g, lighter, room.x, y + 9, room.w, 1);
    for (const x of along(16).map(i => i * 16)) for (let i = 0; i < 8; i++) { px(g, lighter, x + i, y + 1 + i); px(g, lighter, x + 15 - i, y + 1 + i); }
  }
  for (const [y, h] of [[172, 7], [184, 4]] as const) { px(g, lighter, room.x, y, room.w, h); px(g, window, room.x, y + 1, room.w, 1); px(g, dark, room.x, y + h, room.w, 1); }
  for (const x of [-44, 30, 232, 296, 470, 556]) { px(g, lighter, x, 179, 8, 90); px(g, window, x + 1, 179, 1, 90); px(g, dark, x + 8, 179, 1, 90); px(g, window, x - 2, 196, 12, 4); }
  // machines along the floor
  for (let x = -410, i = -8; x < room.x + room.w; i++) {
    const w = 34 + Math.floor(noise(i, 5) * 34), h = 18 + Math.floor(noise(i, 6) * 28);
    px(g, dark, x, 256 - h, w, h);
    px(g, lighter, x, 256 - h, w, 1);
    for (let j = 0; j < 3; j++) px(g, noise(i, j + 8) > 0.65 ? lamp : window, x + 5 + j * 6, 262 - h, 3, 3);
    dots(g, hall, 0.5, x + 4, 270 - h, w - 8, h - 14);
    x += w + 6;
  }
  for (const x of LAMPS) {
    px(g, dark, x, 28, 1, 34);
    px(g, dark, x - 7, 62, 15, 4);
    px(g, lamp, x - 5, 66, 11, 2);
  }
}

const FRAMES = 6;
/** Turning by one tooth is a full round of frames. */
const gears = once(() => GEARS.map(gear => Array.from({ length: FRAMES }, (_, f) => sprite(gear.r * 2 + 4, gear.r * 2 + 4, g => {
  const [dark, hall, lighter, window] = T.sky as readonly string[] as Sky, c = gear.r + 2;
  paint(g, [dark, hall, lighter, window], (x, y) => {
    const dx = x - c, dy = y - c, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx) - (f / FRAMES) * (Math.PI * 2 / gear.teeth);
    const rim = gear.r - (Math.cos(a * gear.teeth) > 0 ? 0 : 6);
    if (d > rim || d < gear.r * 0.1) return null;
    if (d > rim - 1.5) return 0;
    if (d > gear.r - 14 || d < gear.r * 0.28) return 2.35 - (dx + dy) / gear.r * 0.6;
    return Math.abs(Math.sin(a * (gear.teeth / 2))) < 0.3 ? 1.8 : null;
  }, { x: 0, y: 0, w: c * 2, h: c * 2 });
}))));

const CONE = { w: 96, h: 76 };
/** What a lamp lights up in the dusty air. */
const cone = once(() => sprite(CONE.w, CONE.h, g => paint(g, [null, T.sky[4]!], (x, y) => {
  const half = 6 + y * 0.52, dx = Math.abs(x - CONE.w / 2);
  return dx > half ? 0 : 0.34 * ease(CONE.h, 0, y) * ease(half, half * 0.5, dx);
}, { x: 0, y: 0, ...CONE })));

/** Gears turn, steam rises, and a lamp has a loose contact. */
export function scene(g: G, { time, calm }: View): void {
  const [dark, , , , , steam] = T.sky as readonly string[] as Sky;
  GEARS.forEach((gear, i) => {
    const turn = calm ? 0 : Math.floor(time * 5), f = wrap(gear.back ? -turn : turn, FRAMES);
    g.drawImage(gears()[i]![f]!, gear.x - gear.r - 2, gear.y - gear.r - 2);
  });
  const bad = calm ? null : trouble(time, 5.5, 0.6, 2);
  LAMPS.forEach((x, i) => {
    if (i === 1 && bad !== null && noise(bad, 1) > 0.4) return px(g, dark, x - 5, 66, 11, 2);
    g.drawImage(cone(), x - CONE.w / 2, 68);
  });
  if (calm) return;
  for (const [i, x] of [36, 238, 302, 476].entries()) for (let j = 0; j < 5; j++) {
    const age = wrap(time * 0.5 + i * 0.31 + j / 5, 1), breath = noise(i, Math.floor(time / 3)) > 0.35;
    if (breath) dots(g, steam, 0.4 * (1 - age), x - 3 - age * 9 + Math.sin(age * 5 + i) * 5, 194 - age * 58, 6 + age * 18, 5 + age * 9);
  }
  if (bad !== null) for (let i = 0; i < 4; i++) slip(g, 340, 50 + Math.floor(noise(bad, i) * 84), 90, 3, (noise(bad, i + 4) - 0.5) * 24);
}
