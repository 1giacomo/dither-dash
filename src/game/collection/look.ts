import type { View } from '../../core/types';
import { capTextSize, drawCapText } from '../../design/caps';
import { ditherRect } from '../../design/dither';
import { noise } from '../../design/glitch';
import { COLOR } from '../../design/palette';
import { drawText, textWidth } from '../../design/text';
import { labels } from '../../motion/gamepad';
import { inHand, padCap } from '../controls';
import { missing } from './about';
import type { Group, Part } from './groups';
import type { Camera, Spot } from './plan';
import { paintedOf, pictureOf, reachOf, shapeOf, type G, type How, type Thing } from './things';

/** Everything a building has to know to be drawn. All in pixels of the picture. */
export interface Scene {
  part: Part;
  groups: readonly Group[];
  /** The chosen one, and whether it is marked: not while the names of the parts have the focus. */
  chosen: Thing; marked: boolean;
  thing(id: string): Thing;
  has(id: string): boolean;
  /** The best level so far: that is what pieces come for. */
  reached: number;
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
/** Its name, and what there is to say about it, on a plate of night. Somebody who is missing keeps their name to themselves, a piece says when it comes. */
export function drawWords(g: G, { chosen: t, has, part, w, reached }: Scene, y: number): void {
  const there = has(t.id), x = Math.round(w / 2), name = there || part === 'pieces' ? t.name : '???', size = textWidth(name, 2) <= wordsWide(w) ? 2 : 1;
  const lines = wrap(there ? t.about : missing(part, t.id, reached), wordsWide(w)), wide = Math.max(textWidth(name, size), ...lines.map(line => textWidth(line))) + 14;
  px(g, COLOR.night, x - wide / 2, y - 5, wide, 5 * size + 8 + lines.length * LINE);
  drawText(g, name, x, y, there ? COLOR.gold : COLOR.dim, size, 'center');
  lines.forEach((line, i) => drawText(g, line, x, y + 5 * size + 5 + i * LINE, COLOR.dim, 1, 'center'));
}

/** What to press, as it is called on what is in hand. */
export function cap(what: 'ok' | 'back' | Part): string {
  const { pad } = inHand;
  if (pad === null) return `[${{ ok: 'Enter', back: 'Esc', people: 'Q', pieces: 'E' }[what]}]`;
  return `[${padCap(what === 'people' ? 'l2' : what === 'pieces' ? 'r2' : what === 'ok' ? (labels(pad).ok === 'right' ? 'right' : 'bottom') : labels(pad).back === 'bottom' ? 'bottom' : 'right', pad)}]`;
}
/** Words and caps, with the middle at x. */
export const drawHint = (g: G, text: string, x: number, y: number): void => drawCapText(g, text, Math.round(x), y, (t, tx, ty) => drawText(g, t, tx, ty, COLOR.dim), 'center');

/** Rows for the line below, between two of its parts, and how high a cap is. */
export const HINTS = 22;
const APART = 14, CAP = 13;
/** What the buttons do, on a plate of night in the middle. What has no id is only said. */
export function drawHints(g: G, w: number, y: number, hints: readonly { id?: string; text: string }[]): Spot[] {
  const sizes = hints.map(({ text }) => capTextSize(text)), all = sizes.reduce((sum, s) => sum + s.w, APART * (hints.length - 1));
  let x = Math.round((w - all) / 2);
  px(g, COLOR.night, x - 6, y + 2, all + 12, 17);
  return hints.flatMap(({ id, text }, i): Spot[] => {
    const { w: wide, h } = sizes[i]!, at = x;
    drawHint(g, text, at + wide / 2, y + 4 + Math.max(0, (CAP - h) >> 1));
    x += wide + APART;
    return id ? [{ id, x: at - 4, y, w: wide + 8, h: HINTS }] : [];
  });
}

// ── Things ────────────────────────────────────────────────────────────────

/** One of them with its feet at (x, y). Whoever is missing is a shape in the color `dark`. */
export function drawThing(g: G, t: Thing, x: number, y: number, { view, chosen, has, how }: Pick<Scene, 'view' | 'chosen' | 'has' | 'how'>, dark: string): void {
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
  g.drawImage(paintedOf(t, view, doing === 'idle' ? 'dance' : doing).canvas, left, top);
}

/** Where nobody looks, the light is low. */
export const dimmed = (g: G, x: number, y: number, w: number, h: number, amount = 0.5): void => ditherRect(g, { x, y, w, h }, COLOR.night, amount);
