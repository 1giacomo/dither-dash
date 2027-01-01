import type { View } from '../../core/types';
import { ditherField, ditherRect } from '../../design/dither';
import { COLOR, rgb } from '../../design/palette';
import { drawText, textWidth } from '../../design/text';
import { SUNSET, T, withTheme, type Theme } from '../../design/theme';
import * as worlds from '../../maps/themes';
import { drawGoal } from '../render';
import { corners, dimmed, drawThing, drawWords, footOf, px, type Look } from './look';
import { edgeOf, middleOf, plan, type Spot } from './plan';
import { canvasOf, reachOf, type G } from './things';

// The characters live in a house: every collection has a room of its own, and
// the house grows with everybody who turns up from a new one.

/** The walls are painted like the world they would feel at home in. By the id of the collection. */
export const WALLPAPER: Readonly<Record<string, Theme>> = {
  first: SUNSET, dogs: worlds.FOREST, cats: worlds.HOTEL, birds: worlds.SNOW, burrow: worlds.CAVE, zoo: worlds.PYRAMIDS, herd: worlds.FOREST, night: worlds.CITY, cold: worlds.CAVE,
  fish: worlds.HARBOUR, seaside: worlds.HARBOUR, dinosaurs: worlds.SPACE, garden: worlds.FOREST, kitchen: worlds.CANDY, home: worlds.HOTEL, desktop: worlds.DESKTOP, dungeon: worlds.METRO, sky: worlds.CLOUDS,
};

const WALL = 3, SLAB = 6, TALL = 44 + SLAB;
/** Width for each of them, and room above the house for the roof and its flag. */
const SLOT = 36, ABOVE = 46;
/** The house never gets wider. */
const WIDEST = 470;
/** Rows of the roof at most, and how much it gets narrower with each of them. */
const ROOF = 16, SLOPE = 2.2;

const isDark = (color: string): boolean => { const [r, g, b] = rgb(color); return 0.3 * r + 0.59 * g + 0.11 * b < 90; };
/** Whoever is missing has to stand out from the wall. */
const shapeOn = (wall: string): string => (wall === COLOR.night ? COLOR.line : isDark(wall) ? COLOR.night : T.outline);

const papers = new Map<string, HTMLCanvasElement>();
/** The wall of a room and its floor. Painted once. */
function paper(id: string, w: number): HTMLCanvasElement {
  const key = `${id} ${w}`;
  let done = papers.get(key);
  if (!done) {
    const g = canvasOf(w, TALL), h = TALL - SLAB, last = T.sky.length - 1;
    // brightest around the middle, like a lamp
    ditherField(g, w, h, T.sky, (x, y) => (0.15 + (y / TALL) * 0.9 - (Math.hypot(x - w / 2, (y - TALL / 4) * 1.6) / Math.max(w, TALL)) * 0.3) * last);
    px(g, T.outline, 0, h - 1, w, 1);
    px(g, T.edge, 0, h, w, 2);
    px(g, T.mid, 0, h + 2, w, SLAB - 2);
    for (let x = 0; x < w; x += 8) px(g, T.dark, x + ((x >> 3) % 2) * 3, h + 3, 1, SLAB - 3);
    papers.set(key, done = g.canvas);
  }
  return done;
}

/** With a flag on top: here is where one brings them. */
function roof(g: G, wide: number, view: View): void {
  const rows = Math.min(ROOF, Math.floor(wide / 6)), ridge = Math.round(rows * SLOPE);
  for (let i = 0; i < rows; i++) { const inset = Math.round((rows - i) * SLOPE); px(g, i % 4 === 3 ? COLOR.crimson : COLOR.plum, inset, i - rows, wide - 2 * inset, 1); }
  px(g, COLOR.gold, ridge, -rows - 1, wide - 2 * ridge, 1);
  g.save();
  g.translate(Math.round(wide / 2) - 8, -rows - 17);
  withTheme(SUNSET, () => drawGoal(g, { col: 0, row: 0 }, view));
  g.restore();
}
/** What it stands on, thinning out to both sides and below. */
function ground(g: G, y: number, w: number): void {
  for (let i = 0; i < 4; i++) {
    const inset = Math.round(24 * (1 - i / 4));
    ditherRect(g, { x: inset, y, w: w - 2 * inset, h: 2 }, COLOR.gold, (i + 1) / 4);
    ditherRect(g, { x: inset, y: y + 2, w: w - 2 * inset, h: Math.round(8 - i * 1.4) }, COLOR.plum, 0.25 + i * 0.11);
  }
}

export const house: Look = (g, scene) => {
  const { groups, chosen, marked, has, w, top, bottom, view, passed, camera } = scene, foot = footOf(w), h = bottom - top - foot;
  const room = Math.min(w - 16, WIDEST), longest = Math.max(...groups.map(group => group.who.length)), slot = Math.min(SLOT, Math.floor((room - 2 * WALL - 6) / longest));
  const { k, cells, wide, high } = plan(groups, { slot, wall: WALL, floor: TALL + WALL, above: ABOVE, room, h });
  const at = cells.find(c => c.group.who.includes(chosen.id))!, full = (high + ABOVE) * k;
  const down = top + ABOVE * k + (full <= h ? Math.round(h - full) : -camera.look((at.y + ABOVE + TALL / 2) * k, h, full, passed, view.calm)), left = Math.round((w - wide * k) / 2);
  const spots: Spot[] = [];
  g.save();
  g.beginPath(); g.rect(0, top, w, h); g.clip();
  g.translate(left, down);
  g.scale(k, k);
  roof(g, wide, view);
  px(g, COLOR.line, 0, 0, wide, high);
  px(g, COLOR.night, 1, 1, wide - 2, high - 1);
  for (const c of cells) {
    const { id, name, who } = c.group, main = c === at;
    withTheme(WALLPAPER[id] ?? SUNSET, () => {
      g.drawImage(paper(id, c.w), c.x, c.y);
      if (!main) dimmed(g, c.x, c.y, c.w, TALL);
      who.forEach((one, i) => {
        // whoever is wider than their place moves up a little, and stays in the room
        const t = scene.thing(one), { left: back, right: front } = reachOf(t), x = Math.max(c.x + back, Math.min(c.x + c.w - front, middleOf(c, i)));
        drawThing(g, t, x, c.y + TALL - SLAB, scene, shapeOn(T.sky[0]));
        spots.push({ id: one, x: left + edgeOf(c, i) * k, y: down + c.y * k, w: (edgeOf(c, i + 1) - edgeOf(c, i)) * k, h: TALL * k });
      });
    });
    if (name) {
      px(g, COLOR.night, c.x, c.y, textWidth(name) + 6, 8);
      drawText(g, name, c.x + 3, c.y + 1, who.every(has) ? COLOR.gold : main ? COLOR.ink : COLOR.dim);
    }
  }
  px(g, COLOR.gold, at.x - 1, at.y - 1, at.w + 2, 1); px(g, COLOR.gold, at.x - 1, at.y + TALL, at.w + 2, 1);
  px(g, COLOR.gold, at.x - 1, at.y, 1, TALL); px(g, COLOR.gold, at.x + at.w, at.y, 1, TALL);
  if (marked) { const i = at.group.who.indexOf(chosen.id), x = edgeOf(at, i); corners(g, x + 2, at.y + 10, edgeOf(at, i + 1) - x - 4, TALL - SLAB - 9); }
  g.restore();
  if (down + high * k <= top + h) ground(g, down + high * k, w);
  dimmed(g, 0, top + h, w, foot, 0.7);
  drawWords(g, scene, top + h + 12);
  return spots;
};
