import type { Piece, PieceDef, Rect, Tile, View } from '../../core/types';
import { COLS, PLAYER_H, PLAYER_W, ROWS, TILE } from '../../core/constants';
import { overlapsRound, pieceRect, playerRect } from '../../core/geometry';
import { bayer } from '../../design/dither';
import { noise } from '../../design/glitch';
import { COLOR } from '../../design/palette';
import { T } from '../../design/theme';
import { param } from '../kit';
import { brightSky, loop } from './parts';

const COOLDOWN = 0.35;

const tooClose = (p: Piece, cols: number, rows: number): boolean => Math.abs(cols) <= p.cols && Math.abs(rows) < p.rows;

/** From the near to the far end, in tiles. Never so short that the two would overlap. */
function offset(p: Piece): Tile {
  const col = Math.round(param(p, 'dx', 7)), row = Math.round(param(p, 'dy', -3));
  return tooClose(p, col, row) ? { col: (col < 0 ? -1 : 1) * (p.cols + 1), row } : { col, row };
}

/**
 * Both ends in px. The far one always stays inside the level: if the offset
 * would take it outside it stops at the border, and if that puts it onto the
 * near one it goes to the other side instead.
 */
export function portalEnds(p: Piece): [Rect, Rect] {
  const near = pieceRect(p), go = offset(p);
  const inside = (at: number, size: number, all: number) => Math.max(0, Math.min(all - size, at));
  let col = inside(p.col + go.col, p.cols, COLS);
  const row = inside(p.row + go.row, p.rows, ROWS);
  if (tooClose(p, col - p.col, row - p.row)) {
    const far = Math.max(p.cols + 1, Math.abs(go.col));
    col = inside(p.col + (p.col < COLS / 2 ? far : -far), p.cols, COLS);
  }
  return [near, { ...near, x: col * TILE, y: row * TILE }];
}

/** Touching the dark inside is enough, the ring alone is not. */
const goesThrough = (player: Rect, end: Rect): boolean =>
  overlapsRound(player, { x: end.x + 4, y: end.y + 4, w: end.w - 8, h: end.h - 8 });

/** Two ends of the same hole. You come out where you went in, just as fast, in the same direction. */
export const portal: PieceDef<{ wait: number; inside: boolean }> = {
  type: 'gadget.portal', name: 'Portal', role: 'gadget', danger: 0.1,
  size: { cols: 1, rows: 2 },
  params: [
    { key: 'dx', label: 'Far end, across', min: -12, max: 12, step: 1, default: 7, unit: 'tiles' },
    { key: 'dy', label: 'Far end, down', min: -8, max: 8, step: 1, default: -3, unit: 'tiles' },
  ],
  // Also where the far end was meant to be. So whoever keeps reaches inside the
  // level never gets a portal that behaves differently next to the border.
  reach: p => {
    const [a, b] = portalEnds(p), go = offset(p), meant = { x: a.x + go.col * TILE, y: a.y + go.row * TILE };
    const x = Math.min(a.x, b.x, meant.x), y = Math.min(a.y, b.y, meant.y);
    return { x, y, w: Math.max(a.x, b.x, meant.x) + a.w - x, h: Math.max(a.y, b.y, meant.y) + a.h - y };
  },
  occupies: portalEnds,
  create: () => ({ wait: 0, inside: false }),
  colliders: () => [],
  step: (rt, dt, world) => {
    const s = rt.state, p = world.player;
    s.wait = Math.max(0, s.wait - dt);
    // in debug mode the pieces run while the player only waits at the start: leave them there
    if (p.dead || p.finished || (!p.grounded && !p.vx && !p.vy)) return;
    const ends = portalEnds(rt.piece), box = playerRect(p), from = ends.findIndex(e => goesThrough(box, e));
    if (from < 0) { s.inside = false; return; }
    if (s.inside || s.wait > 0) return;
    const a = ends[from]!, b = ends[1 - from]!;
    // same place in the other end, but never past its edges: what is next to it may be solid
    p.x = Math.max(b.x, Math.min(b.x + b.w - PLAYER_W, p.x + b.x - a.x));
    p.y = Math.max(b.y, Math.min(b.y + b.h - PLAYER_H, p.y + b.y - a.y));
    s.inside = true; // nothing happens until they have left the far end
    s.wait = COOLDOWN;
  },

  draw: (g, rt, view) => {
    const [a, b] = portalEnds(rt.piece), warp = view.calm ? 0 : rt.state.wait / COOLDOWN;
    // a dotted line shows which ends belong together, with sparks running both ways
    const from = { x: a.x + a.w / 2, y: a.y + a.h / 2 }, to = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
    const long = Math.hypot(to.x - from.x, to.y - from.y), dots = Math.floor(long / 6);
    const spark = view.time * (view.calm ? 0.3 : 0.7), day = brightSky();
    for (let i = 0; i <= dots; i++) {
      const x = Math.floor(from.x + ((to.x - from.x) * i) / dots), y = Math.floor(from.y + ((to.y - from.y) * i) / dots);
      const lit = [loop(spark), 1 - loop(spark + 0.5)].some(at => Math.abs(at * dots - i) < 1);
      if (lit && day) { g.fillStyle = T.outline; g.fillRect(x - 1, y - 1, 4, 4); }
      g.fillStyle = lit || warp > 0.5 ? COLOR.gold : T.line;
      g.fillRect(x, y, lit ? 2 : 1, lit ? 2 : 1);
    }
    drawEnd(g, a, 1, warp, view);
    drawEnd(g, b, -1, warp, view);
  },
};

function drawEnd(g: CanvasRenderingContext2D, r: Rect, spin: number, warp: number, view: View): void {
  const time = view.time * (view.calm ? 0.4 : 1), frame = Math.floor(view.time * 24);
  // a dark rim one pixel around the ring
  g.fillStyle = T.outline;
  for (let y = -1; y <= r.h; y++) {
    const dy = (y + 0.5 - r.h / 2) / (r.h / 2 + 1), w = Math.round(Math.sqrt(Math.max(0, 1 - dy * dy)) * (r.w / 2 + 1));
    g.fillRect(r.x + r.w / 2 - w, r.y + y, w * 2, 1);
  }
  for (let y = 0; y < r.h; y++) {
    const torn = warp > 0 && noise(frame, y >> 1) < warp * 0.7 ? Math.round((noise(frame, y + 50) - 0.5) * 14) : 0;
    for (let x = 0; x < r.w; x++) {
      const dx = (x + 0.5) / (r.w / 2) - 1, dy = (y + 0.5) / (r.h / 2) - 1, away = Math.sqrt(dx * dx + dy * dy);
      if (away >= 1) continue;
      let color: string = COLOR.night;
      if (away > 0.8) color = warp > 0.4 ? COLOR.ink : COLOR.gold;
      else {
        // rings falling into the depth, twisted a little
        const depth = loop(Math.log(away + 0.08) * 1.1 + time * 0.9 + (Math.atan2(dy, dx) * spin) / 6.283);
        const v = depth * depth * (0.7 + away * 1.6) + warp;
        const level = Math.floor(v + bayer((r.x + x) & 7, (r.y + y) & 7));
        color = [COLOR.night, COLOR.plum, COLOR.orange, COLOR.ink][Math.min(3, level)]!;
      }
      g.fillStyle = color;
      g.fillRect(r.x + x + torn, r.y + y, 1, 1);
    }
  }
}
