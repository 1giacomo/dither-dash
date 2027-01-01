import { ditherRect } from '../../design/dither';
import { noise } from '../../design/glitch';
import { COLOR } from '../../design/palette';
import { drawText, textWidth } from '../../design/text';
import { T, withTheme } from '../../design/theme';
import { FACTORY } from '../../maps/themes';
import { PIECE_LEVELS } from '../stock';
import { corners, dimmed, drawThing, drawWords, footOf, NARROW, px, type Look } from './look';
import { edgeOf, middleOf, plan, type Cell, type Spot } from './plan';
import { reachOf, type G } from './things';
import { barrier, blueprint, brace, brickWall, cone, Crane, EARTH, heap, HOOK, joint, ladder, PLANK, planks, runningFrame, TUBE, tube } from './works';

// The pieces are a building site: every set is a bay of the scaffold. What one
// has stands in front of a finished wall, what is missing is still a plan on
// blue paper, with the level at which it comes. A crane holds the chosen one.

/** From the ledger of a bay down to its planks. */
const TALL = 45;
/** Room above the highest bay for the crane, and beside the scaffold for its mast and the ladder. */
const ABOVE = 34, MAST = 24, LADDER = 11;
/** Width for each piece at most, and the site never gets wider. */
const SLOT = 48, WIDEST = 440;
/** A plan: how far below the ledger it hangs, and its size. */
const PINNED = 9, SHEET = { w: 46, h: 35 };

/** Neighbours in a bay that are there, or that are missing: [from, to). */
export function stretches(who: readonly string[], counts: (id: string) => boolean): [number, number][] {
  const out: [number, number][] = [];
  who.forEach((id, i) => {
    if (!counts(id)) return;
    const last = out.at(-1);
    if (last?.[1] === i) last[1]++; else out.push([i, i + 1]);
  });
  return out;
}

const crane = new Crane();

export const site: Look = (g, scene) => withTheme(FACTORY, () => {
  const { groups, chosen, marked, has, w, top, bottom, view, passed, camera } = scene, foot = footOf(w), h = bottom - top - foot;
  // on a phone the mast stands behind the scaffold, and there is no room for a ladder
  const narrow = w < NARROW, room = Math.min(w - (narrow ? 8 : 10 + LADDER + MAST), WIDEST), longest = Math.max(...groups.map(group => group.who.length));
  const slot = Math.min(SLOT, Math.floor((room - 2 * TUBE - 6) / longest)), sheet = Math.min(SHEET.w, slot - 2);
  const { k, cells, wide, high } = plan(groups, { slot, wall: TUBE, floor: TALL + PLANK, above: ABOVE, room, h });
  const at = cells.find(c => c.group.who.includes(chosen.id))!, here = at.group.who.indexOf(chosen.id), there = has(chosen.id), full = (high + ABOVE) * k;
  const down = top + ABOVE * k + (full <= h ? Math.round(h - full) : -camera.look((at.y + ABOVE + TALL / 2) * k, h, full, passed, view.calm));
  const left = Math.round((w - (wide + (narrow ? 0 : MAST - LADDER)) * k) / 2), lacks = (id: string): boolean => !has(id), spots: Spot[] = [];
  const next = Math.min(...groups.flatMap(group => group.who).filter(lacks).map(id => PIECE_LEVELS[id]!));
  // over the piece, or over its plan
  const { up, gap } = reachOf(chosen);
  crane.follow(chosen.id, middleOf(at, here), there ? at.y + TALL - up + gap - HOOK : at.y + PINNED - 1, k, passed, view.calm);

  // it is night on the site: what is behind it hardly shows
  dimmed(g, 0, 0, w, top + h, 0.35);
  g.save();
  g.beginPath(); g.rect(0, top, w, h); g.clip();
  g.translate(left, down);
  g.scale(k, k);
  const mast = narrow ? wide - 18 : wide + 7;
  crane.draw(g, mast, -6, high, view);

  for (const c of cells) {
    const main = c === at, { who } = c.group;
    dimmed(g, c.x, c.y, c.w, TALL, 0.8);
    for (const [from, to] of stretches(who, has)) {
      const x = edgeOf(c, from) - (from ? 2 : 0), end = edgeOf(c, to) + (to < who.length ? 2 : 0);
      g.drawImage(brickWall(end - x, TALL, from > 0, to < who.length), x, c.y);
    }
    if (!main) dimmed(g, c.x, c.y, c.w, TALL);
    who.forEach((id, i) => {
      const x = edgeOf(c, i), wide = edgeOf(c, i + 1) - x;
      spots.push({ id, x: left + x * k, y: down + c.y * k, w: wide * k, h: (TALL + PLANK) * k });
      if (has(id)) return;
      brace(g, x + 1, c.y, wide - 2, TALL);
      g.drawImage(blueprint(scene.thing(id), sheet, SHEET.h, main ? 'lit' : 'dim'), middleOf(c, i) - (sheet >> 1), c.y + PINNED);
    });
  }
  crane.drawCable(g);
  for (const c of cells) c.group.who.forEach((id, i) => { if (!has(id)) due(g, PIECE_LEVELS[id]!, middleOf(c, i), c.y + PINNED + SHEET.h - 11, sheet, PIECE_LEVELS[id] === next ? 'next' : c === at ? 'lit' : 'dim'); });
  for (const c of cells) c.group.who.forEach((id, i) => { if (has(id)) drawThing(g, scene.thing(id), middleOf(c, i), c.y + TALL - crane.lifted(id), scene, T.outline); });

  scaffold(g, cells, wide, high, lacks, !narrow);
  crane.drawHook(g, chosen, there);
  for (const c of cells) if (c.group.name) sign(g, c, c.group.name, c === at, c.group.who.every(has), view.calm ? null : view.time);
  if (marked && there) corners(g, edgeOf(at, here) + 2, at.y + 10, edgeOf(at, here + 1) - edgeOf(at, here) - 4, TALL - 11);
  if (marked && !there) runningFrame(g, middleOf(at, here) - (sheet >> 1) - 1, at.y + PINNED - 1, sheet + 2, SHEET.h + 2, view);
  around(g, Math.floor(left / k), Math.ceil((w - left) / k), mast, high - 1);
  g.restore();

  const y = top + h;
  px(g, COLOR.night, 0, y, w, foot);
  ditherRect(g, { x: 0, y, w, h: 5 }, EARTH, 0.6);
  ditherRect(g, { x: 0, y: y + 5, w, h: 5 }, EARTH, 0.25);
  drawWords(g, scene, y + 12);
  return spots;
});

/** On the lower edge of a plan: the level at which that piece comes. The next one of all is golden. */
function due(g: G, level: number, x: number, y: number, room: number, light: 'next' | 'lit' | 'dim'): void {
  const words = `Level ${level}`, text = textWidth(words) + 4 <= room ? words : `${level}`, w = textWidth(text) + 6, left = Math.round(x - w / 2);
  px(g, T.outline, left - 1, y - 1, w + 2, 11);
  px(g, light === 'next' ? COLOR.gold : COLOR.panel, left, y, w, 9);
  drawText(g, text, left + 3, y + 2, light === 'next' ? COLOR.night : light === 'lit' ? COLOR.ink : COLOR.dim);
}

/** In front of everything that stands on it. */
function scaffold(g: G, cells: readonly Cell[], wide: number, high: number, lacks: (id: string) => boolean, withLadder: boolean): void {
  const floors = [...new Set(cells.map(c => c.y))], highest = Math.min(...floors), lowest = Math.max(...floors);
  for (const y of floors) {
    const bays = cells.filter(c => c.y === y), above = y === highest ? 9 : 0;
    planks(g, -4, y + TALL, wide + 8, bays.flatMap(c => stretches(c.group.who, lacks).map(([from, to]) => ({ x: edgeOf(c, from), w: edgeOf(c, to) - edgeOf(c, from) }))));
    for (const x of [0, ...bays.map(c => c.x + c.w)]) { tube(g, x, y - above, above + TALL + PLANK + (y === lowest ? TUBE : 0)); joint(g, x, y + TALL); }
  }
  if (withLadder && floors.length > 1) ladder(g, -LADDER, highest + TALL - 8, high - highest - TALL + 8);
}

/** What the bay is called. Gold when nothing is missing, and then there is light as well. `time`: null = nothing flickers. */
function sign(g: G, c: Cell, name: string, main: boolean, done: boolean, time: number | null): void {
  const w = textWidth(name) + 6;
  px(g, T.outline, c.x + 1, c.y - 1, w + 2, 10);
  px(g, done ? COLOR.gold : COLOR.panel, c.x + 2, c.y, w, 8);
  drawText(g, name, c.x + 5, c.y + 2, done ? COLOR.night : main ? COLOR.ink : COLOR.dim);
  if (done) for (let x = c.x + w + 10, i = 0; x < c.x + c.w - 4; x += 12, i++) {
    px(g, T.outline, x - 6, c.y, 12, 1); px(g, T.outline, x - 1, c.y, 4, 4);
    px(g, time === null || noise(i, Math.floor(time * 1.5)) > 0.12 ? COLOR.gold : COLOR.pufferShade, x, c.y + 1, 2, 2);
  }
}

/** The ground, and whatever has room on it. `left` and `right`: how far the picture goes, `mast`: where the crane stands. */
function around(g: G, left: number, right: number, mast: number, y: number): void {
  px(g, EARTH, -left, y, right + left, 1);
  if (left > 58) barrier(g, -LADDER - 44, y, 34);
  if (left > 74) cone(g, -LADDER - 58, y);
  if (left > 130) heap(g, -LADDER - 104, y, 3);
  if (right - mast > 62) heap(g, mast + 20, y, 4);
  if (right - mast > 84) cone(g, mast + 60, y);
  if (right - mast > 124) barrier(g, mast + 76, y, 40);
}
