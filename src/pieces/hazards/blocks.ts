/** Blocks one can stand on, until their spikes come out on top. */
import { pieceRect } from '../../core/geometry';
import type { ParamSpec, Piece, PieceDef, Rect } from '../../core/types';
import { ditherRamp } from '../../design/dither';
import { COLOR } from '../../design/palette';
import { box } from '../kit';
import { beat, blink, clocked, drawTeeth, PHASE, reader, speedOf, sum, WARN, type Clock } from './parts';

/** Darker than a platform. Gold on top only while it is safe to stand there. */
function drawBody(g: CanvasRenderingContext2D, r: Rect, edge: string | null): void {
  const y = Math.round(r.y);
  ditherRamp(g, { ...r, y }, [COLOR.red, COLOR.crimson, COLOR.night]);
  g.fillStyle = COLOR.night;
  g.fillRect(r.x, y + r.h - 1, r.w, 1);
  if (edge) {
    g.fillStyle = edge;
    g.fillRect(r.x, y, r.w, 2);
  }
}

// ── Flip block ────────────────────────────────────────────────────────────

const flipParams: ParamSpec[] = [
  { key: 'safe', label: 'Safe for', min: 1, max: 5, step: 0.1, default: 1.8, unit: 's' },
  { key: 'spiked', label: 'Spikes up for', min: 0.4, max: 3, step: 0.1, default: 1.2, unit: 's' },
  PHASE,
];
const num = reader(flipParams);
const TURN = 0.24;
/** Safe, about to turn, turning, spikes up, turning back. */
const rhythm = (p: Piece) => [num(p, 'safe'), WARN + 0.1, TURN, num(p, 'spiked'), TURN];
const WARNING = 1, TURNING = 2, SPIKED = 3;
const SPIKES = 6; // px of its height

/** 1 = spikes hang down, −1 = spikes point up, 0 = edge on. */
function side(p: Piece, t: number): number {
  const { step, u } = beat(t, rhythm(p));
  if (step <= WARNING) return 1;
  return step === SPIKED ? -1 : Math.cos(Math.PI * (step === TURNING ? u : 1 + u));
}
/** The body makes room for the spikes: at the top of its tiles when they hang, lower when they stand up. */
const bodyTop = (p: Piece, t: number) => pieceRect(p).y + (SPIKES * (1 - side(p, t))) / 2;

export const flipblock: PieceDef<Clock> = {
  type: 'hazard.flipblock', name: 'Flip block', role: 'hazard', danger: 0.4,
  size: { cols: 2, rows: 1 }, minSize: { cols: 1, rows: 1 }, maxSize: { cols: 5, rows: 1 }, params: flipParams,
  reach: pieceRect,
  ...clocked(p => sum(rhythm(p))),
  colliders: rt => {
    const p = rt.piece, t = rt.state.t, r = pieceRect(p), y = bodyTop(p, t), h = r.h - SPIKES, now = side(p, t);
    const list = [box({ ...r, y, h }, 'solid', { vy: speedOf(s => bodyTop(p, s), t) })];
    const tall = (SPIKES - 1) * Math.abs(now);
    if (tall > 1.5) list.push(box({ x: r.x + 3, y: now > 0 ? y + h : y - tall, w: r.w - 6, h: tall }, 'hazard', { part: 1 }));
    return list;
  },
  draw: (g, rt, view) => {
    const p = rt.piece, t = rt.state.t, r = pieceRect(p), { step } = beat(t, rhythm(p)), now = side(p, t);
    const h = r.h - SPIKES, y = Math.round(bodyTop(p, t)), tall = Math.round(SPIKES * Math.abs(now));
    const warning = step === WARNING, shake = warning && !view.calm ? Math.floor(view.time * 24) % 2 : 0;
    g.translate(shake, 0);
    if (tall > 0) {
      g.save();
      if (now > 0) g.transform(1, 0, 0, -1, 0, y + h);
      else g.translate(0, y);
      drawTeeth(g, r.x, 0, r.w, tall, view);
      g.restore();
    }
    drawBody(g, { ...r, y, h }, step === 0 ? COLOR.gold : warning ? (blink(view) ? COLOR.ink : COLOR.red) : null);
    // two pins it turns on
    g.fillStyle = warning ? COLOR.ink : COLOR.night;
    g.fillRect(r.x + 2, y + h / 2, 2, 2);
    g.fillRect(r.x + r.w - 4, y + h / 2, 2, 2);
  },
};

// ── Trap block ────────────────────────────────────────────────────────────

const trapParams: ParamSpec[] = [
  { key: 'fuse', label: 'Time to get off', min: 0.4, max: 2, step: 0.1, default: 0.6, unit: 's' },
  { key: 'out', label: 'Spikes out for', min: 0.4, max: 3, step: 0.1, default: 0.9, unit: 's' },
];
const trap = reader(trapParams);
const trapRhythm = (p: Piece) => [trap(p, 'fuse'), 0.06, trap(p, 'out'), 0.2];
const FUSE = 0;
const TRAP_SPIKES = 9; // px above its tiles

/** `since` counts the seconds after somebody stepped on it. −1 = waiting. */
type Trap = { since: number };

function sprung(p: Piece, since: number): number {
  if (since < 0) return 0;
  const { step, u } = beat(since, trapRhythm(p));
  return step === FUSE ? 0 : step === 1 ? u : step === 2 ? 1 : 1 - u;
}

/** Harmless until stepped on. Then there is just enough time to jump off. */
export const trapblock: PieceDef<Trap> = {
  type: 'hazard.trapblock', name: 'Trap block', role: 'hazard', danger: 0.35,
  size: { cols: 2, rows: 1 }, minSize: { cols: 1, rows: 1 }, maxSize: { cols: 5, rows: 1 }, params: trapParams,
  reach: p => { const r = pieceRect(p); return { ...r, y: r.y - TRAP_SPIKES, h: r.h + TRAP_SPIKES }; },
  create: () => ({ since: -1 }),
  step: (rt, dt) => {
    const s = rt.state;
    if (s.since >= 0) s.since += dt;
    if (s.since >= sum(trapRhythm(rt.piece))) s.since = -1;
  },
  onContact: (rt, contact) => {
    if (contact.side === 'bottom' && rt.state.since < 0) rt.state.since = 0;
  },
  colliders: rt => {
    const p = rt.piece, r = pieceRect(p), list = [box(r, 'solid')], tall = (TRAP_SPIKES - 2) * sprung(p, rt.state.since);
    if (tall > 2) list.push(box({ x: r.x + 3, y: r.y - tall, w: r.w - 6, h: tall }, 'hazard', { part: 1 }));
    return list;
  },
  draw: (g, rt, view) => {
    const p = rt.piece, r = pieceRect(p), { since } = rt.state, now = sprung(p, since);
    const lit = since >= 0 && beat(since, trapRhythm(p)).step === FUSE;
    const shown = lit ? 3 : TRAP_SPIKES * now;
    if (shown > 0) drawTeeth(g, r.x, r.y, r.w, TRAP_SPIKES, view, { sunk: TRAP_SPIKES - shown });
    drawBody(g, r, since < 0 ? COLOR.gold : lit ? (blink(view) ? COLOR.ink : COLOR.red) : null);
    // slots in the edge and teeth painted on the front give it away
    for (let x = r.x; x < r.x + r.w; x += 8) {
      g.fillStyle = COLOR.night;
      g.fillRect(x + 3, r.y, 2, 4);
      g.fillStyle = lit ? COLOR.ink : COLOR.red;
      for (let i = 0; i < 3; i++) g.fillRect(x + 3 - i, r.y + 7 + i, 2 + i * 2, 1);
    }
  },
};
