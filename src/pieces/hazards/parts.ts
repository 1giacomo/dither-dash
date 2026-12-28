/**
 * What the hazards share: rhythm, direction and hard-pixel drawing.
 *
 * Two conventions hold for the whole folder:
 *   rot    says where a piece points: 0 up, 1 right, 2 down, 3 left.
 *   range  is how many tiles it reaches beyond its own.
 *
 * Danger is red with near-white tips in every world. Only what is harmless
 * takes the colors of the map: T.edge where one can stand, T.line for tracks,
 * arms and chains. The dark rim is added around everything by `rimmed`.
 */
import { STEP, TILE } from '../../core/constants';
import type { Collider, ParamSpec, Piece, PieceDef, PieceState, Rect, Rot, Vec, View } from '../../core/types';
import { bayer } from '../../design/dither';
import { noise } from '../../design/glitch';
import { COLOR } from '../../design/palette';
import { T } from '../../design/theme';
import { box } from '../kit';

type G = CanvasRenderingContext2D;

// ── Rhythm ────────────────────────────────────────────────────────────────

/** Seconds of warning before anything turns deadly. */
export const WARN = 0.5;

/** The only state most hazards need: seconds since the start, plus their offset. */
export type Clock = { t: number };

export const PHASE: ParamSpec = { key: 'phase', label: 'Start offset', min: 0, max: 0.95, step: 0.05, default: 0, unit: 'of a round' };

/** Reads a piece's numbers and falls back to the defaults in its specs. */
export const reader = (specs: readonly ParamSpec[]) => (p: Piece, key: string): number =>
  p.params[key] ?? specs.find(s => s.key === key)!.default;

/** For pieces that only depend on time. `round` is how long one full round takes. */
export const clocked = (round: (p: Piece) => number): Pick<PieceDef<Clock>, 'create' | 'step'> => ({
  create: p => ({ t: (p.params.phase ?? 0) * round(p) }),
  step: (rt, dt) => { rt.state.t += dt; },
});

export const sum = (list: readonly number[]): number => list.reduce((a, b) => a + b, 0);

/** Where a repeating sequence of steps is: which step, seconds since it began, and 0…1 through it. */
export function beat(t: number, steps: readonly number[]): { step: number; since: number; u: number } {
  const round = sum(steps);
  let since = ((t % round) + round) % round, step = 0;
  while (step < steps.length - 1 && since >= steps[step]!) since -= steps[step++]!;
  return { step, since, u: Math.min(1, since / steps[step]!) };
}

/** True speed of something whose place depends on time: exactly what it moved in the last tick. */
export const speedOf = (place: (t: number) => number, t: number): number => (place(t) - place(t - STEP)) / STEP;

// ── Direction ─────────────────────────────────────────────────────────────

/**
 * A box in front of a piece: from `from` to `to` px away from the side it rests
 * on, in the direction it points, and `inset` px narrower on both sides.
 */
export function ahead(r: Rect, rot: Rot, from: number, to: number, inset: number): Rect {
  if (rot % 2) return { x: rot === 1 ? r.x + from : r.x + r.w - to, y: r.y + inset, w: to - from, h: r.h - 2 * inset };
  return { x: r.x + inset, y: rot === 2 ? r.y + from : r.y + r.h - to, w: r.w - 2 * inset, h: to - from };
}

/** How long the side it rests on is. */
export const along = (r: Rect, rot: Rot): number => (rot % 2 ? r.h : r.w);
/** How far its own tiles stick out from that side. */
export const depth = (r: Rect, rot: Rot): number => (rot % 2 ? r.w : r.h);

/** Turn the canvas so the piece can be drawn as if it pointed up: (0, 0) is the middle of its base, up is −y. */
export function upright(g: G, r: Rect, rot: Rot): void {
  const base = ahead(r, rot, 0, 0, 0), [c, s] = [[1, 0], [0, 1], [-1, 0], [0, -1]][rot]!;
  // whole numbers instead of rotate(), so pixels stay hard
  g.transform(c!, s!, -s!, c!, base.x + base.w / 2, base.y + base.h / 2);
}

/** A deadly circle around a point. */
export const disc = (at: Vec, size: number, part = 0): Collider =>
  box({ x: at.x - size / 2, y: at.y - size / 2, w: size, h: size }, 'hazard', { part, round: true });

export const around = (at: Vec, radius: number): Rect =>
  ({ x: at.x - radius, y: at.y - radius, w: radius * 2, h: radius * 2 });

export const middle = (r: Rect): Vec => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

/** The smallest box around both. */
export function union(a: Rect, b: Rect): Rect {
  const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
}

// ── Drawing ───────────────────────────────────────────────────────────────

/** Every sprite's shape, 1 px bigger on each side, in one color. Made once per color and kept. */
const shapes = new WeakMap<HTMLCanvasElement, Map<string, HTMLCanvasElement>>();
function shapeOf(picture: HTMLCanvasElement, color: string): HTMLCanvasElement {
  let known = shapes.get(picture);
  if (!known) shapes.set(picture, known = new Map());
  let c = known.get(color);
  if (!c) {
    c = document.createElement('canvas');
    c.width = picture.width + 2; c.height = picture.height + 2;
    const g = c.getContext('2d')!;
    for (const [x, y] of [[1, 0], [2, 1], [1, 2], [0, 1]] as const) g.drawImage(picture, x, y);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = color;
    g.fillRect(0, 0, c.width, c.height);
    known.set(color, c);
  }
  return c;
}

/**
 * A pen that knows one color and paints everything 1 px bigger. It has only
 * what hazards draw with: boxes, sprites, whole-pixel moves and clipping.
 */
class RimPen {
  constructor(private g: G, private color: string) { g.fillStyle = color; }
  set fillStyle(_: unknown) { /* always the rim's color */ }
  fillRect(x: number, y: number, w: number, h: number): void {
    if (w <= 0 || h <= 0) return; // nothing stays nothing
    this.g.fillRect(x - 1, y, w + 2, h);
    this.g.fillRect(x, y - 1, w, h + 2);
  }
  drawImage(picture: HTMLCanvasElement, x: number, y: number): void { this.g.drawImage(shapeOf(picture, this.color), x - 1, y - 1); }
  createPattern(picture: HTMLCanvasElement, repeat: string) { return this.g.createPattern(picture, repeat); }
  save(): void { this.g.save(); }
  restore(): void { this.g.restore(); }
  translate(x: number, y: number): void { this.g.translate(x, y); }
  scale(x: number, y: number): void { this.g.scale(x, y); }
  transform(a: number, b: number, c: number, d: number, e: number, f: number): void { this.g.transform(a, b, c, d, e, f); }
  beginPath(): void { this.g.beginPath(); }
  rect(x: number, y: number, w: number, h: number): void { this.g.rect(x, y, w, h); }
  clip(): void { this.g.clip(); }
}

/** Draw something with a 1 px dark rim, so that it stands out from any sky. Draws it twice: larger and dark, then as it is. */
export function withRim(g: G, draw: (g: G) => void): void {
  g.save();
  draw(new RimPen(g, T.outline) as unknown as G);
  g.restore();
  draw(g);
}

/** The same piece with a rim around everything it draws. */
export const rimmed = <S extends PieceState>(def: PieceDef<S>): PieceDef<S> => ({
  ...def,
  draw: (g, rt, view) => withRim(g, pen => def.draw(pen, rt, view)),
});

/** Danger flickers: near white, dropping to red now and then. Steady when calm. */
export const hot = (view: View, seed: number): string =>
  view.calm || noise(Math.floor(view.time * 12), seed) > 0.18 ? COLOR.ink : COLOR.red;

/** On and off a few times per second, for warnings. Always on when calm. */
export const blink = (view: View): boolean => view.calm || view.time * 7 % 1 < 0.6;

/**
 * The edge of a block that is about to turn on you: red, flashing near white.
 * Steady red when calm: some worlds have a white edge, so white would not be a warning.
 */
export const alarm = (view: View): string => (!view.calm && blink(view) ? COLOR.ink : COLOR.red);

export function dot(g: G, x: number, y: number, size: number, color: string): void {
  g.fillStyle = color;
  g.fillRect(Math.round(x - size / 2), Math.round(y - size / 2), size, size);
}

const sprites = new Map<string, HTMLCanvasElement>();

/** A small picture made pixel by pixel, painted once and kept. */
export function sprite(key: string, w: number, h: number, paint: (x: number, y: number) => string | null): HTMLCanvasElement {
  let c = sprites.get(key);
  if (!c) {
    c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d')!;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const color = paint(x, y);
      if (color) { g.fillStyle = color; g.fillRect(x, y, 1, 1); }
    }
    sprites.set(key, c);
  }
  return c;
}

/** Draw a sprite centered on a point. */
export const stamp = (g: G, picture: HTMLCanvasElement, at: Vec): void =>
  g.drawImage(picture, Math.round(at.x - picture.width / 2), Math.round(at.y - picture.height / 2));

/** Pick from `colors` like a gradient, dithered. */
export const mix = (colors: readonly string[], v: number, x: number, y: number): string =>
  colors[Math.max(0, Math.min(colors.length - 1, Math.floor(v + bayer(x & 7, y & 7))))]!;

/**
 * A row of teeth pointing up from `base`, two per tile. `sunk` px of them are
 * still in the ground. Dull teeth don't hurt right now.
 */
export function drawTeeth(
  g: G, x: number, base: number, long: number, tall: number,
  view: View, { sunk = 0, dull = false } = {},
): void {
  const wide = TILE / 2;
  for (let n = 0; n < Math.round(long / wide); n++) {
    const high = n % 2 ? tall : Math.round(tall * 0.8), mid = x + n * wide + wide / 2, tip = hot(view, n * 7 + x);
    for (let i = Math.round(sunk); i < high; i++) {
      const half = Math.max(1, Math.round((wide / 2) * (1 - i / high))), y = base - 1 - (i - Math.round(sunk));
      const sharp = !dull && i >= high - Math.max(2, Math.round(high * 0.3));
      g.fillStyle = sharp ? tip : dull ? COLOR.crimson : COLOR.red;
      g.fillRect(mid - half, y, half, 1);
      if (i === high - 1) continue; // ends in a single pixel
      g.fillStyle = sharp ? tip : dull ? COLOR.plum : COLOR.crimson;
      g.fillRect(mid, y, half, 1);
    }
  }
}

/** Links from one point to another. Harmless, so it has the color of the map. */
export function drawChain(g: G, a: Vec, b: Vec): void {
  const long = Math.hypot(b.x - a.x, b.y - a.y), links = Math.max(1, Math.round(long / 4));
  for (let i = 0; i <= links; i++) {
    dot(g, a.x + ((b.x - a.x) * i) / links, a.y + ((b.y - a.y) * i) / links, i % 2 ? 2 : 3, T.line);
  }
}

const SPIN_FRAMES = 4;

/** A spinning saw blade. */
export function drawBlade(g: G, at: Vec, size: number, view: View, reverse = false): void {
  const R = size / 2, teeth = Math.max(7, Math.round(size * 0.45));
  // half a tooth per frame at most, so the eye can follow it
  const frame = Math.floor(view.time * (view.calm ? 6 : 24)) % SPIN_FRAMES;
  stamp(g, sprite(`blade/${size}/${reverse}/${frame}`, size, size, (x, y) => {
    const dx = (x + 0.5 - R) * (reverse ? -1 : 1), dy = y + 0.5 - R, r = Math.hypot(dx, dy);
    const turn = (Math.atan2(dy, dx) / (2 * Math.PI) + 1) * teeth - frame / SPIN_FRAMES;
    const rim = R - (turn - Math.floor(turn)) * Math.max(2, R * 0.24);
    if (r > rim) return null;
    if (r > rim - Math.max(1.3, R * 0.13)) return COLOR.ink;
    if (r < Math.max(1.2, R * 0.13)) return COLOR.ink;
    if (r < R * 0.32) return COLOR.night;
    if (r < R * 0.42) return COLOR.red;
    return mix([COLOR.crimson, COLOR.red], (r / R - 0.42) * 2.4, x, y);
  }), at);
}

/** A dark machine block with a red frame. The bright edge says you can stand on it. */
export function drawCasing(g: G, r: Rect, safeOnTop: boolean): void {
  const x = Math.round(r.x), y = Math.round(r.y);
  g.fillStyle = COLOR.crimson;
  g.fillRect(x, y, r.w, r.h);
  g.fillStyle = COLOR.night;
  g.fillRect(x + 1, y + 1, r.w - 2, r.h - 2);
  if (safeOnTop) {
    g.fillStyle = T.edge;
    g.fillRect(x, y, r.w, 2);
  }
}
