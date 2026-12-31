import type { View } from '../../core/types';
import { ditherRect } from '../../design/dither';
import { noise } from '../../design/glitch';
import { COLOR } from '../../design/palette';
import { drawText, textWidth } from '../../design/text';
import { MISSING } from './about';
import type { Group, Part } from './groups';
import type { Camera, Spot } from './plan';
import { canvasOf, pictureOf, reachOf, shapeOf, type G, type How, type Thing } from './things';

/** Everything a building has to know to be drawn. All in pixels of the picture. */
export interface Scene {
  part: Part;
  groups: readonly Group[];
  /** The chosen one, and whether it is marked: not while the names of the parts have the focus. */
  chosen: Thing; marked: boolean;
  thing(id: string): Thing;
  has(id: string): boolean;
  /** What somebody does who is there and not chosen. */
  how(id: string): How;
  /** The whole picture, and which rows of it are for the building and the words below it. */
  w: number; top: number; bottom: number;
  view: View;
  /** Seconds since the last picture. */
  passed: number;
  camera: Camera;
}
/** Draws a building with everybody in it, and says where they are. */
export type Look = (g: G, scene: Scene) => Spot[];

/** Below this width a phone is held upright: everything moves together a little. */
export const NARROW = 300;

export function px(g: G, color: string, x: number, y: number, w: number, h: number): void {
  g.fillStyle = color;
  g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

/** Four corners around something, with a dark rim so that they show in front of anything. */
export function corners(g: G, x: number, y: number, w: number, h: number, long = 4): void {
  for (const [color, rim] of [[COLOR.night, 1], [COLOR.gold, 0]] as const) for (const [cx, dx] of [[x, 1], [x + w - 1, -1]] as const) for (const [cy, dy] of [[y, 1], [y + h - 1, -1]] as const) {
    px(g, color, (dx > 0 ? cx : cx - long + 1) - rim, cy - rim, long + 2 * rim, 1 + 2 * rim);
    px(g, color, cx - rim, (dy > 0 ? cy : cy - long + 1) - rim, 1 + 2 * rim, long + 2 * rim);
  }
}

// ── Words ─────────────────────────────────────────────────────────────────

/** Lines of at most so many pixels. */
export function wrap(text: string, room: number): string[] {
  const lines: string[] = [];
  for (const word of text.split(' ')) {
    const longer = lines.length ? `${lines.at(-1)} ${word}` : word;
    if (lines.length && textWidth(longer) <= room) lines[lines.length - 1] = longer; else lines.push(word);
  }
  return lines;
}
const LINE = 8;
/** Room for the words about the chosen one below a building, `w` pixels wide. */
export const footOf = (w: number): number => (w < NARROW ? 50 : 42);
export const wordsWide = (w: number): number => Math.min(w - 16, 260);
/** Its name, and what there is to say about it, on a plate of night. Whoever is missing keeps their name to themselves. */
export function drawWords(g: G, { chosen: t, has, part, w }: Scene, y: number): void {
  const there = has(t.id), x = Math.round(w / 2), name = there ? t.name : '???', size = textWidth(name, 2) <= wordsWide(w) ? 2 : 1;
  const lines = wrap(there ? t.about : MISSING[part], wordsWide(w)), wide = Math.max(textWidth(name, size), ...lines.map(line => textWidth(line))) + 14;
  px(g, COLOR.night, x - wide / 2, y - 5, wide, 5 * size + 8 + lines.length * LINE);
  drawText(g, name, x, y, there ? COLOR.gold : COLOR.dim, size, 'center');
  lines.forEach((line, i) => drawText(g, line, x, y + 5 * size + 5 + i * LINE, COLOR.dim, 1, 'center'));
}

// ── Things ────────────────────────────────────────────────────────────────

const pens = new Map<string, G>();
/** One of them with its feet at (x, y). Whoever is missing is a shape in the color `dark`. */
export function drawThing(g: G, t: Thing, x: number, y: number, { view, chosen, has, how }: Scene, dark: string): void {
  const left = Math.round(x - t.w / 2), top = Math.round(y - t.feet + reachOf(t).gap), main = t === chosen;
  if (!has(t.id)) {
    const shape = shapeOf(t, dark);
    if (!main || view.calm) { g.drawImage(shape, left, top); return; }
    // there is somebody in there: now and then a slice of the shape jumps
    const beat = Math.floor(view.time * 10);
    for (let row = 0; row < t.h; row += 4) {
      const off = noise(beat, row) > 0.93 ? Math.round((noise(row, beat) - 0.5) * 8) : 0;
      g.drawImage(shape, 0, row, t.w, 4, left + off, top + row, t.w, 4);
    }
    return;
  }
  const doing = how(t.id);
  if (doing === 'idle' && !main) { g.drawImage(pictureOf(t, view), left, top); return; }
  const size = `${t.w} ${t.h}`;
  let pen = pens.get(size);
  if (!pen) pens.set(size, pen = canvasOf(t.w, t.h));
  pen.clearRect(0, 0, t.w, t.h);
  t.draw(pen, view, doing === 'idle' ? 'dance' : doing);
  g.drawImage(pen.canvas, left, top);
}

/** Where nobody looks, the light is low. */
export const dimmed = (g: G, x: number, y: number, w: number, h: number, amount = 0.5): void => ditherRect(g, { x, y, w, h }, COLOR.night, amount);
