import type { View } from '../../core/types';
import { noise } from '../../design/glitch';
import { T } from '../../design/theme';
import { band, dots, down, ease, paint, pass, px, room, slip, soft, stamp, trouble, type G } from './paint';

/** T.sky: high sky, low sky, haze, sand in the sun, sand in the shade, dark details, sun. */
const FAR = [
  { x: 486, top: 156, half: 72, base: 227, haze: 0.55 },
  { x: -72, top: 164, half: 66, base: 227, haze: 0.55 },
  { x: 268, top: 132, half: 84, base: 226, haze: 0.45 },
  { x: 44, top: 126, half: 96, base: 228, haze: 0.3 },
  { x: 156, top: 74, half: 150, base: 234, haze: 0 },
];
/** The top of the dune in front. */
const crest = (x: number): number => 232 + Math.sin(x / 71 + 1) * 6 + Math.sin(x / 29) * 2;

export function backdrop(g: G): void {
  const [high, low, haze, sand, shade, dark, sun] = T.sky as readonly string[] as [string, string, string, string, string, string, string];
  paint(g, [high, low, haze], (_, y) => 2 * ease(-30, 210, y) - 0.12);
  paint(g, [null, sun], (x, y) => {
    const far = Math.hypot(x - 262, y - 46);
    return far < 19 ? 1 : 0.5 * ease(74, 19, far);
  });
  // thin clouds of dust
  paint(g, [null, haze], (x, y) => 0.5 * ease(0.62, 0.85, soft(x / 74 + 3, y / 7)) * ease(20, 60, y), band(24, 90));

  for (const p of FAR) {
    const course = 6;
    paint(g, [haze, sand, shade, dark], (x, y) => {
      const row = Math.floor((y - p.top) / course), t = ((row + 1) * course) / (p.base - p.top);
      if (row < 0 || Math.abs(x - p.x) > p.half * t) return null;
      const stone = Math.floor((x + (row & 1) * 7) / 14), joint = (y - p.top) % course === course - 1 || (x + (row & 1) * 7) % 14 === 0;
      // the edge between the sunny and the shady side runs down to the right
      const lit = x < p.x + p.half * 0.3 * t;
      return (lit ? 0.95 : 1.9) - p.haze * 0.9 + (joint ? 0.3 : 0) + (noise(stone, row) - 0.5) * 0.25;
    }, { x: p.x - p.half, y: p.top, w: p.half * 2, h: p.base - p.top });
  }
  // dunes, each lit along its crest
  for (let i = 0; i < 3; i++) paint(g, [haze, sand, shade], (x, y) => {
    const top = crest(x + i * 160) - 8 + i * 17;
    if (y < top) return null;
    return 0.55 + 1.05 * ease(0, 26, y - top) + (Math.sin((y - top) * 1.1 + x / 15) > 0.85 ? 0.25 : 0) - i * 0.12;
  }, down(214));
  for (const [x, y, tall] of [[104, 236, 30], [118, 238, 22], [232, 238, 26], [-34, 237, 27]] as const) palm(g, x, y, tall, dark, shade);
}

function palm(g: G, x: number, y: number, tall: number, dark: string, shade: string): void {
  for (let i = 0; i < tall; i++) px(g, i % 4 ? shade : dark, x + Math.round((i / tall) ** 2 * 5), y - i, 2, 1);
  const cx = x + 6, cy = y - tall;
  for (const [dx, drop] of [[-1, 0.09], [-1, 0.028], [1, 0.09], [1, 0.028]] as const) for (let i = 0; i < 12; i++) {
    px(g, dark, cx + dx * i, cy - 3 + Math.round(i * i * drop - i * 0.3), 1, i < 9 ? 2 : 1);
  }
}

const CAMEL = [
  '..........##.',
  '....#.....###',
  '...###...##..',
  '..#####.##...',
  '..########...',
  '.#######.....',
  '..#....#.....',
  '..#....#.....',
  '..#....#.....',
];

/** A caravan on its way, sand in the wind, and heat that bends the picture. */
export function scene(g: G, { time, calm }: View): void {
  const dark = T.sky[5]!, sand = T.sky[6]!;
  for (let i = 0; i < 4; i++) {
    const x = pass((calm ? 0 : time * 5) + 230 - i * 19, 24);
    const step = calm ? 0 : Math.floor(time * 3 + i) % 2;
    stamp(g, CAMEL, x, crest(x + 6) - 16 - step, { '#': dark });
  }
  if (calm) return;
  for (let i = 0; i < 16; i++) {
    const speed = 70 + noise(i, 2) * 110, x = pass(time * speed + noise(i, 1) * 900, 80);
    dots(g, sand, 0.6, x, 150 + noise(i, 3) * 118 + Math.sin(time * 2 + i) * 3, 8 + noise(i, 4) * 22, 1);
  }
  // hot air just above the ground
  for (let y = 206; y < 232; y += 2) slip(g, room.x, y, room.w, 2, Math.sin(time * 4 + y * 0.8) * 1.2);
  const t = trouble(time, 9, 0.4, 5);
  if (t !== null) for (let i = 0; i < 5; i++) {
    slip(g, 20, 84 + Math.floor(noise(t, i) * 24) * 6, 270, 6, Math.round((noise(t, i + 7) - 0.5) * 5) * 7);
  }
}
