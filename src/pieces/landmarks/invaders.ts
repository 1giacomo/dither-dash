import type { Piece, PieceDef, Rect } from '../../core/types';
import { STEP, TILE } from '../../core/constants';
import { pieceRect } from '../../core/geometry';
import { T } from '../../design/theme';
import { param } from '../kit';
import { around, ease, into, PHASE, PLANK, shifted } from '../platforms/common';
import { px } from '../platforms/look';
import { ride, stamp } from './parts';

type State = { t: number };

const PITCH = 2 * TILE, WIDE = 24, TALL = 18; // px, one alien and the room it gets
const MOVE = 0.45; // the part of a beat in which they move. Then they stand still

const beat = (p: Piece) => param(p, 'beat', 0.35);
const whole = (p: Piece, key: string, fallback: number) => Math.round(param(p, key, fallback));
const count = (p: Piece) => Math.max(1, Math.floor(p.cols / 2));
/** Beats in a whole round: across, down, back, up. */
const round = (p: Piece) => 2 * (whole(p, 'steps', 8) + Math.abs(whole(p, 'down', 1)));

/** Where the first one is after so many beats, in tiles from home. */
function spot(p: Piece, beats: number): [number, number] {
  const steps = whole(p, 'steps', 8), down = Math.abs(whole(p, 'down', 1)), n = into(beats, round(p));
  if (n <= steps) return [n, 0];
  if (n <= steps + down) return [steps, n - steps];
  if (n <= 2 * steps + down) return [2 * steps + down - n, down];
  return [0, round(p) - n];
}
function alien(p: Piece, time: number, i: number): Rect {
  const at = time / beat(p) + param(p, 'phase', 0) * round(p), n = Math.floor(at), u = ease((at - n) / MOVE);
  const [ax, ay] = spot(p, n), [bx, by] = spot(p, n + 1), r = pieceRect(p);
  return { x: r.x + i * PITCH + (PITCH - WIDE) / 2 + (ax + (bx - ax) * u) * TILE, y: r.y + (ay + (by - ay) * u) * TILE, w: WIDE, h: PLANK };
}
const home = (p: Piece): Rect => { const r = pieceRect(p); return { x: r.x, y: r.y, w: count(p) * PITCH, h: TALL }; };

/** They march to the beat: across, one down, back. Nobody has ever told them that they are not at war with you. */
export const invaders: PieceDef<State> = {
  type: 'landmark.invaders', name: 'Marching aliens', role: 'support', danger: 0.1, home: 'insert-coin',
  size: { cols: 6, rows: 1 }, minSize: { cols: 2, rows: 1 }, maxSize: { cols: 12, rows: 1 },
  params: [
    { key: 'steps', label: 'Steps across', min: 1, max: 30, step: 1, default: 8 },
    { key: 'down', label: 'Steps down', min: 0, max: 4, step: 1, default: 1 },
    { key: 'beat', label: 'One step every', min: 0.25, max: 0.8, step: 0.05, default: 0.35, unit: 's' },
    PHASE,
  ],
  reach: p => around(home(p), shifted(home(p), whole(p, 'steps', 8) * TILE, whole(p, 'down', 1) * TILE)),
  create: () => ({ t: 0 }),
  step: ({ state: s }, dt) => { s.t += dt; },
  colliders: ({ piece, state: s }) => Array.from({ length: count(piece) }, (_, i) => ride(alien(piece, s.t, i), alien(piece, s.t - STEP, i), i)),
  draw: (g, { piece, state: s }) => {
    const pose = into(Math.floor(s.t / beat(piece) + param(piece, 'phase', 0) * round(piece)), 2);
    for (let i = 0; i < count(piece); i++) {
      const r = alien(piece, s.t, i), x = Math.round(r.x), y = Math.round(r.y), look = CREW[i % CREW.length]!;
      const rows = look.rows[pose]!;
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, 1], [0, -1]] as const) stamp(g, rows, x + dx, y + dy, { '#': T.outline, '-': T.outline, o: T.outline }, 2);
      stamp(g, rows, x, y, { '#': look.color, '-': look.shade, o: T.outline }, 2);
      px(g, T.outline, x - 1, y - 1, WIDE + 2, 3);
      px(g, T.edge, x, y, WIDE, 2);
    }
  },
};

/** 12 × 9, twice as big on the screen. Their heads are flat: easier to stand on. */
const SQUID = [[
  '############',
  '.##########.',
  '.##oo##oo##.',
  '.##oo##oo##.',
  '.##########.',
  '..--####--..',
  '..#..##..#..',
  '.#........#.',
  '..#......#..',
], [
  '############',
  '.##########.',
  '.##oo##oo##.',
  '.##oo##oo##.',
  '.##########.',
  '..--####--..',
  '.#...##...#.',
  '#..........#',
  '#..........#',
]];
const CRAB = [[
  '############',
  '..########..',
  '#.#oo##oo#.#',
  '#.#oo##oo#.#',
  '############',
  '.----------.',
  '..#......#..',
  '.##......##.',
  '............',
], [
  '############',
  '..########..',
  '..#oo##oo#..',
  '..#oo##oo#..',
  '############',
  '#----------#',
  '#.#......#.#',
  '...##..##...',
  '............',
]];
const CREW = [
  { rows: SQUID, color: '#3ec8dc', shade: '#2a7f96' },
  { rows: CRAB, color: '#f266bd', shade: '#93307e' },
  { rows: SQUID, color: '#f2d43c', shade: '#a8821c' },
  { rows: CRAB, color: '#b98cff', shade: '#6d45b8' },
] as const;
