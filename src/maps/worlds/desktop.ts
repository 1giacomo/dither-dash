import type { View } from '../../core/types';
import { noise } from '../../design/glitch';
import { drawText } from '../../design/text';
import { T } from '../../design/theme';
import { along, dots, ease, paint, px, room, slip, stamp, trouble, wrap, type G } from './paint';

/** T.sky: deep teal, teal, pale teal, ink, title blue, grey, white, folder yellow. */
type Sky = [string, string, string, string, string, string, string, string];

const PICTURES = {
  folder: ['............', '.yyyy.......', 'yyyyyyyyyyyy', 'ywwwwwwwwwwy', 'yyyyyyyyyyyy', 'yyyyyyyyyyyy', 'yyyyyyyyyyyy', 'yyyyyyyyyyyy', 'kkkkkkkkkkkk'],
  bin: ['...kkkkkk...', '.gggggggggg.', '..gkgkgkgg..', '..gkgkgkgg..', '..gkgkgkgg..', '..gkgkgkgg..', '..gkgkgkgg..', '...gggggg...', '...kkkkkk...'],
  screen: ['gggggggggggg', 'gbbbbbbbbbbg', 'gbwwbbbbbbbg', 'gbwbbbbbbbbg', 'gbbbbbbbbbbg', 'gggggggggggg', '....kkkk....', '..gggggggg..', '..kkkkkkkk..'],
} as const;
/** Each of them hangs below a ledge of the map. */
const ICONS = [
  { x: -16, y: 160, what: 'screen', name: 'MY PC' },
  { x: 80, y: 208, what: 'bin', name: 'TRASH' },
  { x: 112, y: 96, what: 'folder', name: 'LEVELS' },
  { x: 240, y: 48, what: 'folder', name: 'NOTES' },
] as const;

export function backdrop(g: G): void {
  const [deep, teal, pale, ink, blue, grey, white, yellow] = T.sky as readonly string[] as Sky;
  paint(g, [deep, teal, pale], (x, y) => 0.35 + 1.1 * ease(330, 40, Math.hypot(x - 190, (y - 70) * 1.3)) - (y % 4 === 0 ? 0.12 : 0));
  // the wallpaper: big soft tiles
  for (let r = Math.floor(room.y / 64); r * 64 < room.y + room.h; r++) for (const i of along(64)) dots(g, deep, 0.12, i * 64 + (r & 1 ? 0 : 32), r * 64, 32, 32);
  for (const { x, y, what, name } of ICONS) {
    stamp(g, PICTURES[what], x + 4, y + 8, { y: yellow, w: white, k: ink, g: grey, b: blue }, 2);
    px(g, deep, x + 16 - name.length * 2 - 2, y + 29, name.length * 4 + 3, 8);
    drawText(g, name, x + 16, y + 30, white, 1, 'center');
  }
  // a program that has been busy for a long time
  frame(g, 286, 24, 118, 46);
  drawText(g, 'NOT RESPONDING', 291, 28, grey);
  drawText(g, 'PLEASE WAIT', 345, 40, ink, 1, 'center');
  px(g, ink, 296, 52, 98, 9);
  px(g, white, 297, 53, 96, 7);
  for (let i = 0; i < 15; i++) px(g, blue, 299 + i * 6, 54, 4, 5);
}

/** Dull, and without a bright edge: nobody can stand on it. */
function frame(g: G, x: number, y: number, w: number, h: number): void {
  const [deep, , pale, ink, , grey] = T.sky as readonly string[] as Sky;
  px(g, ink, x - 1, y - 1, w + 2, h + 2);
  px(g, pale, x, y, w, h);
  dots(g, grey, 0.5, x, y, w, h);
  px(g, deep, x + 2, y + 2, w - 4, 10);
}

/** The clock stands still, the bar never fills, and now and then the picture tears. */
export function scene(g: G, { time, calm }: View): void {
  const [deep, , , ink, blue, grey, white] = T.sky as readonly string[] as Sky;
  const t = calm ? 0 : time;
  if (calm || t % 1 < 0.6) px(g, blue, 299 + 15 * 6, 54, 4, 5);
  // it dragged a small window along the top until it gave up. Everything it left there is flat
  const steps = Math.floor(wrap(t * 5, 40));
  for (let i = 0; i <= Math.min(12, steps); i++) {
    const x = 54 + i * 9, y = -4 + i * 3;
    px(g, ink, x - 1, y - 1, 48, 30);
    px(g, grey, x, y, 46, 28);
    dots(g, deep, 0.45, x, y, 46, 28);
    px(g, deep, x + 2, y + 2, 42, 6);
  }
  drawText(g, '12 31', 552, -20, white, 1, 'center');
  if (calm) return;
  const bad = trouble(t, 5.5, 0.45, 2);
  if (bad === null) return;
  for (let i = 0; i < 6; i++) slip(g, room.x, room.y + Math.floor(noise(bad, i) * room.h), room.w, 2 + Math.floor(noise(bad, i + 7) * 9), (noise(bad, i + 14) - 0.5) * 70);
  for (let i = 0; i < 8; i++) px(g, [blue, white, ink][i % 3]!, room.x + noise(bad, i + 20) * room.w, room.y + noise(bad, i + 30) * room.h, 8 + noise(bad, i + 40) * 28, 3);
}
