import type { Piece, PieceDef, Rect } from '../../core/types';
import { TILE } from '../../core/constants';
import { pieceRect } from '../../core/geometry';
import { bayer } from '../../design/dither';
import { noise } from '../../design/glitch';
import { T } from '../../design/theme';
import { param } from '../kit';
import { around, PLANK, tiles } from '../platforms/common';
import { px } from '../platforms/look';
import { picture, ride, stamp, type G } from './parts';

/** `tall` = px grown, `was` = a tick ago, `idle` = seconds since somebody stood on it. */
type State = { tall: number; was: number; speed: number; idle: number };

const CROWN = 26;       // px from the top of the crown to its lowest leaf
const PATIENCE = 0.15;  // s, a small hop doesn't count as leaving
const GAIN = 22 * TILE; // px/s²

const full = (p: Piece) => tiles(p, 'grow', 6);
/** Where one stands: a little narrower than the leaves. */
function top(p: Piece, tall: number): Rect {
  const r = pieceRect(p);
  return { x: r.x + 2, y: r.y - tall, w: r.w - 4, h: PLANK };
}
const crown = (p: Piece, tall: number): Rect => ({ x: pieceRect(p).x - 4, y: pieceRect(p).y - tall, w: pieceRect(p).w + 8, h: CROWN });

/** It is so happy about a visitor that it shoots up, and shrinks again when it is alone. */
export const sapling: PieceDef<State> = {
  type: 'landmark.sapling', name: 'Happy little tree', role: 'support', danger: 0, home: 'happy-trees',
  size: { cols: 3, rows: 1 }, minSize: { cols: 2, rows: 1 }, maxSize: { cols: 5, rows: 1 },
  params: [
    { key: 'grow', label: 'Grows by', min: 1, max: 12, step: 1, default: 5, unit: 'tiles' },
    { key: 'speed', label: 'Speed', min: 2, max: 9, step: 0.5, default: 5, unit: 'tiles/s' },
    { key: 'wait', label: 'Shrinks after', min: 0.5, max: 5, step: 0.5, default: 1, unit: 's' },
    { key: 'root', label: 'Trunk when small', min: 0, max: 12, step: 1, default: 3, unit: 'tiles' },
  ],
  reach: p => around(crown(p, 0), crown(p, full(p))),
  create: () => ({ tall: 0, was: 0, speed: 0, idle: 99 }),
  step: ({ piece, state: s }, dt) => {
    s.was = s.tall;
    s.idle += dt;
    const heading = s.idle < PATIENCE ? 1 : s.idle >= param(piece, 'wait', 1) ? -1 : 0;
    const left = heading > 0 ? full(piece) - s.tall : heading < 0 ? s.tall : 0;
    // up in a hurry, down at half the speed. Never faster than it can still stop
    const wanted = heading * Math.min(tiles(piece, 'speed', 5) * (heading > 0 ? 1 : 0.5), Math.sqrt(2 * GAIN * left));
    s.speed = s.speed < wanted ? Math.min(wanted, s.speed + GAIN * dt) : Math.max(wanted, s.speed - GAIN * dt);
    s.tall = Math.max(0, Math.min(full(piece), s.tall + s.speed * dt));
  },
  colliders: ({ piece, state: s }) => [ride(top(piece, s.tall), top(piece, s.was))],
  onContact: ({ state: s }, contact) => { if (contact.side === 'bottom') s.idle = 0; },
  draw: (g, { piece, state: s }, view) => {
    const r = crown(piece, s.tall), x = Math.round(r.x + r.w / 2), y = Math.round(r.y), happy = s.idle < PATIENCE;
    trunk(g, x, y + CROWN - 6, pieceRect(piece).y + tiles(piece, 'root', 3));
    // how far it will grow: a few leaves in the air
    const high = Math.round(crown(piece, full(piece)).y);
    if (y - high > 6) for (const side of [-1, 1]) { px(g, T.outline, x + side * 10 - 2, high + 1, 4, 2); px(g, T.line, x + side * 10 - 2, high, 4, 2); }
    // it wobbles while it moves
    const sway = view.calm || Math.abs(s.speed) < 4 ? 0 : Math.round(Math.sin(s.tall * 0.35));
    g.drawImage(leaves(r.w), Math.round(r.x) - 2 + sway, y - 2);
    const blink = !view.calm && (view.time + piece.id) % 3.7 < 0.14, face = happy ? (blink ? BLINK : SMILE) : s.speed < -1 ? OOPS : ASLEEP;
    stamp(g, face, x - 9 + sway, y + 7, { '#': T.outline, o: '#f0a7a0' }, 2);
    if (happy && !view.calm) for (let i = 0; i < 4; i++) { // leaves it loses on the way
      const fall = (view.time * 1.4 + i / 4) % 1;
      px(g, GREENS[2], x + (noise(i, Math.floor(view.time * 1.4 + i / 4)) - 0.5) * 60, y + CROWN + fall * 26, 3, 2);
    }
  },
};

const SMILE = ['.#.....#.', '.#.....#.', 'o.#...#.o', '...###...'];
const BLINK = ['.........', '##.....##', 'o.#...#.o', '...###...'];
const ASLEEP = ['.........', '##.....##', 'o.......o', '....##...'];
const OOPS = ['.#.....#.', '.#.....#.', 'o...#...o', '....#....'];
const GREENS = ['#3a6c42', '#5f9850', '#8dbb62', '#bcd68a'] as const;

/** A round crown with a flat top to stand on. */
const leaves = (w: number) => picture(`leaves ${w}`, w + 4, CROWN + 4, g => {
  const inside = (x: number, y: number): boolean => {
    const dx = (x + 0.5 - w / 2) / (w / 2), dy = (y + 0.5) / CROWN;
    const bump = 0.07 * Math.sin(x * 0.7) + 0.05 * Math.sin(x * 1.9 + 1);
    return dy >= 0 && Math.abs(dx) < 1 && dy < 0.45 + 0.55 * Math.sqrt(1 - dx * dx) + bump && Math.abs(dx) < 0.86 + dy * 1.1;
  };
  g.translate(2, 2);
  for (let y = -1; y <= CROWN + 1; y++) for (let x = -1; x <= w; x++) {
    if (inside(x, y)) {
      const lit = 3 - (y / CROWN) * 2.6 - (x / w) * 0.8 + (noise(x >> 2, y >> 1) - 0.5) * 1.3;
      px(g, y < 2 ? T.edge : GREENS[Math.max(0, Math.min(3, Math.floor(lit + bayer(x & 7, y & 7))))]!, x, y);
    } else if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => inside(x + dx!, y + dy!))) px(g, T.outline, x, y);
  }
});

function trunk(g: G, x: number, from: number, to: number): void {
  if (to <= from) return;
  px(g, T.outline, x - 5, from, 10, to - from);
  px(g, T.light, x - 4, from, 2, to - from);
  px(g, T.mid, x - 2, from, 4, to - from);
  px(g, T.dark, x + 2, from, 2, to - from);
  // counted from the crown, so one sees the trunk come out of the ground
  for (let y = from + 7, i = 0; y < to - 3; y += 11, i++) px(g, T.dark, x - 3 + (i % 2) * 2, y, 4, 1);
  for (let y = from + 26, i = 0; y < to - 6; y += 38, i++) {
    const side = i % 2 ? 1 : -1;
    px(g, T.outline, x + (side > 0 ? 4 : -12), y - 3, 8, 6);
    px(g, GREENS[1], x + (side > 0 ? 5 : -11), y - 2, 6, 4);
    px(g, GREENS[3], x + (side > 0 ? 5 : -11), y - 2, 6, 1);
  }
}
