import type { Rect, Vec, View } from '../../core/types';
import { bayer } from '../../design/dither';
import { noise } from '../../design/glitch';
import { COLOR } from '../../design/palette';
import { T, type Theme } from '../../design/theme';
import { PLANK } from './common';
import { look, type Motif } from './material';

/**
 * How everything in this folder is drawn.
 *
 *   The world's (T)      edge, body, rim, tracks, chains, and marks for what is gone
 *   The same everywhere  machine parts: dark, with gold lamps and arrows.
 *                        Warnings: the edge breaks up into light and dark dashes
 */
type G = CanvasRenderingContext2D;

/** A filled box on whole pixels. */
export function px(g: G, color: string, x: number, y: number, w = 1, h = 1): void {
  g.fillStyle = color;
  g.fillRect(Math.round(x), Math.round(y), w, h);
}

/** Draw as if (x, y) were the corner of the picture. */
export function at(g: G, x: number, y: number, draw: () => void): void {
  g.save();
  g.translate(Math.round(x), Math.round(y));
  draw();
  g.restore();
}

/** On-off for warnings. People who ask for less motion see the "on" look all the time. */
export const blinkOn = (view: View, perSecond = 8): boolean =>
  view.calm || Math.floor(view.time * perSecond * 2) % 2 === 0;

/** −1, 0 or 1 px. */
export const shake = (view: View, seed: number): number =>
  view.calm ? 0 : Math.round((noise(Math.floor(view.time * 30), seed) - 0.5) * 2.6);

// ── Bodies ────────────────────────────────────────────────────────────────

/** edge: stand here. warn and flash: not for much longer. ghost: not yet. */
export type Edge = 'edge' | 'warn' | 'flash' | 'ghost';
/** The two halves of a flashing warning. */
export const warning = (view: View): Edge => (blinkOn(view, 5) ? 'warn' : 'flash');

/** Something made of upright columns, which is all that planks, blocks, stairs and turning bars need. */
export interface Shape {
  w: number;
  /** First and last + 1 filled row of a column. */
  top(x: number): number; bottom(x: number): number;
  /** Is this column's top something to stand on? */
  holds(x: number): boolean;
}
interface Dress {
  /** Tells neighbours apart. */
  seed?: number;
  edge?: Edge;
  /** 0 = whole … 1 = gone, full of holes in between. */
  wear?: number;
}

const edgeColor = (edge: Edge, x: number): string =>
  edge === 'edge' ? T.edge : edge === 'ghost' ? T.light : ((x >> 2) & 1) === (edge === 'warn' ? 0 : 1) ? COLOR.ink : COLOR.night;

/** Rim, body, edge. `body` gives the color of a pixel. */
export function paint(g: G, s: Shape, body: (x: number, y: number) => string, { edge = 'edge', wear = 0 }: Dress = {}): void {
  const run = (color: string, x: number, y: number, h: number, holes = wear) => {
    if (h <= 0) return;
    if (!holes) return px(g, color, x, y, 1, h);
    for (let i = y; i < y + h; i++) if (bayer(x & 7, i & 7) >= holes) px(g, color, x, i);
  };
  // where one can stand stays clear for as long as one can stand there
  const edgeWear = edge === 'ghost' ? wear : edge === 'edge' ? wear / 2 : 0;
  // a dark rim, so that it stands out from any sky. What is not there yet has none
  if (edge !== 'ghost') for (let x = -1; x <= s.w; x++) {
    const inside = x >= 0 && x < s.w, top = inside ? s.top(x) : 0, bottom = inside ? s.bottom(x) : 0;
    if (inside) { run(T.outline, x, top - 1, 1, edgeWear); run(T.outline, x, bottom, 1); }
    for (const n of [x - 1, x + 1]) {
      if (n < 0 || n >= s.w) continue;
      const from = s.top(n), to = s.bottom(n);
      if (!inside) { run(T.outline, x, from, to - from); continue; }
      run(T.outline, x, from, Math.min(to, top) - from);
      const below = Math.max(from, bottom);
      run(T.outline, x, below, to - below);
    }
  }
  for (let x = 0; x < s.w; x++) {
    const top = s.top(x), bottom = s.bottom(x), from = s.holds(x) ? top + 2 : top;
    if (from > top) run(edgeColor(edge, x), x, top, 2, edgeWear);
    for (let y = from; y < bottom;) {
      const color = body(x, y), start = y;
      while (++y < bottom && body(x, y) === color);
      // the bright edge is for standing, so its color is nowhere else
      run(color === T.edge && (edge === 'ghost' || from === top) ? T.light : color, x, start, y - start);
    }
  }
}

/** Room around a picture for the rim, grass and sagging clouds. */
const PAD = 4;
const pictures = new WeakMap<Theme, Map<string, HTMLCanvasElement>>();

/** Pixel by pixel is slow, so everything that looks the same twice is painted once per theme. */
function picture(key: string, w: number, h: number, draw: (g: G) => void): HTMLCanvasElement {
  let known = pictures.get(T);
  if (!known) pictures.set(T, known = new Map());
  let done = known.get(key);
  if (!done) {
    done = document.createElement('canvas');
    done.width = w + 2 * PAD; done.height = h + 2 * PAD;
    const g = done.getContext('2d')!;
    g.translate(PAD, PAD);
    draw(g);
    known.set(key, done);
  }
  return done;
}
/** Few enough that all of them can be kept. */
const tidy = ({ seed = 0, edge = 'edge', wear = 0 }: Dress): Required<Dress> =>
  ({ seed: seed % 4, edge, wear: Math.round(Math.max(0, Math.min(1, wear)) * 16) / 16 });
const name = (d: Required<Dress>): string => `${d.seed} ${d.edge} ${d.wear}`;

function plankPicture(w: number, dress: Dress): HTMLCanvasElement {
  const d = tidy(dress);
  return picture(`plank ${w} ${name(d)}`, w, PLANK, g => {
    const { plank: texture, sag, tuft } = look();
    paint(g, { w, top: () => 0, bottom: x => PLANK + (sag?.(x, w, false) ?? 0), holds: () => true },
      (x, y) => texture(x, y, w, PLANK, d.seed), d);
    if (tuft && d.edge === 'edge' && !d.wear) grass(g, w, () => 0, x => tuft(x, d.seed));
  });
}
function grass(g: G, w: number, top: (x: number) => number, high: (x: number) => number): void {
  for (let x = 1; x < w - 1; x++) if (high(x)) px(g, T.edge, x, top(x) - high(x), 1, high(x));
}

/** A thin platform at the corner of the picture. */
export const plank = (g: G, w: number, dress: Dress = {}): void => g.drawImage(plankPicture(w, dress), -PAD, -PAD);

/** `wide` px of a plank, starting at `from`, drawn at (x, y). For planks that come apart. */
export function plankPart(g: G, w: number, dress: Dress, from: number, wide: number, x: number, y: number): void {
  const all = plankPicture(w, dress);
  // the first and the last part bring their rim along
  const left = from === 0 ? PAD : 0, right = from + wide === w ? PAD : 0;
  g.drawImage(all, from + PAD - left, 0, wide + left + right, all.height,
    Math.round(x) - left, Math.round(y) - PAD, wide + left + right, all.height);
}

/** Lit from the left, unless it is soft. */
function sided(s: Shape, body: (x: number, y: number) => string): (x: number, y: number) => string {
  if (look().soft) return body;
  const open = (x: number, y: number) => x < 0 || x >= s.w || y < s.top(x) || y >= s.bottom(x);
  return (x, y) => {
    if (open(x + 1, y) || y === s.bottom(x) - 1) return T.dark;
    return open(x - 1, y) && y % 2 ? T.light : body(x, y);
  };
}

/** Any solid shape, at the corner of the picture. `key` says which shape it is. */
export function solid(g: G, key: string, h: number, s: Shape, motif: Motif, dress: Dress = {}, over?: (x: number, y: number, color: string) => string): void {
  const d = tidy(dress);
  g.drawImage(picture(`${key} ${s.w} ${h} ${motif} ${name(d)}`, s.w, h, own => {
    const { block: texture, tuft } = look(), body = sided(s, (x, y) => texture(x, y, s.w, h, d.seed, motif));
    paint(own, s, (x, y) => over ? over(x, y, texture(x, y, s.w, h, d.seed, motif)) : body(x, y), d);
    if (tuft && d.edge === 'edge' && !d.wear) grass(own, s.w, s.top, x => (s.holds(x) && s.top(x - 1) === s.top(x + 1) ? tuft(x, d.seed) : 0));
  }), -PAD, -PAD);
}

export const boxShape = (w: number, h: number): Shape => {
  const { sag } = look();
  return { w, top: () => 0, bottom: x => h + (h > 8 && w > 8 ? sag?.(x, w, true) ?? 0 : 0), holds: () => true };
};
/** A thick block at the corner of the picture. */
export const block = (g: G, w: number, h: number, motif: Motif, dress: Dress = {}): void =>
  solid(g, 'block', h, boxShape(w, h), motif, dress);

// ── Machine parts ─────────────────────────────────────────────────────────

const ARROW = {
  up: ['..#..', '.###.', '#####'], down: ['#####', '.###.', '..#..'],
  right: ['##.', '###', '##.'], left: ['.##', '###', '.##'],
} as const;
export type Direction = keyof typeof ARROW;

/** A tiny arrow around (x, y). */
export function arrow(g: G, way: Direction, x: number, y: number, color: string): void {
  const rows = ARROW[way], left = Math.round(x - rows[0].length / 2), top = Math.round(y - 1.5);
  rows.forEach((row, dy) => [...row].forEach((c, dx) => { if (c === '#') px(g, color, left + dx, top + dy); }));
}
/** Arrows on a dark plate around x, set into a plank: tells what it does before it does it. */
export function sign(g: G, x: number, ways: readonly Direction[], color: string = COLOR.gold): void {
  const wide = ways.length * 6 + (ways.length > 1 ? 0 : 1);
  px(g, COLOR.panel, x - wide / 2, 2, wide, PLANK - 2);
  ways.forEach((way, i) => arrow(g, way, x + (i - (ways.length - 1) / 2) * 6, 4, color));
}

/** The machine part things turn around or hang from. */
export function hub(g: G, x: number, y: number, light: string = COLOR.gold): void {
  at(g, x, y, () => {
    for (const [color, long, short] of [[T.outline, 5, 4], [T.line, 4, 3]] as const) {
      px(g, color, -short, -long, short * 2, long * 2);
      px(g, color, -long, -short, long * 2, short * 2);
    }
    px(g, COLOR.panel, -3, -3, 6, 6);
    px(g, light, -1, -1, 2, 2);
  });
}

// ── Tracks, chains and marks ──────────────────────────────────────────────

/** Calls `draw` every `gap` px on the way from a to b. */
function along(a: Vec, b: Vec, gap: number, draw: (x: number, y: number, i: number) => void): void {
  const steps = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / gap));
  for (let i = 0; i <= steps; i++) draw(a.x + ((b.x - a.x) * i) / steps, a.y + ((b.y - a.y) * i) / steps, i);
}
/** A dot of a track: the color of the world, with a bit of shadow for bright skies. */
export function dot(g: G, x: number, y: number): void {
  px(g, T.outline, x, y + 1);
  px(g, T.line, x, y);
}
/** Where something travels. */
export const track = (g: G, a: Vec, b: Vec): void => along(a, b, 4, (x, y) => dot(g, x, y));
/** The circle something travels on. */
export function ring(g: G, c: Vec, rx: number, ry: number): void {
  const dots = Math.round((rx + ry) * 0.6);
  for (let i = 0; i < dots; i++) {
    const a = (i / dots) * 2 * Math.PI;
    dot(g, c.x + Math.cos(a) * rx, c.y + Math.sin(a) * ry);
  }
}
/** A solid line with a dark one under it. */
export function wire(g: G, a: Vec, b: Vec): void {
  const straight = a.x === b.x || a.y === b.y;
  for (const [color, off] of [[T.outline, 1], [T.line, 0]] as const) {
    if (straight) px(g, color, Math.min(a.x, b.x) + off, Math.min(a.y, b.y) + off, Math.round(Math.abs(b.x - a.x)) + 1, Math.round(Math.abs(b.y - a.y)) + 1);
    else along(a, b, 1, (x, y) => px(g, color, x + off, y + off));
  }
}
/** What something hangs from. */
export function chain(g: G, a: Vec, b: Vec): void {
  along(a, b, 2, (x, y) => px(g, T.outline, x - 1, y - 1, 3, 2));
  along(a, b, 2, (x, y, i) => { if (i % 2) px(g, T.line, x, y - 1, 1, 2); else px(g, T.line, x - 1, y - 1, 2, 2); });
}

/** Four corners: something will be here, but it isn't now. */
export function corners(g: G, r: Rect, color: string = T.line): void {
  const x = Math.round(r.x), y = Math.round(r.y), w = Math.round(r.w), h = Math.round(r.h);
  // the dark side is outside, so that small ones stay open in the middle
  for (const [paint, out] of [[T.outline, 1], [color, 0]] as const) {
    for (const [cx, cy, sx, sy] of [[x, y, 1, 1], [x + w - 1, y, -1, 1], [x, y + h - 1, 1, -1], [x + w - 1, y + h - 1, -1, -1]] as const) {
      const fx = cx - out * sx, fy = cy - out * sy, long = Math.min(3, (w >> 1) - 1) + out;
      px(g, paint, Math.min(fx, fx + (long - 1) * sx), fy, long);
      px(g, paint, fx, Math.min(fy, fy + (1 + out) * sy), 1, 2 + out);
    }
  }
}
