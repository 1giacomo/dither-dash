import type { PieceDef, Piece, Rect } from '../../core/types';
import { STEP } from '../../core/constants';
import { overlaps, pieceRect, playerRect } from '../../core/geometry';
import { ditherRect } from '../../design/dither';
import { COLOR } from '../../design/palette';
import { T } from '../../design/theme';
import { param } from '../kit';
import { brightSky, drawChevron, launchFor } from './parts';

/** Seconds that the burst of a jump can be seen. */
const BURST = 0.4;

/** A little bigger than it looks: catching it should feel generous. */
const catchArea = (p: Piece): Rect => {
  const r = pieceRect(p);
  return { x: r.x - 3, y: r.y - 3, w: r.w + 6, h: r.h + 6 };
};

/**
 * Hangs in the air and lends one more jump: press jump while touching it.
 * It works through `force` alone. The player remembers a jump pressed in
 * mid-air for a moment (`buffer`), and that is what this piece answers to.
 */
export const refresher: PieceDef<{ wait: number; kick: boolean }> = {
  type: 'gadget.refresher', name: 'Air jump', role: 'gadget', danger: 0,
  size: { cols: 1, rows: 1 },
  params: [
    { key: 'height', label: 'Jump height', min: 2, max: 5, step: 0.25, default: 3.25, unit: 'tiles' },
    { key: 'recharge', label: 'Recharge time', min: 0.5, max: 6, step: 0.5, default: 2, unit: 's' },
  ],
  reach: catchArea,
  occupies: p => [pieceRect(p)],
  create: () => ({ wait: 0, kick: false }),
  colliders: () => [],
  step: (rt, dt, world) => {
    const s = rt.state, p = world.player;
    s.wait = Math.max(0, s.wait - dt);
    s.kick = s.wait === 0 && !p.dead && !p.grounded && p.coyote <= 0 && p.buffer > 0
      && overlaps(playerRect(p), catchArea(rt.piece));
    if (s.kick) s.wait = param(rt.piece, 'recharge', 2);
  },
  takesJump: (rt, p) => rt.state.wait === 0 && overlaps(playerRect(p), catchArea(rt.piece)),
  // one tick: whatever is missing to a fresh jump
  force: (rt, player) => rt.state.kick
    ? { x: 0, y: (-launchFor(param(rt.piece, 'height', 3.25)) - player.vy) / STEP }
    : null,

  draw: (g, rt, view) => {
    const r = pieceRect(rt.piece), recharge = param(rt.piece, 'recharge', 2), ready = rt.state.wait === 0;
    const full = 1 - rt.state.wait / recharge, day = brightSky();
    const bob = view.calm || !ready ? 0 : Math.round(Math.sin(view.time * 3 + rt.piece.id) * 1.4);
    const cx = r.x + 8, cy = r.y + 8 + bob;
    const pulse = view.calm ? 0.5 : 0.5 + 0.5 * Math.sin(view.time * 5);
    if (ready) for (let i = 2; i > 0; i--) {
      const h = 7 + i * 2;
      ditherRect(g, { x: cx - h + 2, y: cy - h, w: h * 2 - 4, h: h * 2 }, day ? T.line : COLOR.gold, 0.05 + pulse * 0.06);
      ditherRect(g, { x: cx - h, y: cy - h + 2, w: h * 2, h: h * 2 - 4 }, day ? T.line : COLOR.gold, 0.05 + pulse * 0.06);
    }
    const disc = (radius: number, y: number) => Math.round(Math.sqrt(Math.max(0, radius * radius - (y + 0.5) ** 2)));
    // a dark disc in a ring that fills up again from below, with a dark rim around it
    for (let y = -8; y < 8; y++) {
      const edge = disc(8, y), w = disc(7, y), inner = disc(5, y), filled = (7 - y) / 14 <= full;
      g.fillStyle = T.outline;
      g.fillRect(cx - edge, cy + y, edge * 2, 1);
      g.fillStyle = ready ? COLOR.gold : filled ? COLOR.orange : COLOR.line;
      g.fillRect(cx - w, cy + y, w * 2, 1);
      g.fillStyle = COLOR.night;
      g.fillRect(cx - inner, cy + y, inner * 2, 1);
    }
    const color = ready ? COLOR.ink : COLOR.line;
    drawChevron(g, cx - 1, cy - 2, 2, 0, color);
    drawChevron(g, cx - 1, cy + 2, 2, 0, color);
    const since = recharge - rt.state.wait;
    if (!ready && since < BURST) drawBurst(g, cx, cy, since / BURST, view.calm);
  },
};

/** The moment of the jump: a ring flies apart, and sparks shoot down where the player pushed off. */
function drawBurst(g: CanvasRenderingContext2D, cx: number, cy: number, way: number, calm: boolean): void {
  const radius = 8 + 13 * (1 - (1 - way) ** 2), thick = way < 0.5 ? 2 : 1;
  const ring = (at: number, color: string, gaps: number) => {
    g.fillStyle = color;
    for (let i = 0; i < 72; i++) {
      // the ring breaks into pieces instead of fading
      if (((i * 5) % 9) / 9 < gaps) continue;
      const turn = (i / 72) * Math.PI * 2;
      g.fillRect(Math.round(cx + Math.cos(turn) * at - 0.5), Math.round(cy + Math.sin(turn) * at - 0.5), thick, thick);
    }
  };
  const gaps = Math.max(0, way * 1.4 - 0.5);
  ring(radius + thick, T.outline, gaps);
  ring(radius, way < 0.35 ? COLOR.ink : way < 0.7 ? COLOR.gold : COLOR.orange, gaps);
  if (calm) return;
  for (let i = -2; i <= 2; i++) {
    const y = Math.round(cy + 8 + way * (17 - Math.abs(i) * 3)), x = Math.round(cx + i * (3 + way * 4)), long = Math.round(6 * (1 - way));
    if (long < 1) continue;
    g.fillStyle = T.outline;
    g.fillRect(x - 1, y - 1, 3, long + 2);
    g.fillStyle = i % 2 ? COLOR.gold : COLOR.ink;
    g.fillRect(x, y, 1, long);
  }
}
