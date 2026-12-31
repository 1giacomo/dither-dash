import type { Piece, PieceDef, Rect, Vec } from '../../core/types';
import { HEIGHT } from '../../core/constants';
import { pieceRect } from '../../core/geometry';
import { COLOR } from '../../design/palette';
import { T } from '../../design/theme';
import { param } from '../kit';
import { around, PLANK, tiles } from '../platforms/common';
import { at, plank, px } from '../platforms/look';
import { disc, middle, picture, ride, rope, stamp, type G } from './parts';

/** `tilt` −1…1: 1 = the left pan is all the way down. `was` = a tick ago. left, right: seconds since somebody stood there. */
type State = { tilt: number; was: number; speed: number; left: number; right: number };

const PAN = 44;             // px wide
const PATIENCE = 0.15;      // s, a small hop doesn't count as leaving
const PULL = 7, BRAKE = 5;  // how eagerly it tips, and how little it swings afterwards

const angle = (p: Piece, tilt: number) => (tilt * param(p, 'tilt', 35) * Math.PI) / 180;
/** The end of the beam on one side: −1 left, 1 right. */
function end(p: Piece, tilt: number, side: number): Vec {
  const c = middle(pieceRect(p)), a = angle(p, tilt), arm = tiles(p, 'arm', 3);
  return { x: c.x + side * Math.cos(a) * arm, y: c.y - side * Math.sin(a) * arm };
}
function pan(p: Piece, tilt: number, side: number): Rect {
  const e = end(p, tilt, side);
  return { x: e.x - PAN / 2, y: e.y + tiles(p, 'cord', 4), w: PAN, h: PLANK };
}

/** Whoever is on one pan is heavier than nothing: it sinks, and the other one rises. */
export const scales: PieceDef<State> = {
  type: 'landmark.scales', name: 'Scales', role: 'support', danger: 0.05, home: 'pyramids',
  size: { cols: 2, rows: 1 },
  params: [
    { key: 'arm', label: 'Half of the beam', min: 2, max: 6, step: 0.25, default: 3, unit: 'tiles' },
    { key: 'cord', label: 'Cords', min: 2, max: 7, step: 0.5, default: 4, unit: 'tiles' },
    { key: 'tilt', label: 'Tips by', min: 5, max: 50, step: 5, default: 35, unit: '°' },
  ],
  reach: p => [-1, 1].flatMap(tilt => [-1, 1].map(side => pan(p, tilt, side))).concat([-1, 1].map(side => pan(p, 0, side))).reduce(around, pieceRect(p)),
  occupies: p => {
    const beam = [-1, 0, 1].flatMap(tilt => [-1, 1].map(side => { const e = end(p, tilt, side); return { x: e.x - 2, y: e.y - 2, w: 4, h: 4 }; }));
    // each pan with its cords, wherever it can be
    const sides = [-1, 1].map(side => [-1, 0, 1].map(tilt => { const r = pan(p, tilt, side), e = end(p, tilt, side); return { x: r.x, y: e.y, w: r.w, h: r.y + r.h - e.y }; }).reduce(around));
    return [beam.reduce(around), ...sides];
  },
  create: () => ({ tilt: 0, was: 0, speed: 0, left: 99, right: 99 }),
  step: ({ state: s }, dt) => {
    s.was = s.tilt;
    s.left += dt; s.right += dt;
    const wanted = (s.left < PATIENCE ? 1 : 0) - (s.right < PATIENCE ? 1 : 0);
    s.speed += ((wanted - s.tilt) * PULL - s.speed * BRAKE) * dt;
    s.tilt = Math.max(-1, Math.min(1, s.tilt + s.speed * dt));
  },
  colliders: ({ piece, state: s }) => [-1, 1].map((side, part) => ride(pan(piece, s.tilt, side), pan(piece, s.was, side), part)),
  onContact: ({ state: s }, contact) => {
    if (contact.side !== 'bottom') return;
    if (contact.part) s.right = 0; else s.left = 0;
  },
  draw: (g, { piece, state: s }, { bottom = HEIGHT }) => {
    const c = middle(pieceRect(piece)), ends = [-1, 1].map(side => end(piece, s.tilt, side));
    obelisk(g, c.x, c.y, bottom);
    // the beam, thicker towards the middle
    const [l, r] = ends as [Vec, Vec];
    for (const [color, grow] of [[T.outline, 1], [COLOR.gold, 0]] as const) for (let x = Math.round(l.x); x <= r.x; x++) {
      const thick = 2 + Math.round((1 - Math.abs(x - c.x) / (r.x - c.x)) * 3), y = l.y + ((r.y - l.y) * (x - l.x)) / (r.x - l.x);
      px(g, color, x, y - thick / 2 - grow, 1, thick + 2 * grow);
    }
    ends.forEach((e, i) => {
      const b = pan(piece, s.tilt, i ? 1 : -1), busy = (i ? s.right : s.left) < PATIENCE;
      for (const x of [b.x + 2, b.x + b.w - 3]) rope(g, e, { x, y: b.y });
      disc(g, T.outline, e.x, e.y, 4);
      disc(g, COLOR.gold, e.x, e.y, 3);
      at(g, b.x, b.y, () => {
        // a bowl below the rim
        for (let y = 0; y < 5; y++) px(g, y === 4 ? T.outline : T.dark, 5 + y * 3, PLANK + y, PAN - 10 - y * 6, 1);
        plank(g, PAN, { seed: i });
        px(g, COLOR.panel, PAN / 2 - 6, 2, 12, 4);
        stamp(g, i ? FEATHER : HEART, PAN / 2 - 4, 2, { '#': busy ? COLOR.ink : COLOR.gold });
      });
    });
    g.drawImage(jackal(), Math.round(c.x) - 11, Math.round(c.y) - 20);
  },
};

const HEART = ['.##.##.', '#######', '.#####.', '..###..'];
const FEATHER = ['...####', '.#####.', '######.', '#......'];

/** Black with a golden collar: the one who does the weighing. */
const HEAD = [
  '..#.....#.....',
  '.###...###....',
  '.###...###....',
  '.####.####....',
  '.#########....',
  '.##########...',
  '.####o#######.',
  '.#############',
  '.###########..',
  '.#######......',
  '.ggggggg......',
  'gg#ggg#gg.....',
  'ggggggggg.....',
];
const jackal = () => picture('jackal', 24, 24, g => {
  for (const [x, y] of [[0, 1], [2, 1], [1, 0], [1, 2]] as const) stamp(g, HEAD, 4 + x - 1, 4 + y - 1, { '#': T.edge, o: T.edge, g: T.outline });
  stamp(g, HEAD, 4, 4, { '#': COLOR.night, o: COLOR.gold, g: COLOR.gold });
});

/** The stone it stands on, down to the bottom of the picture. No bright edge: it is behind. */
function obelisk(g: G, x: number, top: number, bottom: number): void {
  const left = Math.round(x);
  for (let y = Math.round(top); y < bottom; y++) {
    const half = 5 + Math.floor((y - top) / 36), joint = (y - Math.round(top)) % 24 === 23;
    px(g, T.outline, left - half - 1, y, half * 2 + 2, 1);
    px(g, joint ? T.deep : T.mid, left - half, y, half, 1);
    px(g, joint ? T.deep : T.dark, left, y, half, 1);
  }
  for (let y = Math.round(top) + 30; y < bottom - 24; y += 24) {
    px(g, T.deep, left - 2, y, 4, 1);
    px(g, T.deep, left - 1, y - 3, 1, 8);
    px(g, T.deep, left + 1, y + 3, 2, 1);
  }
}
