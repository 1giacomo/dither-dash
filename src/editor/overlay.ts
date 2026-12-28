import { COLS, HEIGHT, PLAYER_H, PLAYER_W, ROWS, TILE, WIDTH } from '../core/constants';
import { goalRect, pieceRect } from '../core/geometry';
import type { Collider, Piece, Rect, View } from '../core/types';
import { ditherRect } from '../design/dither';
import { COLOR } from '../design/palette';
import { drawText, textWidth } from '../design/text';
import { pieceDef } from '../pieces';
import { createWorld, worldColliders } from '../sim/world';
import { pieceProblem, visibleRect } from './check';
import { pieceById, placed, type Selection } from './edit';
import type { Editor } from './editor';
import { handles, startRect } from './hit';

type G = CanvasRenderingContext2D;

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
/** Words on a plate, above `r` or below it when there is no room. */
function tag(g: G, text: string, r: Rect, color: string, plate: string): void {
  const w = textWidth(text) + 5, x = Math.max(0, Math.min(WIDTH - w, Math.round(r.x + r.w / 2 - w / 2)));
  const y = r.y >= 12 ? r.y - 12 : Math.min(HEIGHT - 9, r.y + r.h + 3);
  g.fillStyle = plate;
  g.fillRect(x, y, w, 9);
  drawText(g, text, x + 3, y + 2, color);
}

let gridPicture: HTMLCanvasElement | null = null;
function drawGrid(g: G): void {
  if (!gridPicture) {
    gridPicture = document.createElement('canvas');
    gridPicture.width = WIDTH; gridPicture.height = HEIGHT;
    const p = gridPicture.getContext('2d')!;
    p.fillStyle = COLOR.line;
    for (let col = 1; col < COLS; col++) for (let y = 0; y < HEIGHT; y += 4) p.fillRect(col * TILE, y, 1, 1);
    for (let row = 1; row < ROWS; row++) for (let x = 0; x < WIDTH; x += 4) p.fillRect(x, row * TILE, 1, 1);
  }
  g.drawImage(gridPicture, 0, 0);
}

/** Solid: full line. One-way: a line you land on, dots below. Hazard: striped. */
export function drawCollider(g: G, c: Collider): void {
  const r = round(c);
  if (c.kind === 'solid') { frame(g, r, COLOR.ink); return; }
  if (c.kind === 'oneway') {
    frame(g, r, COLOR.ink, [1, 3]);
    g.fillStyle = COLOR.ink;
    g.fillRect(r.x, r.y, r.w, 1);
    return;
  }
  if (!c.round) { frame(g, r, COLOR.red); frame(g, r, COLOR.ink, [3, 3]); return; }
  // pixel by pixel, because a stroked ellipse would be blurry
  const rx = r.w / 2, ry = r.h / 2, steps = Math.ceil(Math.PI * (rx + ry));
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    g.fillStyle = i % 6 < 3 ? COLOR.ink : COLOR.red;
    g.fillRect(Math.floor(r.x + rx + Math.cos(a) * (rx - 0.5)), Math.floor(r.y + ry + Math.sin(a) * (ry - 0.5)), 1, 1);
  }
}

function rectOf(ed: Editor, what: Selection): Rect | null {
  if (what === 'start') return startRect(ed.level.start);
  if (what === 'goal') return goalRect(ed.level.goal);
  const p = pieceById(ed.level, what);
  return p ? pieceRect(p) : null;
}
const nameOf = (ed: Editor, what: Selection): string => {
  const p = pieceById(ed.level, what);
  return p ? pieceDef(p.type).name : String(what);
};

function drawSelection(g: G, ed: Editor): void {
  const { piece, selection } = ed, r = rectOf(ed, selection);
  if (!r) return;
  if (piece) {
    const reach = round(pieceDef(piece.type).reach(piece));
    if (reach.w > r.w || reach.h > r.h) { frame(g, around(reach, 0), COLOR.night); frame(g, around(reach, 0), COLOR.gold, [4, 4]); }
  }
  frame(g, around(r, 2), COLOR.night);
  frame(g, around(r, 1), COLOR.ink);
  for (const h of piece ? handles(piece) : []) {
    const x = Math.max(0, Math.min(WIDTH - 5, h.x - 2)), y = Math.max(0, Math.min(HEIGHT - 5, h.y - 2));
    g.fillStyle = COLOR.night; g.fillRect(x - 1, y - 1, 7, 7);
    g.fillStyle = COLOR.gold; g.fillRect(x, y, 5, 5);
  }
}

function drawProblem(g: G, r: Rect, text: string): void {
  frame(g, around(r, 1), COLOR.red);
  frame(g, around(r, 2), COLOR.ink, [2, 2]);
  tag(g, `! ${text}`, r, COLOR.ink, COLOR.crimson);
}

/** The piece that is about to be placed, where it would go. */
function drawAdding(g: G, ed: Editor, view: View): void {
  if (!ed.adding || !ed.mouse) return;
  const { level, id } = placed({ ...ed.level, pieces: [] }, ed.adding, ed.mouse), piece: Piece = pieceById(level, id)!;
  const rt = createWorld(level).pieces[0]!, r = pieceRect(piece), problem = pieceProblem(level, piece);
  g.save(); rt.def.draw(g, rt, view); g.restore();
  frame(g, around(r, 1), COLOR.ink, [2, 2]);
  if (problem) drawProblem(g, r, problem.short);
}

/** The solver's run: a dot per tick, so wide gaps mean high speed. In the player's own colour. */
function drawRoute(g: G, ed: Editor, view: View): void {
  const { solution, runner, game } = ed;
  if (!solution || !ed.showRoute) return;
  const points = solution.run.length ? solution.run : solution.path;
  points.forEach((p, i) => {
    g.fillStyle = i % 2 ? game.character.shade : game.character.color;
    g.fillRect(Math.round(p.x + PLAYER_W / 2), Math.round(p.y + PLAYER_H / 2), 2, 2);
  });
  if (runner && !runner.dead) { g.save(); game.character.draw(g, runner, view); g.restore(); }
}

export function drawOverlay(g: G, ed: Editor, view: View): void {
  const editing = ed.game.mode === 'edit';
  if (editing) drawGrid(g);
  if (ed.showColliders) {
    if (editing) ditherRect(g, { x: 0, y: 0, w: WIDTH, h: HEIGHT }, COLOR.night, 0.5); // so the lines stand out
    for (const c of worldColliders(ed.game.world).colliders) drawCollider(g, c);
  }
  if (!editing) return;
  drawRoute(g, ed, view);
  for (const p of ed.problems) {
    const piece = pieceById(ed.level, p.at === 'start' || p.at === 'goal' ? null : p.at);
    drawProblem(g, piece ? visibleRect(piece) : rectOf(ed, p.at)!, p.short);
  }
  drawSelection(g, ed);
  const under = ed.adding ? null : rectOf(ed, ed.hover);
  if (under) {
    if (ed.hover !== ed.selection) frame(g, around(under, 1), COLOR.ink, [2, 2]);
    if (!ed.problems.some(p => p.at === ed.hover)) tag(g, nameOf(ed, ed.hover), under, COLOR.ink, COLOR.panel);
  }
  drawAdding(g, ed, view);
}
