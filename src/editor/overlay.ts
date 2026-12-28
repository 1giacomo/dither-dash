import { COLS, HEIGHT, PLAYER_H, PLAYER_W, ROWS, TILE, WIDTH } from '../core/constants';
import { goalRect, pieceRect } from '../core/geometry';
import type { Collider, Piece, Rect, View } from '../core/types';
import { ditherRect } from '../design/dither';
import { noise } from '../design/glitch';
import { COLOR } from '../design/palette';
import { drawText, textWidth } from '../design/text';
import { T, type Theme } from '../design/theme';
import { pieceDef } from '../pieces';
import { createWorld, worldColliders } from '../sim/world';
import { concerns, nameOf, overlapsOf, pieceProblem, visibleRect } from './check';
import { pieceById, placed, type Selection } from './edit';
import type { Editor } from './editor';
import { handles, startRect } from './hit';

type G = CanvasRenderingContext2D;

/*
 * Maps can have a dark or a bright sky, and pieces of any color on it. So every
 * light line has a dark one (`T.outline`) next to it or in its gaps: one of the
 * two always stands out.
 */

const round = (r: Rect): Rect => {
  const x = Math.round(r.x), y = Math.round(r.y);
  return { x, y, w: Math.round(r.x + r.w) - x, h: Math.round(r.y + r.h) - y };
};
/** Bigger by n on every side, but never past the border, so the line can always be seen. */
function around(r: Rect, n: number): Rect {
  const b = round(r), x = Math.max(0, b.x - n), y = Math.max(0, b.y - n);
  return { x, y, w: Math.min(WIDTH, b.x + b.w + n) - x, h: Math.min(HEIGHT, b.y + b.h + n) - y };
}
/** A one-pixel frame. `dash` is pixels on, pixels off. */
function frame(g: G, r: Rect, color: string, dash: number[] = []): void {
  if (r.w < 1 || r.h < 1) return;
  g.strokeStyle = color;
  g.lineWidth = 1;
  g.setLineDash(dash);
  g.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
}
/** Dashes of `color` with dark ones in between. */
function dashed(g: G, r: Rect, color: string, length: number): void {
  frame(g, r, T.outline);
  frame(g, r, color, [length, length]);
}
/** Words on a plate, above `r` or below it when there is no room. */
function tag(g: G, text: string, r: Rect, color: string, plate: string): void {
  const w = textWidth(text) + 5, x = Math.max(0, Math.min(WIDTH - w, Math.round(r.x + r.w / 2 - w / 2)));
  const y = r.y >= 12 ? r.y - 12 : Math.min(HEIGHT - 9, r.y + r.h + 3);
  g.fillStyle = plate;
  g.fillRect(x, y, w, 9);
  drawText(g, text, x + 3, y + 2, color);
}

/** Tiles along one side of a block of the grid. */
const BLOCK = 4;
let grid: { theme: Theme; picture: HTMLCanvasElement } | null = null;

/**
 * Squared paper behind the level: a solid line around every block of 4 × 4
 * tiles, dashes around the tiles inside. In `T.line`, which shows on every sky.
 */
export function drawGrid(g: G): void {
  if (grid?.theme !== T) {
    const picture = document.createElement('canvas');
    picture.width = WIDTH; picture.height = HEIGHT;
    const p = picture.getContext('2d')!;
    p.fillStyle = T.line;
    const line = (index: number, length: number, seed: number, plot: (along: number, slip: number) => void) => {
      for (let i = 0; i < length; i++) {
        // drawn by hand: now and then the pen slips to the other side of the tile's edge
        const slip = noise(Math.floor(i / 26 + noise(index, seed)), index + seed) < 0.4 ? 1 : 0;
        if (index % BLOCK === 0 || i % 4 < 2) plot(i, slip);
      }
    };
    for (let col = 1; col < COLS; col++) line(col, HEIGHT, 50, (y, slip) => p.fillRect(col * TILE - slip, y, 1, 1));
    for (let row = 1; row < ROWS; row++) line(row, WIDTH, 90, (x, slip) => p.fillRect(x, row * TILE - slip, 1, 1));
    grid = { theme: T, picture };
  }
  g.drawImage(grid.picture, 0, 0);
}

/** Every pixel of an ellipse's edge, one by one, because a stroked one would be blurry. */
function ring(r: Rect, plot: (x: number, y: number, i: number) => void): void {
  const rx = r.w / 2, ry = r.h / 2, steps = Math.ceil(Math.PI * (rx + ry));
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    plot(Math.floor(r.x + rx + Math.cos(a) * (rx - 0.5)), Math.floor(r.y + ry + Math.sin(a) * (ry - 0.5)), i);
  }
}

/**
 * The light line is the exact edge, the dark one is just outside.
 * Solid: full line. One-way: a line you land on, dots below. Hazard: striped.
 */
export function drawColliders(g: G, colliders: readonly Collider[]): void {
  // all the dark ones first, so none covers the edge of a neighbour
  g.fillStyle = T.outline;
  for (const c of colliders) {
    if (c.round) ring(round(c), (x, y) => g.fillRect(x - 1, y - 1, 3, 3));
    else frame(g, around(c, 1), T.outline);
  }
  for (const c of colliders) {
    const r = round(c);
    if (c.kind === 'solid') frame(g, r, COLOR.ink);
    else if (c.kind === 'oneway') {
      frame(g, r, COLOR.ink, [1, 3]);
      g.fillStyle = COLOR.ink;
      g.fillRect(r.x, r.y, r.w, 1);
    } else if (!c.round) { frame(g, r, COLOR.red); frame(g, r, COLOR.ink, [3, 3]); }
    else ring(r, (x, y, i) => { g.fillStyle = i % 6 < 3 ? COLOR.ink : COLOR.red; g.fillRect(x, y, 1, 1); });
  }
}

function rectOf(ed: Editor, what: Selection): Rect | null {
  if (what === 'start') return startRect(ed.level.start);
  if (what === 'goal') return goalRect(ed.level.goal);
  const p = pieceById(ed.level, what);
  return p ? pieceRect(p) : null;
}

function drawSelection(g: G, ed: Editor): void {
  const { piece, selection } = ed, r = rectOf(ed, selection);
  if (!r) return;
  if (piece) {
    const reach = round(pieceDef(piece.type).reach(piece));
    if (reach.w > r.w || reach.h > r.h) dashed(g, around(reach, 0), COLOR.gold, 4);
  }
  frame(g, around(r, 2), T.outline);
  frame(g, around(r, 1), COLOR.ink);
  for (const h of piece ? handles(piece) : []) {
    const x = Math.max(0, Math.min(WIDTH - 5, h.x - 2)), y = Math.max(0, Math.min(HEIGHT - 5, h.y - 2));
    g.fillStyle = T.outline; g.fillRect(x - 1, y - 1, 7, 7);
    g.fillStyle = COLOR.gold; g.fillRect(x, y, 5, 5);
  }
}

interface Mark { r: Rect; text: string; fill: boolean }
/** Something to look at. `fill`: the box is the part that two pieces both take. */
function drawMark(g: G, { r, fill }: Mark): void {
  if (fill) ditherRect(g, round(r), COLOR.red, 0.5);
  frame(g, around(r, 1), COLOR.red);
  dashed(g, around(r, 2), COLOR.ink, 2);
}
const drawMarkText = (g: G, { r, text }: Mark): void => tag(g, `! ${text}`, r, COLOR.ink, COLOR.crimson);

/** The piece that is about to be placed, where it would go. */
function drawAdding(g: G, ed: Editor, view: View): void {
  if (!ed.adding || !ed.mouse) return;
  const { level, id } = placed({ ...ed.level, pieces: [] }, ed.adding, ed.mouse), piece: Piece = pieceById(level, id)!;
  const rt = createWorld(level).pieces[0]!, r = pieceRect(piece), problem = pieceProblem(level, piece);
  g.save(); rt.def.draw(g, rt, view); g.restore();
  dashed(g, around(r, 1), COLOR.ink, 2);
  const marks: Mark[] = overlapsOf(ed.level.pieces, piece).map(o => ({ r: o.shared, text: o.short, fill: true }));
  if (problem) marks.push({ r, text: problem.short, fill: false });
  for (const m of marks) drawMark(g, m);
  for (const m of marks) drawMarkText(g, m);
}

/** The solver's run: a dot per tick, so wide gaps mean high speed. In the player's own colour. */
function drawRoute(g: G, ed: Editor, view: View): void {
  const { solution, runner, game } = ed;
  if (!solution || !ed.showRoute) return;
  const points = solution.run.length ? solution.run : solution.path;
  const at = points.map(p => [Math.round(p.x + PLAYER_W / 2), Math.round(p.y + PLAYER_H / 2)] as const);
  g.fillStyle = T.outline;
  for (const [x, y] of at) g.fillRect(x - 1, y - 1, 4, 4);
  at.forEach(([x, y], i) => {
    g.fillStyle = i % 2 ? game.character.shade : game.character.color;
    g.fillRect(x, y, 2, 2);
  });
  if (runner && !runner.dead) { g.save(); game.character.draw(g, runner, view); g.restore(); }
}

export function drawOverlay(g: G, ed: Editor, view: View): void {
  const editing = ed.game.mode === 'edit';
  if (ed.showColliders) {
    if (editing) ditherRect(g, { x: 0, y: 0, w: WIDTH, h: HEIGHT }, T.outline, 0.75); // so the lines stand out
    drawColliders(g, worldColliders(ed.game.world).colliders);
  }
  if (!editing) return;
  drawRoute(g, ed, view);
  const marks = ed.problems.map((p): Mark => {
    const piece = pieceById(ed.level, p.at);
    return { r: p.shared ?? (piece ? visibleRect(piece) : rectOf(ed, p.at)!), text: p.short, fill: !!p.shared };
  });
  for (const m of marks) drawMark(g, m);
  drawSelection(g, ed);
  for (const m of marks) drawMarkText(g, m); // no line crosses the words
  const under = ed.adding ? null : rectOf(ed, ed.hover);
  if (under) {
    if (ed.hover !== ed.selection) dashed(g, around(under, 1), COLOR.ink, 2);
    if (!ed.problems.some(p => concerns(p, ed.hover!))) tag(g, nameOf(ed.level, ed.hover!), under, COLOR.ink, COLOR.panel);
  }
  drawAdding(g, ed, view);
}
