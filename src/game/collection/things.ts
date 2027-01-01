import { CHARACTERS, CREATURES, drawWin } from '../../characters';
import { drawDanceOf } from '../../characters/dance';
import { HEIGHT, PLAYER_H, PLAYER_W, STEP, WIDTH } from '../../core/constants';
import { pieceRect } from '../../core/geometry';
import type { Level, PlayerState, View } from '../../core/types';
import { placed } from '../../editor/edit';
import { MAPS } from '../../maps';
import { drawPiece, pieceDef } from '../../pieces';
import { createPlayer, createWorld, stepPieces } from '../../sim/world';
import { ABOUT } from './about';
import type { Part } from './groups';

export type G = CanvasRenderingContext2D;
/** Never read its pixels back while somebody looks: every dithered row would then be drawn without the graphics card, a hundred times slower. */
export function canvasOf(w: number, h: number): G {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const g = canvas.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  return g;
}

/** 'still' never changes. 'dance': the chosen one. A number: seconds since they were picked to play as. */
export type How = 'still' | 'idle' | 'dance' | number;
/** A character or a piece in a small picture. Its feet are in the middle of row `feet`. */
export interface Thing {
  id: string;
  name: string; about: string;
  w: number; h: number; feet: number;
  draw(g: G, view: View, how: How): void;
}
const STILL: View = { time: 0.5, calm: true };

// ── Characters ────────────────────────────────────────────────────────────

const STANDING: PlayerState = { ...createPlayer({ x: -PLAYER_W / 2, y: -PLAYER_H }), grounded: true };
const PERSON = { w: 64, h: 44, feet: 36 };

function personOf(id: string): Thing {
  const character = CHARACTERS.find(c => c.id === id)!, creature = CREATURES.find(c => c.id === id)!;
  return {
    id, name: character.name, about: ABOUT.people[id] ?? '', ...PERSON,
    draw(g, view, how) {
      g.save();
      g.translate(PERSON.w / 2, PERSON.feet);
      if (typeof how === 'number') drawWin(g, character, STANDING.x, STANDING.y, how, view);
      else if (how === 'dance') drawDanceOf(g, creature, STANDING.x, STANDING.y, 1, view);
      else character.draw(g, STANDING, how === 'still' ? STILL : view);
      g.restore();
    },
  };
}

// ── Pieces ────────────────────────────────────────────────────────────────

const PIECE = { w: 44, h: 32 };
/** They are drawn far beyond their own tiles, and shown as a whole however small that gets: so many pixels to every side. */
const WHOLE: Readonly<Record<string, number>> = { 'gadget.blackhole': 84 };
/** They go so far that they would leave the picture. They stay in the middle, and their track runs by. */
const TRAVELS: ReadonlySet<string> = new Set(['platform.moving']);
/** Ticks for one picture at most: after a break it goes on where it was. */
const TICKS = 12;

/**
 * Draw `full` so many times smaller, with one of every `small` × `small`
 * pixels, because small pictures are never blended. Around `full` is a margin
 * of `small`. `thin`: ropes and spokes would fall apart, so where nothing is
 * left, whatever is beside it counts.
 */
function drawThinned(g: G, full: HTMLCanvasElement, w: number, h: number, small: number, thin: boolean): void {
  // the first one is drawn last, on top. Aimed at the middle of its pixel, so that no other can be meant
  for (let i = thin ? small * small - 1 : 0; i >= 0; i--) g.drawImage(full, small / 2 + 0.5 + (i % small), small / 2 + 0.5 + Math.floor(i / small), w * small, h * small, 0, 0, w, h);
}

/** A piece with its default settings, moving like in the game. */
function pieceOf(type: string): Thing {
  const { w, h } = PIECE, def = pieceDef(type), map = MAPS[0]!;
  const empty: Level = { mapId: map.id, seed: 0, difficulty: 0, start: map.starts[0]!, goal: map.goals[0]!, pieces: [] };
  const { level } = placed(empty, type, { x: WIDTH / 2, y: HEIGHT / 2 }), piece = level.pieces[0]!, world = createWorld(level), rt = world.pieces[0]!;
  // all alone: nothing to react to
  world.base = [];
  world.player.x = world.player.y = -9999;

  const own = pieceRect(piece), reach = def.reach(piece), seen = reach.w <= w && reach.h <= h ? reach : own;
  // whole steps keep the pixels square
  const small = Math.max(1, Math.ceil(Math.max((WHOLE[type] ?? own.w) / w, (WHOLE[type] ?? own.h) / h))), big = small === 1 && seen.w * 2 <= w && seen.h * 2 <= h ? 2 : 1;
  const full = small > 1 ? canvasOf((w + 2) * small, (h + 2) * small) : null;
  const where = () => def.colliders(rt)[0]!, from = TRAVELS.has(type) ? { x: where().x, y: where().y } : null;
  let last = 0;
  return {
    id: type, name: def.name, about: ABOUT.pieces[type] ?? '', w, h, feet: h,
    draw(g, view, how) {
      if (how !== 'still' && !view.calm) for (let i = Math.min(TICKS, Math.round((view.time - last) / STEP)); i > 0; i--) stepPieces(world);
      if (how !== 'still') last = view.time;
      const to = full ?? g, [dx, dy] = from ? [where().x - from.x, where().y - from.y] : [0, 0];
      to.save();
      if (full) { full.clearRect(0, 0, (w + 2) * small, (h + 2) * small); full.translate(small, small); }
      to.beginPath(); to.rect(0, 0, w * small, h * small); to.clip();
      to.translate(Math.round((w * small) / 2), Math.round((h * small) / 2));
      to.scale(big, big);
      to.translate(-Math.round(seen.x + seen.w / 2 + dx), -Math.round(seen.y + seen.h / 2 + dy));
      drawPiece(to, rt, how === 'still' ? STILL : view);
      to.restore();
      if (full) drawThinned(g, full.canvas, w, h, small, type.startsWith('platform.'));
    },
  };
}

const things = new Map<string, Thing>();
/** Set up when it is first shown. */
export function thingOf(part: Part, id: string): Thing {
  let thing = things.get(id);
  if (!thing) things.set(id, thing = part === 'people' ? personOf(id) : pieceOf(id));
  return thing;
}

// ── Pictures of them ──────────────────────────────────────────────────────

const pens = new Map<string, G>();
/** What it looks like right now. Only good until the next one of the same size is painted. */
export function paintedOf(t: Thing, view: View, how: How): G {
  const size = `${t.w} ${t.h}`;
  let pen = pens.get(size);
  if (!pen) pens.set(size, pen = canvasOf(t.w, t.h));
  pen.clearRect(0, 0, t.w, t.h);
  t.draw(pen, view, how);
  return pen;
}

const shapes = new Map<string, HTMLCanvasElement>();
/** Only the shape, in one color. Painted once: it stands still. */
export function shapeOf(t: Thing, color: string): HTMLCanvasElement {
  const key = `${t.id} ${color}`;
  let done = shapes.get(key);
  if (!done) {
    const g = canvasOf(t.w, t.h);
    t.draw(g, STILL, 'still');
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = color;
    g.fillRect(0, 0, t.w, t.h);
    shapes.set(key, done = g.canvas);
  }
  return done;
}

/** How often a picture is painted again while nobody has chosen it, in seconds, and how many of them for one picture of the screen. */
const AGAIN = 0.1, AT_ONCE = 9;
const pictures = new Map<string, { g: G; at: number }>();
let left = 0;
/** A new picture of the screen begins. */
export const newFrame = (): void => { left = AT_ONCE; };
/** What it looks like while it just stands there. Not everybody who shows it has the same clock. */
export function pictureOf(t: Thing, view: View): HTMLCanvasElement {
  let p = pictures.get(t.id);
  if (!p) pictures.set(t.id, p = { g: canvasOf(t.w, t.h), at: -1 });
  if (p.at < 0 || (Math.abs(view.time - p.at) > AGAIN && !view.calm && left > 0)) {
    left--;
    p.at = view.time;
    p.g.clearRect(0, 0, t.w, t.h);
    t.draw(p.g, view, 'idle');
  }
  return p.g.canvas;
}

/** How far a thing really reaches to both sides of its feet and up, and how many empty rows are below it. In its own pixels. */
export interface Reach { left: number; right: number; up: number; gap: number }
const reaches = new Map<string, Reach>();
export function reachOf(t: Thing): Reach {
  let r = reaches.get(t.id);
  if (!r) {
    const { data } = shapeOf(t, '#000000').getContext('2d')!.getImageData(0, 0, t.w, t.h);
    r = { left: 4, right: 4, up: 4, gap: t.feet };
    for (let y = 0; y < t.h; y++) for (let x = 0; x < t.w; x++) if (data[(y * t.w + x) * 4 + 3]) {
      r.left = Math.max(r.left, t.w / 2 - x); r.right = Math.max(r.right, x + 1 - t.w / 2);
      r.up = Math.max(r.up, t.feet - y); r.gap = Math.min(r.gap, t.feet - 1 - y);
    }
    r.gap = Math.max(0, r.gap);
    reaches.set(t.id, r);
  }
  return r;
}
