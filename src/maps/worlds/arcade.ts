import type { View } from '../../core/types';
import { noise } from '../../design/glitch';
import { drawText } from '../../design/text';
import { T } from '../../design/theme';
import { along, down, ease, paint, px, room, slip, stamp, trouble, wrap, type G } from './paint';

/** T.sky: black, indigo, purple, violet, magenta, yellow, teal, white. */
type Sky = [string, string, string, string, string, string, string, string];
const HORIZON = 206;

export function backdrop(g: G): void {
  const [black, indigo, purple, violet, magenta, yellow, teal, white] = T.sky as readonly string[] as Sky;
  // the glass of the screen: darker towards its corners, with scan lines
  paint(g, [black, indigo, purple], (x, y) => 1.15 * ease(330, 60, Math.hypot(x - 256, (y - 120) * 1.5)) - (y % 3 === 0 ? 0.35 : 0));
  for (const i of along(7)) px(g, [violet, teal, white][i % 9 ? i & 1 : 2]!, i * 7 + noise(i, 1) * 7, 20 + noise(i, 2) * 180);
  // a floor of lines that run to the horizon
  paint(g, [null, violet, magenta], (x, y) => {
    const depth = (y - HORIZON) / 82;
    if (depth < 0.04) return null;
    const lane = Math.abs(wrap((x - 256) / (0.12 + depth) + 32, 64) - 32), across = Math.log(depth + 0.05) * 5;
    const line = depth > 0.17 && lane < 0.7 / (0.1 + depth) || wrap(across, 1) < 0.1 + 0.05 / (depth + 0.1) * 0.4;
    return line ? 0.75 + 0.35 * (1 - depth) : null;
  }, down(HORIZON));
  px(g, magenta, room.x, HORIZON, room.w, 1);
  drawText(g, '1UP', -42, -8, magenta);
  drawText(g, '004200', -42, 0, white);
  drawText(g, 'HIGH SCORE', 554, -8, magenta, 1, 'right');
  drawText(g, '993300', 554, 0, white, 1, 'right');
  for (let i = 0; i < 3; i++) stamp(g, SHIP, -42 + i * 12, 12, { '#': teal }); // lives
  drawText(g, 'CREDIT 0', 554, 12, yellow, 1, 'right');
}

const SHIP = ['....#....', '...###...', '.#######.', '#########', '##.###.##'];
/** Three visitors of our own making, two poses each. */
const CROWD = [
  [['..#...#..', '..#####..', '.#.###.#.', '#########', '#..###..#', '..#...#..'], ['.#.....#.', '..#####..', '##.###.##', '#########', '...###...', '.##...##.']],
  [['...###...', '.#######.', '##..#..##', '#########', '.#.#.#.#.', '#.#...#.#'], ['...###...', '.#######.', '##..#..##', '#########', '#.#.#.#.#', '.#.....#.']],
  [['#.......#', '.#.###.#.', '.#######.', '.##.#.##.', '..#####..', '.#.....#.'], ['.........', '##.###.##', '.#######.', '.##.#.##.', '..#####..', '...#.#...']],
];

/** The machine plays with itself until somebody comes. */
export function scene(g: G, { time, calm }: View): void {
  const [, , , violet, magenta, yellow, teal, white] = T.sky as readonly string[] as Sky;
  const t = calm ? 0 : time, step = Math.floor(t * 1.6), sweep = Math.abs(wrap(step, 32) - 16);
  for (let row = 0; row < 3; row++) for (let i = 0; i < 9; i++) {
    if (noise(i + row * 9, 7) < 0.14) continue; // already hit
    stamp(g, CROWD[row]![(step + row) % 2]!, 104 + sweep * 4 + i * 27, 66 + row * 22, { '#': [violet, teal, magenta][row]! }, 2);
  }
  const ship = 256 + Math.sin(t * 0.8) * 120;
  stamp(g, SHIP, ship - 9, HORIZON - 14, { '#': teal }, 2);
  if (!calm) px(g, white, 256 + Math.sin((t - wrap(t, 0.9)) * 0.8) * 120 - 1, HORIZON - 20 - wrap(t, 0.9) * 90, 2, 6);
  if (calm || t % 1.4 < 0.95) drawText(g, 'INSERT COIN', 256, 160, yellow, 2, 'center');
  if (calm) return;
  // the picture rolls: a tired tube
  const roll = room.y - 40 + wrap(t * 34, room.h + 110);
  for (let i = 0; i < 5; i++) slip(g, room.x, roll + i * 4, room.w, 3, Math.sin(i * 1.3 + t * 3) * 3);
  const bad = trouble(t, 6, 0.4, 3);
  if (bad !== null) for (let i = 0; i < 6; i++) slip(g, room.x, room.y + Math.floor(noise(bad, i) * room.h), room.w, 2 + Math.floor(noise(bad, i + 7) * 7), (noise(bad, i + 14) - 0.5) * 60);
}
