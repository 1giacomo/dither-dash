import type { Piece, PieceDef, Rect, View } from '../../core/types';
import { TILE } from '../../core/constants';
import { pieceRect } from '../../core/geometry';
import { ditherRect } from '../../design/dither';
import { COLOR } from '../../design/palette';
import { drawText } from '../../design/text';
import { T } from '../../design/theme';
import { box, param } from '../kit';
import { around, into, PLANK } from '../platforms/common';
import { at, px } from '../platforms/look';
import type { G } from './parts';

type State = { t: number };

const WORD = 'CAFE', SIZE = 2 * TILE;
const WARN = 0.6;   // s of flickering before a letter goes out
const DARK = 0.6;   // s of nothing before it starts again
const TUBES = ['#ff6fb0', '#5fe0d0', '#ffd166', '#5fe0d0'];

const letter = (p: Piece, i: number): Rect => {
  const r = pieceRect(p);
  return { x: r.x + (i % 2) * param(p, 'swing', 4) * TILE, y: r.y + i * param(p, 'apart', 3) * TILE, w: SIZE, h: SIZE };
};
const all = (p: Piece): Rect[] => [...WORD].map((_, i) => letter(p, i));

/** Seconds since a letter came on, and until it goes out. Both negative while it is dark: then `since` counts up to 0. */
function light(p: Piece, t: number, i: number): { since: number; left: number } {
  if (WORD.length - i > param(p, 'letters', WORD.length)) return { since: -DARK, left: -1 };
  const gap = param(p, 'gap', 0.5), on = param(p, 'on', 2.5), round = on + gap * (WORD.length - 1) + DARK;
  const order = WORD.length - 1 - i, since = into(t - order * gap, round);
  return since < on ? { since, left: on - since } : { since: since - round, left: -1 };
}

/** The letters come on one after the other, from the bottom up, and only a lit letter holds you. */
export const sign: PieceDef<State> = {
  type: 'landmark.sign', name: 'Neon sign', role: 'support', danger: 0.15, home: 'neon-roofs',
  size: { cols: 2, rows: 2 },
  params: [
    { key: 'swing', label: 'Every second letter further right by', min: 0, max: 6, step: 1, default: 4, unit: 'tiles' },
    { key: 'apart', label: 'Each letter lower by', min: 2, max: 3, step: 1, default: 3, unit: 'tiles' },
    { key: 'letters', label: 'Letters that still work, from the bottom', min: 1, max: 4, step: 1, default: 4 },
    { key: 'gap', label: 'From letter to letter', min: 0.2, max: 1, step: 0.1, default: 0.5, unit: 's' },
    { key: 'on', label: 'A letter stays on', min: 1.5, max: 5, step: 0.25, default: 2.5, unit: 's' },
  ],
  reach: p => all(p).reduce(around),
  occupies: all,
  create: () => ({ t: 0 }),
  step: ({ state: s }, dt) => { s.t += dt; },
  colliders: ({ piece, state: s }) => all(piece).flatMap((r, i) => (light(piece, s.t, i).left > 0 ? [box({ ...r, h: PLANK }, 'oneway', { part: i })] : [])),
  draw: (g, { piece, state: s }, view) => {
    frame(g, piece);
    all(piece).forEach((r, i) => drawLetter(g, piece, s.t, r, i, view));
  },
};

/** What the letters are screwed to: one pole, and an arm to each of them. */
function frame(g: G, p: Piece): void {
  const boards = all(p), x = boards[0]!.x + (SIZE + param(p, 'swing', 4) * TILE) / 2, last = boards[boards.length - 1]!;
  const pole = { x: x - 2, y: boards[0]!.y + 12, w: 4, h: last.y + 20 - boards[0]!.y - 12 };
  px(g, T.outline, pole.x - 1, pole.y - 1, pole.w + 2, pole.h + 2);
  px(g, T.line, pole.x, pole.y, pole.w, pole.h);
  px(g, T.dark, pole.x + 2, pole.y, 2, pole.h);
  for (const r of boards) {
    const from = Math.min(x, r.x + r.w), to = Math.max(x, r.x);
    px(g, T.outline, from, r.y + 14, to - from, 4);
    px(g, T.line, from, r.y + 15, to - from, 2);
  }
}

function drawLetter(g: G, piece: Piece, t: number, r: Rect, i: number, view: View): void {
  const { since, left } = light(piece, t, i), lit = left > 0, tube = TUBES[i]!;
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
}

/** The hot middle of the glass tube. */
function drawInner(g: G, i: number): void {
  g.save();
  g.beginPath();
  for (let y = 0; y < 5; y++) g.rect(0, 9 + y * 4 + 1, SIZE, 1);
  g.clip();
  drawText(g, WORD[i]!, SIZE / 2, 9, COLOR.ink, 4, 'center');
  g.restore();
}
