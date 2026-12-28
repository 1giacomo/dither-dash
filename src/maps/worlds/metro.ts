import type { View } from '../../core/types';
import { noise } from '../../design/glitch';
import { drawText, textWidth } from '../../design/text';
import { T } from '../../design/theme';
import { dots, ease, once, paint, px, slip, sprite, trouble, type G } from './paint';

/** T.sky: tunnel, dark tiles, tiles, frames, steel, lamplight, station green, route orange. */
const LAMPS = [54, 150, 246, 342, 438];
/** The bottom corridor: the tunnel the train runs through. */
const TUNNEL = { top: 178, rail: 250 };

export function backdrop(g: G): void {
  const [black, dim, tile, frame, steel, lamp, green, orange] = T.sky as readonly string[] as [string, string, string, string, string, string, string, string];
  px(g, black, 0, 0, 512, 288);
  // tiled walls, brighter under the lamps
  paint(g, [black, dim, tile, frame], (x, y) => {
    const floor = y < 72 ? 16 : 82, row = Math.floor(y / 8), ix = (x + (row & 1) * 8) % 16;
    const light = Math.max(...LAMPS.map(l => ease(76, 0, Math.hypot(x - l, (y - floor) * 1.25))));
    const joint = y % 8 === 7 || ix === 15;
    return (joint ? 0.55 : 1.05) + light * 0.75 + (noise((x + (row & 1) * 8) >> 4, row) - 0.5) * 0.22;
  }, { x: 0, y: 0, w: 512, h: 178 });
  for (const y of [58, 140]) { px(g, green, 0, y, 512, 5); dots(g, black, 0.35, 0, y, 512, 5); px(g, black, 0, y + 5, 512, 1); }
  for (const x of LAMPS) for (const y of [17, 81]) { px(g, frame, x - 15, y, 30, 2); px(g, lamp, x - 13, y + 2, 26, 2); }

  // what hangs on the walls
  sign(g, 256, 99, 'Dither street', 2, green, lamp, frame);
  sign(g, 390, 33, 'Way out >', 1, black, T.sky[5], frame);
  sign(g, 116, 33, '< Line 3', 1, black, lamp, frame);
  map(g, 40, 98, [orange, green, steel], lamp, frame, black);
  poster(g, 438, 94, orange, lamp, dim, frame);
  poster(g, 150, 94, green, lamp, black, frame);
  clock(g, 306, 34, lamp, black, frame);

  // the tunnel: arches, cables, rails
  paint(g, [black, dim, tile], (x, y) => {
    const arch = Math.abs(((x + 24) % 96) - 48) / 48, roof = TUNNEL.top + 6 + arch ** 4 * 34;
    if (y < roof) return 1.1;
    return y < roof + 2 ? 1.9 : 0.12 + 0.35 * ease(256, 200, y) * (Math.floor(y / 6) % 4 === 0 ? 1 : 0.35);
  }, { x: 0, y: TUNNEL.top, w: 512, h: 78 });
  for (const y of [198, 202, 209]) for (let x = 0; x < 512; x++) if (x % 32 !== 5) px(g, tile, x, y + Math.round(Math.sin(((x % 96) / 96) * Math.PI) * 4), 1, 1);
  px(g, frame, 0, TUNNEL.rail, 512, 2);
  px(g, black, 0, TUNNEL.rail + 2, 512, 6);
  for (let x = 3; x < 512; x += 12) px(g, tile, x, TUNNEL.rail + 3, 6, 2);
  columns(g);
}

function columns(g: G): void {
  const [, dim, tile, frame] = T.sky as readonly string[];
  for (let x = 20; x < 512; x += 96) {
    px(g, tile!, x, 176, 9, 82);
    px(g, frame!, x + 1, 176, 2, 82);
    px(g, dim!, x + 7, 176, 2, 82);
    px(g, frame!, x - 2, 176, 13, 4);
  }
}
function sign(g: G, x: number, y: number, text: string, scale: number, back: string, ink: string, frame: string): void {
  const w = textWidth(text, scale) + 10, h = 5 * scale + 8, left = Math.round(x - w / 2);
  px(g, frame, left - 1, y - 1, w + 2, h + 2);
  px(g, back, left, y, w, h);
  drawText(g, text, x, y + 4, ink, scale, 'center');
}
function map(g: G, x: number, y: number, lines: string[], paper: string, frame: string, ink: string): void {
  px(g, frame, x - 1, y - 1, 48, 34);
  px(g, ink, x, y, 46, 32);
  lines.forEach((color, i) => {
    px(g, color, x + 4, y + 7 + i * 8, 20, 1);
    for (let j = 0; j < 6; j++) px(g, color, x + 24 + j, y + 7 + i * 8 + (i === 1 ? 0 : i ? -j : j), 1, 2);
    px(g, color, x + 30, y + 7 + i * 8 + (i === 1 ? 0 : i ? -5 : 5), 12, 1);
    for (const stop of [6, 15, 33, 40]) px(g, paper, x + stop, y + 6 + i * 8 + (stop < 30 || i === 1 ? 0 : i ? -5 : 5), 2, 2);
  });
}
function poster(g: G, x: number, y: number, back: string, sun: string, ink: string, frame: string): void {
  px(g, frame, x - 1, y - 1, 30, 40);
  px(g, ink, x, y, 28, 38);
  dots(g, back, 0.75, x + 1, y + 1, 26, 36);
  for (let i = -7; i <= 7; i++) if (i < 1 || i % 3) px(g, sun, x + 14 - Math.sqrt(56 - i * i), y + 15 + i, Math.sqrt(56 - i * i) * 2, 1);
  px(g, ink, x + 1, y + 25, 26, 12);
  px(g, sun, x + 5, y + 29, 18, 1);
  px(g, sun, x + 8, y + 32, 12, 1);
}
function clock(g: G, x: number, y: number, face: string, ink: string, frame: string): void {
  for (let i = -8; i <= 8; i++) { const w = Math.round(Math.sqrt(68 - i * i)); px(g, frame, x - w, y + i, w * 2 + 1, 1); }
  for (let i = -6; i <= 6; i++) { const w = Math.round(Math.sqrt(38 - i * i)); px(g, face, x - w, y + i, w * 2 + 1, 1); }
  px(g, ink, x, y - 4, 1, 5);
  px(g, ink, x, y, 4, 1);
}

const CAR = 150;
/** One car, in the same dim light as the walls: it is far behind the platforms. */
const car = once(() => sprite(CAR, 64, g => {
  const [black, dim, tile, frame, steel, lamp, , orange] = T.sky as readonly string[] as [string, string, string, string, string, string, string, string];
  px(g, frame, 1, 2, CAR - 2, 54);
  dots(g, steel, 0.55, 1, 4, CAR - 2, 26);
  px(g, steel, 3, 1, CAR - 6, 2);
  px(g, orange, 1, 38, CAR - 2, 5);
  dots(g, dim, 0.4, 1, 43, CAR - 2, 13);
  for (const x of [8, 32, 72, 118]) {
    px(g, black, x - 1, 11, 22, 19);
    px(g, lamp, x, 12, 20, 17);
    dots(g, orange, 0.18, x, 12, 20, 17);
    const who = noise(x, 4); // somebody on the way home
    if (who > 0.3) { px(g, tile, x + 4 + who * 8, 18, 5, 5); px(g, tile, x + 2 + who * 8, 23, 9, 6); }
  }
  for (const x of [54, 100]) { px(g, black, x - 1, 9, 16, 45); px(g, frame, x, 10, 14, 43); px(g, lamp, x + 2, 13, 4, 14); px(g, lamp, x + 8, 13, 4, 14); px(g, black, x + 7, 10, 1, 43); }
  px(g, black, 4, 56, CAR - 8, 4);
  for (const x of [14, 26, CAR - 34, CAR - 22]) px(g, tile, x, 57, 8, 6);
  px(g, black, 0, 6, 1, 50);
}));

const BEAMS = 8;
/** Its headlight in the dusty tunnel, reaching further in each frame. */
const beams = once(() => Array.from({ length: BEAMS }, (_, f) => sprite(400, 78, g =>
  paint(g, [null, T.sky[5]!], (x, y) => {
    const reach = 90 + f * 42, half = 9 + x * 0.09, off = Math.abs(y - 40);
    return (0.12 + f * 0.05) * ease(reach, 0, x) * ease(half, half * 0.3, off);
  }, { x: 0, y: 0, w: 400, h: 78 }))));

/** The last train. It doesn't stop, and the picture hardly survives it. */
export function scene(g: G, { time, calm }: View): void {
  const y = 187, every = 11, dark = T.sky[0];
  if (calm) { // it waits at the platform
    for (let i = 0; i < 4; i++) g.drawImage(car(), -30 + i * CAR, y);
    columns(g);
    return;
  }
  const at = time % every, PASS = 2.4;
  if (at > every - 0.9) { // its light comes first
    g.drawImage(beams()[Math.floor(ease(every - 0.9, every, at) * (BEAMS - 0.01))]!, 0, 178);
    columns(g);
  }
  if (at < PASS) {
    const x = -CAR * 5 + (at / PASS) * (512 + CAR * 5);
    for (let i = 0; i < 5; i++) g.drawImage(car(), Math.round(x + i * CAR), y + (Math.floor(time * 20 + i) % 3 ? 0 : 1));
    columns(g);
    const t = Math.floor(time * 20);
    for (let i = 0; i < 7; i++) slip(g, 0, 178 + Math.floor(noise(t, i) * 74), 512, 1 + Math.floor(noise(t, i + 9) * 5), (noise(t, i + 20) - 0.5) * 44);
  }
  // one lamp has had it
  const t = trouble(time, 5, 0.7, 2);
  if (t !== null && noise(t, 1) > 0.4) {
    px(g, dark, LAMPS[3]! - 13, 83, 26, 2);
    for (let i = 0; i < 5; i++) dots(g, dark, 0.5 - i * 0.09, LAMPS[3]! - 16 - i * 7, 85 + i * 8, 32 + i * 14, 8);
  }
}
