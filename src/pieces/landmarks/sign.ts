import type { Piece, PieceDef, Rect } from '../../core/types';
import { TILE } from '../../core/constants';
import { pieceRect } from '../../core/geometry';
import { ditherRect } from '../../design/dither';
import { COLOR } from '../../design/palette';
import { drawText } from '../../design/text';
import { T } from '../../design/theme';
import { box, param } from '../kit';
import { around, into, PLANK } from '../platforms/common';
import { at, px } from '../platforms/look';

type State = { t: number };

const WORD = 'DINER', SIZE = 2 * TILE;
const WARN = 0.6;   // s of flickering before a letter goes out
const DARK = 0.6;   // s of nothing before it starts again
const TUBES = ['#ff6fb0', '#5fe0d0', '#ffd166', '#5fe0d0', '#ff6fb0'];

const letter = (p: Piece, i: number): Rect => {
  const r = pieceRect(p);
  return { x: r.x + i * SIZE, y: r.y + i * param(p, 'stairs', 1) * TILE, w: SIZE, h: SIZE };
};
const all = (p: Piece): Rect[] => [...WORD].map((_, i) => letter(p, i));

/** Seconds since a letter came on, and until it goes out. Both negative while it is dark: then `since` counts up to 0. */
function light(p: Piece, t: number, i: number): { since: number; left: number } {
  const gap = param(p, 'gap', 0.5), on = param(p, 'on', 2.5), round = on + gap * (WORD.length - 1) + DARK;
  const order = param(p, 'way', -1) < 0 ? WORD.length - 1 - i : i, since = into(t - order * gap, round);
  return since < on ? { since, left: on - since } : { since: since - round, left: -1 };
}

/** The letters come on one after the other, and only a lit letter holds you. */
export const sign: PieceDef<State> = {
  type: 'landmark.sign', name: 'Neon sign', role: 'support', danger: 0.15, home: 'neon-roofs',
  size: { cols: 2, rows: 2 },
  params: [
    { key: 'stairs', label: 'Each letter lower by', min: -2, max: 2, step: 1, default: 1, unit: 'tiles' },
    { key: 'way', label: 'Lights up (-1 from the last letter, 1 from the first)', min: -1, max: 1, step: 2, default: -1 },
    { key: 'gap', label: 'From letter to letter', min: 0.2, max: 1, step: 0.1, default: 0.5, unit: 's' },
    { key: 'on', label: 'A letter stays on', min: 1.5, max: 5, step: 0.25, default: 2.5, unit: 's' },
  ],
  reach: p => all(p).reduce(around),
  occupies: all,
  create: () => ({ t: 0 }),
  step: ({ state: s }, dt) => { s.t += dt; },
  colliders: ({ piece, state: s }) => all(piece).flatMap((r, i) => (light(piece, s.t, i).left > 0 ? [box({ ...r, h: PLANK }, 'oneway', { part: i })] : [])),
  draw: (g, { piece, state: s }, view) => all(piece).forEach((r, i) => {
    const { since, left } = light(piece, s.t, i), lit = left > 0, tube = TUBES[i]!;
    // it stutters before it goes out, and once before it comes on
    const flicker = !view.calm && lit && left < WARN && Math.floor(view.time * 14) % 3 === 0;
    const spark = !view.calm && !lit && since > -0.25 && Math.floor(view.time * 20) % 2 === 0;
    if (lit && !flicker) {
      ditherRect(g, { x: r.x - 5, y: r.y - 4, w: r.w + 10, h: r.h + 6 }, tube, left < WARN ? 0.06 : 0.14);
    }
    at(g, r.x, r.y, () => {
      // the board: dark, with a rim. Without its bright edge it is only scenery
      px(g, T.outline, 0, PLANK - 1, SIZE, SIZE - PLANK + 1);
      px(g, T.deep, 1, PLANK, SIZE - 2, SIZE - PLANK - 1);
      px(g, T.outline, 2, PLANK, SIZE - 4, SIZE - PLANK - 2);
      if (lit && !flicker) ditherRect(g, { x: 2, y: PLANK, w: SIZE - 4, h: SIZE - PLANK - 2 }, tube, 0.16);
      if (!lit) for (const x of [2, SIZE - 6]) px(g, T.line, x, 0, 4, 1);
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) drawText(g, WORD[i]!, SIZE / 2 + dx, 9 + dy, T.outline, 4, 'center');
      drawText(g, WORD[i]!, SIZE / 2, 9, lit && !flicker || spark ? tube : T.dark, 4, 'center');
      if (lit && !flicker) drawInner(g, i);
      if (!lit) return;
      px(g, T.outline, 0, -1, SIZE, PLANK + 2);
      for (let x = 0; x < SIZE; x += 4) px(g, left < WARN && (x >> 2) % 2 ? COLOR.night : T.edge, x, 0, 4, 2);
      px(g, tube, 1, 2, SIZE - 2, 2);
      px(g, T.dark, 0, 4, SIZE, 2);
    });
  }),
};

/** The hot middle of the glass tube. */
function drawInner(g: CanvasRenderingContext2D, i: number): void {
  g.save();
  g.beginPath();
  for (let y = 0; y < 5; y++) g.rect(0, 9 + y * 4 + 1, SIZE, 1);
  g.clip();
  drawText(g, WORD[i]!, SIZE / 2, 9, COLOR.ink, 4, 'center');
  g.restore();
}
