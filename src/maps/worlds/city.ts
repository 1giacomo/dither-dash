import type { View } from '../../core/types';
import { noise } from '../../design/glitch';
import { drawText } from '../../design/text';
import { T } from '../../design/theme';
import { dots, ease, once, paint, px, slip, sprite, trouble, wrap, type G } from './paint';

/** T.sky: night, indigo, purple, haze, neon pink, lit windows, dull teal, moon. */
type Sky = [string, string, string, string, string, string, string, string];
const BOARD = { x: 272, y: 88, w: 112, h: 40 }, HOTEL = { x: 452, y: 84 };

/** One row of houses. `lit` is the share of windows somebody is still awake behind. */
function houses(g: G, seed: number, wall: string, edge: string, window: string, low: number, high: number, lit: number): void {
  for (let x = -10, i = 0; x < 512; i++) {
    const w = 26 + Math.floor(noise(i, seed) * 34), top = Math.round(high + noise(i, seed + 1) * (low - high));
    px(g, wall, x, top, w, 288 - top);
    px(g, edge, x, top, w, 1);
    px(g, edge, x, top, 1, 288 - top);
    if (noise(i, seed + 2) > 0.55) { px(g, wall, x + 6, top - 9, 10, 9); px(g, edge, x + 6, top - 9, 10, 1); } // water tank
    else if (noise(i, seed + 2) < 0.3) px(g, wall, x + w / 2, top - 16, 1, 16);
    for (let wy = top + 6; wy < 280; wy += 8) for (let wx = x + 5; wx < x + w - 5; wx += 6) {
      if (noise(wx + seed, wy) < lit) px(g, window, wx, wy, 3, 4);
    }
    x += w + (noise(i, seed + 3) > 0.7 ? 5 : 0);
  }
}

export function backdrop(g: G): void {
  const [night, indigo, purple, haze, pink, amber, teal, moon] = T.sky as readonly string[] as Sky;
  paint(g, [night, indigo, purple, haze], (x, y) => 3 * ease(-40, 236, y) + (noise(x, y) < 0.0016 * ease(130, 20, y) ? 2 : 0));
  paint(g, [null, haze, moon], (x, y) => { // the moon, with a few dark seas
    const d = Math.hypot(x - 124, y - 58);
    if (d > 24) return 0.5 * ease(80, 24, d);
    return 2 - 0.75 * Math.max(ease(9, 5, Math.hypot(x - 117, y - 52)), ease(7, 3, Math.hypot(x - 133, y - 64)), ease(5, 2, Math.hypot(x - 121, y - 70)));
  });
  houses(g, 20, purple, haze, haze, 176, 116, 0.35);
  houses(g, 41, indigo, purple, amber, 218, 150, 0.16);
  // the house that carries the billboard
  px(g, night, 262, 142, 132, 146);
  px(g, purple, 262, 142, 132, 1);
  for (let y = 150; y < 284; y += 9) for (let x = 268; x < 388; x += 8) if (noise(x, y) < 0.2) px(g, noise(y, x) > 0.7 ? teal : amber, x, y, 4, 5);
  for (const x of [284, 326, 368]) px(g, purple, x, 128, 3, 14);
  px(g, purple, BOARD.x - 2, BOARD.y - 2, BOARD.w + 4, BOARD.h + 4);
  px(g, night, BOARD.x, BOARD.y, BOARD.w, BOARD.h);
  houses(g, 63, night, purple, amber, 262, 214, 0.1);
  px(g, night, HOTEL.x - 3, HOTEL.y - 4, 17, 67);
  px(g, teal, HOTEL.x - 3, HOTEL.y - 4, 17, 1);
  px(g, teal, HOTEL.x - 3, HOTEL.y + 62, 17, 1);
  for (let i = 0; i < 5; i++) dots(g, pink, 0.2 - i * 0.04, 262, 143 + i * 8, 132, 8); // its light on the wall
}

const blimp = once(() => sprite(74, 30, g => {
  const [, indigo, purple, haze, , amber] = T.sky as readonly string[] as Sky;
  paint(g, [haze, purple, indigo], (x, y) => {
    const d = ((x - 36) / 34) ** 2 + ((y - 11) / 10) ** 2;
    return d < 1 ? (y - 3) / 9 : null;
  }, { x: 0, y: 0, w: 74, h: 24 });
  px(g, purple, 64, 3, 8, 16);
  px(g, indigo, 28, 21, 18, 5);
  for (let i = 0; i < 4; i++) px(g, amber, 30 + i * 4, 22, 2, 2);
}));

/** Neon that needs repair, people switching their lights, and a blimp. */
export function scene(g: G, { time, calm }: View): void {
  const [night, , purple, , pink, amber, teal, moon] = T.sky as readonly string[] as Sky;
  const b = blimp(), bx = Math.round(wrap((calm ? 0 : time * 6) + 250, 620) - 80);
  g.drawImage(b, bx, 26);
  if (calm || Math.floor(time * 1.5) % 2) px(g, moon, bx + 36, 27, 2, 1);

  const bad = calm ? null : trouble(time, 4.2, 0.6, 1.5);
  [...'DASH'].forEach((letter, i) => {
    const on = bad === null || noise(bad, i) > 0.45;
    drawText(g, letter, BOARD.x + 15 + i * 22, BOARD.y + 6, on ? pink : purple, 5);
  });
  px(g, bad !== null && noise(bad, 9) > 0.5 ? purple : teal, BOARD.x + 8, BOARD.y + 35, BOARD.w - 16, 2);
  [...'HOTEL'].forEach((letter, i) => {
    const dead = i === 2 && !calm && noise(Math.floor(time * 9), 3) > 0.35;
    drawText(g, letter, HOTEL.x + 3, HOTEL.y + i * 12, dead ? purple : teal, 2);
  });
  if (bad !== null) for (let i = 0; i < 3; i++) slip(g, BOARD.x - 8, BOARD.y + Math.floor(noise(bad, i + 3) * 36), BOARD.w + 16, 3, (noise(bad, i + 6) - 0.5) * 26);
  for (let i = 0; i < 7; i++) {
    const beat = calm ? 0 : Math.floor(time / (4 + i) + i * 0.4);
    px(g, noise(i, beat) > 0.5 ? amber : night, 268 + Math.floor(noise(i, 30) * 15) * 8, 150 + Math.floor(noise(i, 31) * 9) * 9, 4, 5);
  }
}
