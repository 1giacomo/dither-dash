import type { Piece, PieceDef, Rect, Vec } from '../../core/types';
import { TILE } from '../../core/constants';
import { pieceRect } from '../../core/geometry';
import { bayer } from '../../design/dither';
import { noise } from '../../design/glitch';
import { COLOR, rgb } from '../../design/palette';
import { TUNING } from '../../motion/tuning';
import { box, param } from '../kit';
import { centerOf, loop } from './parts';

const middle = (p: Piece): Vec => { const r = pieceRect(p); return { x: r.x + r.w / 2, y: r.y + r.h / 2 }; };
/** Radius of the black disc as drawn. What kills is 2 px smaller. */
const discRadius = (p: Piece): number => Math.min(p.cols, p.rows) * TILE * 0.42;
const pullRadius = (p: Piece): number => Math.max(param(p, 'range', 4.5) * TILE, discRadius(p) + TILE);

const around = (c: Vec, r: number): Rect => ({ x: c.x - r, y: c.y - r, w: r * 2, h: r * 2 });

/**
 * Falls off smoothly to nothing at the edge of its range. Halfway in it is
 * about as strong as gravity: passing underneath makes a jump float further,
 * passing too close does not end well.
 */
export const blackhole: PieceDef = {
  type: 'gadget.blackhole', name: 'Black hole', role: 'gadget', danger: 0.7,
  size: { cols: 2, rows: 2 }, minSize: { cols: 1, rows: 1 }, maxSize: { cols: 4, rows: 4 },
  params: [
    { key: 'range', label: 'Pull range', min: 3, max: 7, step: 0.5, default: 4.5, unit: 'tiles' },
    { key: 'pull', label: 'Pull', min: 1.5, max: 5, step: 0.25, default: 3, unit: '× gravity' },
  ],
  reach: p => around(middle(p), pullRadius(p)),
  create: () => ({}),
  colliders: rt => [box(around(middle(rt.piece), discRadius(rt.piece) - 2), 'hazard', { round: true })],
  force: (rt, player) => {
    const m = middle(rt.piece), c = centerOf(player), x = m.x - c.x, y = m.y - c.y;
    const away = Math.sqrt(x * x + y * y), near = 1 - away / pullRadius(rt.piece);
    if (near <= 0 || away < 1) return null;
    const pull = (param(rt.piece, 'pull', 3) * TUNING.gravity * near * Math.sqrt(near)) / away;
    return { x: x * pull, y: y * pull };
  },

  draw: (g, rt, view) => {
    const m = middle(rt.piece), core = discRadius(rt.piece), far = pullRadius(rt.piece);
    const picture = paint(core, far, view.time * (view.calm ? 0.35 : 1), view.calm);
    g.drawImage(picture, Math.round(m.x) - picture.width / 2, Math.round(m.y) - picture.height / 2);
  },
};

// ── The picture ───────────────────────────────────────────────────────────
// Every pixel is worked out, so it is done 20 times a second at most, and
// black holes of the same size share it.

const FPS = 20, ARMS = 3;
/** From cool to hot. Index 0 is the darkness itself. */
const HEAT = [COLOR.night, COLOR.crimson, COLOR.red, COLOR.orange, COLOR.gold, COLOR.ink]
  .map(c => { const [r, gr, b] = rgb(c); return ((255 << 24) | (b << 16) | (gr << 8) | r) >>> 0; });

interface Picture {
  frame: number;
  g: CanvasRenderingContext2D;
  image: ImageData;
  pixels: Uint32Array;
  /** Per pixel: distance from the middle, and where it sits on the two sets of spiral arms. */
  away: Float32Array; arm: Float32Array; wisp: Float32Array;
}
const pictures = new Map<string, Picture>();

function prepare(core: number, far: number): Picture {
  const half = Math.ceil(far), size = half * 2, canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d')!, image = g.createImageData(size, size), n = size * size;
  const p: Picture = {
    frame: -1, g, image, pixels: new Uint32Array(image.data.buffer),
    away: new Float32Array(n), arm: new Float32Array(n), wisp: new Float32Array(n),
  };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = x + 0.5 - half, dy = y + 0.5 - half, i = y * size + x, away = Math.hypot(dx, dy), turn = Math.atan2(dy, dx);
    p.away[i] = away;
    p.arm[i] = turn * ARMS + Math.log(away / core + 0.2) * 5;
    p.wisp[i] = turn * 7 + Math.log(away / core + 0.2) * 14;
  }
  return p;
}

function paint(core: number, far: number, time: number, calm: boolean): HTMLCanvasElement {
  const key = `${core}/${far}/${calm}`, frame = Math.floor(time * FPS);
  let p = pictures.get(key);
  if (!p) pictures.set(key, p = prepare(core, far));
  if (p.frame === frame) return p.g.canvas;
  p.frame = frame;

  const size = p.image.width, half = size / 2, t = frame / FPS;
  const spin = t * 5, drift = t * 9;
  // the rim tears: single rows near the disc jump sideways
  const torn = (y: number): number => {
    if (calm || Math.abs(y - half) > core + 5) return 0;
    const row = y >> 1;
    return noise(frame >> 1, row) < 0.16 ? Math.round((noise(frame >> 1, row + 99) - 0.5) * core * 1.1) : 0;
  };
  for (let y = 0; y < size; y++) {
    const shift = torn(y);
    for (let x = 0; x < size; x++) {
      const at = y * size + Math.max(0, Math.min(size - 1, x - shift)), away = p.away[at]!, i = y * size + x;
      if (away < core) { p.pixels[i] = HEAT[0]!; continue; }
      const near = 1 - (away - core) / (far - core);
      if (near <= 0) { p.pixels[i] = 0; continue; }
      const grain = bayer(x & 7, y & 7);
      const arm = 0.5 + 0.5 * Math.cos(p.arm[at]! + spin), wisp = 0.5 + 0.5 * Math.cos(p.wisp[at]! + drift);
      const heat = away < core + 1.5 ? 5 : arm * arm * (0.7 + 0.5 * wisp) * near * near * 5.2 - 0.12;
      const level = Math.min(5, Math.floor(heat + grain));
      // between the arms the darkness leaks out
      p.pixels[i] = level > 0 ? HEAT[level]! : near ** 1.6 > grain ? HEAT[0]! : 0;
    }
  }
  p.g.putImageData(p.image, 0, 0);

  // single crumbs falling in, faster and faster
  for (let i = 0; i < 18; i++) {
    const life = loop(t * (0.22 + noise(i) * 0.16) + noise(i, 1));
    for (let tail = 3; tail >= 0; tail--) {
      const f = life - tail * 0.018;
      if (f < 0) continue;
      const away = core + (far - core) * (1 - f * f), turn = noise(i, 2) * 6.283 - 5 * f * f;
      p.g.fillStyle = tail === 0 ? COLOR.ink : tail === 1 ? COLOR.gold : COLOR.orange;
      p.g.fillRect(Math.floor(half + Math.cos(turn) * away), Math.floor(half + Math.sin(turn) * away), 1, 1);
    }
  }
  if (!calm) for (let i = 0; i < 3; i++) if (noise(frame, i + 300) < 0.3) {
    // streaks, as if the picture could not hold it
    const y = Math.floor(half + (noise(frame, i + 310) - 0.5) * 2 * (core + 3));
    const long = Math.floor(4 + noise(frame, i + 320) * core * 1.4), side = noise(frame, i + 330) < 0.5 ? -1 : 1;
    p.g.fillStyle = i === 0 ? COLOR.ink : COLOR.red;
    p.g.fillRect(Math.floor(half + side * core) - (side < 0 ? long : 0), y, long, 1);
  }
  return p.g.canvas;
}
