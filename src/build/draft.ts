import { HEIGHT, STEP, WIDTH } from '../core/constants';
import { pieceRect } from '../core/geometry';
import type { Level, Piece, PieceRuntime, View, World } from '../core/types';
import { ditherPattern } from '../design/dither';
import { COLOR } from '../design/palette';
import { T } from '../design/theme';
import { makePiece, pieceDef } from '../pieces';
import { createWorld, stepPieces } from '../sim/world';

type G = CanvasRenderingContext2D;

/** One piece all alone, moving like in the game. */
export class Alone {
  private world: World | null = null;
  private rt: PieceRuntime | null = null;
  private key = '';
  private owed = 0;

  set({ proof: _, teams: __, ...level }: Level, piece: Piece): this {
    const key = `${level.mapId} ${JSON.stringify(piece)}`;
    if (key === this.key) return this;
    this.key = key;
    this.world = createWorld({ ...level, pieces: [piece] });
    // nothing to react to
    this.world.base = [];
    this.world.player.x = this.world.player.y = -9999;
    this.rt = this.world.pieces[0] ?? null;
    return this;
  }
  step(dt: number): this {
    if (!this.world) return this;
    this.owed = Math.min(0.1, this.owed + dt);
    while (this.owed >= STEP) { this.owed -= STEP; stepPieces(this.world); }
    return this;
  }
  draw(g: G, view: View): void {
    if (!this.rt) return;
    g.save();
    this.rt.def.draw(g, this.rt, view);
    g.restore();
  }
}

/** The part of a provisional piece that is there, and that part in the band of light that climbs over it. */
const THERE = 0.5, LIT = 0.88;
/** The band: how high it is, how fast it climbs in px/s, and how far it is to the next one. */
const BAND = 5, CLIMB = 34, APART = 46;
/** Dashes around it: how long, and how fast they run, in px and px/s. */
const DASH = 4, RUN = 14;

/** Canvases as big as the level, made once. */
const sheets: G[] = [];
function sheet(i: number): G {
  const g = sheets[i] ??= Object.assign(document.createElement('canvas'), { width: WIDTH, height: HEIGHT }).getContext('2d')!;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-over';
  g.clearRect(0, 0, WIDTH, HEIGHT);
  return g;
}

let stripes: CanvasPattern | null = null, stripesOf = '';
/** Slanted stripes of light and dark: along an outline they are running dashes. */
function dashes(g: G, color: string): CanvasPattern {
  const key = `${color} ${T.outline}`;
  if (stripes && stripesOf === key) return stripes;
  const size = DASH * 2, tile = Object.assign(document.createElement('canvas'), { width: size, height: size }), t = tile.getContext('2d')!;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    t.fillStyle = (x + y) % size < DASH ? color : T.outline;
    t.fillRect(x, y, 1, 1);
  }
  stripesOf = key;
  return stripes = g.createPattern(tile, 'repeat')!;
}

/**
 * Something that is not there yet. Every second pixel of it is missing, a band of
 * light climbs over it, and dashes run around its true shape. Put down, it is
 * simply the piece: nothing else in the game looks like this. `ok` false: it can't be put here.
 */
export function drawDraft(g: G, alone: Alone, view: View, ok = true): void {
  const now = view.calm ? 0 : view.time, piece = sheet(0), rim = sheet(1), holes = sheet(2);
  alone.draw(piece, view);

  // the outline: the shape moved a little to all sides, without the shape itself
  for (let x = -2; x <= 2; x++) for (let y = -2; y <= 2; y++) if (Math.abs(x) + Math.abs(y) === 2) rim.drawImage(piece.canvas, x, y);
  rim.globalCompositeOperation = 'destination-out';
  rim.drawImage(piece.canvas, 0, 0);
  rim.globalCompositeOperation = 'source-in';
  rim.fillStyle = dashes(rim, ok ? COLOR.gold : COLOR.red);
  const run = Math.floor(now * RUN) % (DASH * 2);
  rim.translate(run, 0);
  rim.fillRect(-run, 0, WIDTH, HEIGHT);

  if (!ok) {
    piece.globalCompositeOperation = 'source-atop';
    piece.fillStyle = COLOR.crimson;
    piece.fillRect(0, 0, WIDTH, HEIGHT);
  }
  holes.fillStyle = ditherPattern(holes, COLOR.night, THERE);
  holes.fillRect(0, 0, WIDTH, HEIGHT);
  if (!view.calm && ok) {
    holes.fillStyle = ditherPattern(holes, COLOR.night, LIT);
    for (let y = HEIGHT + APART - (Math.floor(now * CLIMB) % APART); y > -BAND; y -= APART) holes.fillRect(0, y, WIDTH, BAND);
  }
  piece.globalCompositeOperation = 'destination-in';
  piece.drawImage(holes.canvas, 0, 0);

  g.drawImage(piece.canvas, 0, 0);
  g.drawImage(rim.canvas, 0, 0);
}

const icons = new Map<string, Alone>();
/** A piece in a box around this point, as big as it fits in whole steps. */
export function drawIcon(g: G, level: Level, type: string, cx: number, cy: number, w: number, h: number, view: View, dt: number): void {
  let one = icons.get(type);
  if (!one) icons.set(type, one = new Alone());
  const { rotations } = pieceDef(type), rot = rotations && !rotations.includes(0) ? rotations[0]! : 0;
  const made = makePiece(type, 1, 20, 10, rot), piece = rot % 2 ? { ...made, cols: made.rows, rows: made.cols } : made, own = pieceRect(piece);
  // whole steps keep the pixels square
  const small = Math.max(1, Math.ceil(Math.max(own.w / w, own.h / h)));
  g.save();
  g.beginPath(); g.rect(Math.round(cx - w / 2) - 2, Math.round(cy - h / 2) - 2, w + 4, h + 4); g.clip();
  g.translate(Math.round(cx), Math.round(cy));
  g.scale(1 / small, 1 / small);
  g.translate(-Math.round(own.x + own.w / 2), -Math.round(own.y + own.h / 2));
  one.set(level, piece).step(dt).draw(g, view);
  g.restore();
}
