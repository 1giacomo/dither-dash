import { CHARACTERS } from '../../characters';
import type { View } from '../../core/types';
import { ditherPattern, ditherRect } from '../../design/dither';
import { noise } from '../../design/glitch';
import { COLOR } from '../../design/palette';
import { drawText, textWidth } from '../../design/text';
import { SUNSET, withTheme } from '../../design/theme';
import type { PadPlay, PadPress } from '../../motion/gamepad';
import { nextPieceAt } from '../stock';
import { groupsOf, type Group, type Part } from './groups';
import { cap, corners, drawHints, drawThing, HINTS, px } from './look';
import type { Spot } from './plan';
import { Sheet } from './sheet';
import { newFrame, paintedOf, reachOf, shapeOf, thingOf, type G, type Thing } from './things';

export interface MomentOptions {
  /** Ids of whoever and whatever is there, the new one included. */
  mine(part: Part): readonly string[];
  onPlay(id: string): void;
  calm(): boolean;
  /** How much of the level is covered with darkness. */
  dim(amount: number): void;
  /** From now on the game has to stand still. */
  onOpen(): void;
  /** On with the game. */
  onClose(): void;
}

/** Seconds the level has for itself after a win: whoever joins is dancing next to the flag, and a piece bursts into gold. */
export const JOY = 0.9;
/**
 * Seconds from the first picture until something happens. The buttons come last:
 * whoever is still jumping should not press one of them without having seen it.
 */
export const AT = { comes: 0.25, there: 0.7, name: 0.7, group: 1.1, buttons: 1.4, settled: 2, over: 9 } as const;
/** How much of the level is covered: a little more than behind the menu, because the words lie right on it. */
const VEIL = 0.94;

/** What there is to say about somebody or something that was just won. */
export interface News {
  title: string;
  /** Where it belongs, and what is new about that. */
  group: Group; line: string;
  /** The first one of its collection, or the last. */
  special: boolean; full: boolean;
}
export function newsOf(part: Part, { id, name }: Pick<Thing, 'id' | 'name'>, mine: readonly string[]): News {
  const find = (ids: readonly string[]) => groupsOf(part, ids).find(({ who }) => who.includes(id)), group = find(mine)!;
  const fresh = !find(mine.filter(one => one !== id)), full = group.who.every(one => mine.includes(one)), many = /[^s]s$/.test(name), next = part === 'pieces' ? nextPieceAt(mine) : null;
  return {
    title: part === 'people' ? `${name} joins you` : `${name} ${many ? 'are' : 'is'} yours`,
    group, special: fresh || full, full,
    line: full ? `Collection complete: ${group.name}` : fresh ? `New collection: ${group.name}` : next !== null ? `Next one at level ${next}` : group.name ?? '',
  };
}

/** Pixels of its own that a thing needs around its feet, and how high the row below is. */
const TALL: Record<Part, number> = { people: 38, pieces: 34 }, WIDE = 46, ROW = 38;
/** Free rows above everything, and the rows for the ground. */
const TOP = 8, GROUND = 19;
/** The biggest it gets, and the biggest letters. */
const MOST = 8, LETTERS = 4;

export interface Places {
  /** One of its pixels is so many of the picture. */
  k: number;
  /** Rows: where it stands, its name, the name of its collection, the feet of everybody in there, the buttons. */
  floor: number; name: number; line: number; row: number; buttons: number;
  /** How big the letters of its name are. */
  size: number;
}
/** As big as it fits, together with everything below it. Whatever is left over is shared above and below. */
export function placesOf(w: number, h: number, part: Part, title: string): Places {
  let size = LETTERS;
  while (size > 1 && textWidth(title, size) > w - 12) size--;
  const buttons = h - HINTS, row = buttons - 6, line = row - ROW - 10, name = line - 8 - 5 * size, floor = name - GROUND;
  const k = Math.max(1, Math.min(MOST, Math.floor(Math.min((floor - TOP) / TALL[part], (w - 8) / WIDE))));
  const up = Math.max(0, Math.round((floor - TOP - k * TALL[part]) / 2));
  return { k, floor: floor - up, name: name - up, line: line - up, row: row - up, buttons, size };
}

/** `widest`: how much room everybody in its collection needs. */
interface Won { part: Part; thing: Thing; news: News; widest: number }

/**
 * Somebody or something was won: it stands there as big as the window allows,
 * over the paused game, with its collection below. Then the run goes on, by a
 * button or by itself. Two things that were won at once come one after the other.
 */
export class Moment {
  private readonly sheet: Sheet;
  private readonly waiting: { part: Part; id: string }[] = [];
  private now: Won | null = null;
  /** When the level began to enjoy it. */
  private won: number | null = null;
  /** On the clock of the sheet: when the veil came, and when this one did. */
  private veiled = 0;
  private since = 0;
  /** The buttons are there, and the first of them got the focus. */
  private asked = false;

  constructor(root: HTMLElement, private readonly options: MomentOptions) {
    this.sheet = new Sheet(root, 'moment', '', {
      draw: g => this.draw(g),
      label: id => (id === '@ok' && this.now?.part === 'people' ? `Play as ${this.now.thing.name}` : 'Go on'),
      current: () => false,
      stops: () => ['@ok', '@back'],
      onClick: id => this.press(id === '@ok' ? 'ok' : 'back'),
    });
  }

  get open(): boolean { return this.sheet.open; }
  /** It is yours. Its picture comes as soon as the level has had its moment. */
  add(part: Part, id: string): void { this.waiting.push({ part, id }); }
  /** Once per picture while the game runs. `won`: the level still shows the win. As soon as anything else begins, nobody may be interrupted later on. */
  look(won: boolean, time: number): void {
    if (this.open || !this.waiting.length) return;
    this.won ??= time;
    if (!won || time - this.won >= JOY) this.next();
  }

  /** What a gamepad does in here, and Esc. */
  press(what: PadPress | PadPlay): void {
    const { now } = this;
    if (!now || this.age < AT.buttons) return;
    if (what === 'ok' && now.part === 'people') this.options.onPlay(now.thing.id);
    if (what === 'ok' || what === 'back' || what === 'start') this.goOn();
  }
  /** Away with it, without going on. */
  hide(): void {
    if (!this.open) return;
    this.now = null;
    this.sheet.hide();
    this.options.dim(0);
  }

  private get age(): number { return this.sheet.time - this.since; }
  private goOn(): void {
    if (this.waiting.length) { this.next(); return; }
    this.hide();
    this.options.onClose();
  }
  private next(): void {
    const { part, id } = this.waiting.shift()!, { sheet, open, options } = this, thing = thingOf(part, id), news = newsOf(part, thing, options.mine(part));
    this.won = null;
    this.asked = false;
    // all of them are measured now, because that takes a moment, and nothing moves yet
    this.now = { part, thing, news, widest: 4 + 2 * Math.ceil(Math.max(...news.group.who.map(one => { const { left, right } = reachOf(thingOf(part, one)); return Math.max(left, right); }))) };
    this.since = sheet.time;
    if (!open) { this.veiled = sheet.time; options.onOpen(); }
    sheet.show(`${news.title}. ${news.line}`);
  }

  // ── The picture ─────────────────────────────────────────────────────────

  private draw(g: G): Spot[] {
    const { now, age, options } = this;
    if (!now) return [];
    if (age > AT.over) { this.goOn(); return []; }
    const calm = options.calm();
    // all dark before the next map is painted behind it (AFTER_WIN in flow.ts): that takes a few pictures, and then nothing moves that could stop
    options.dim(calm ? VEIL : Math.min(VEIL, (this.sheet.time - this.veiled) * 6));
    newFrame();
    return withTheme(SUNSET, () => this.drawWon(g, now, { time: age, calm }));
  }
  private drawWon(g: G, now: Won, view: View): Spot[] {
    const { part, thing: t, news } = now;
    const { width: w, height: h } = g.canvas, age = view.time, x = Math.round(w / 2), at = placesOf(w, h, part, news.title), { k, floor } = at;
    const own = CHARACTERS.find(c => c.id === t.id)?.color ?? COLOR.orange;
    drawSparks(g, x, floor - 16 * k, Math.min(w * 0.48, 220), 3, (age - AT.there + 0.15) / 1.1, part === 'people' ? [COLOR.ink, own, COLOR.gold] : [COLOR.gold, COLOR.ink, own], view);
    drawGround(g, x, floor, Math.min(w - 8, k * WIDE + 40));
    drawBig(g, t, x, floor, k, view, view.calm ? 1 : (age - AT.comes) / (AT.there - AT.comes));
    if (age >= AT.name) drawText(g, news.title, x, at.name, COLOR.gold, at.size, 'center');
    if (age >= AT.group) this.drawGroup(g, now, at, view);
    if (age < AT.buttons) return [];
    if (!this.asked) { this.asked = true; this.sheet.focus('@ok'); }
    return drawHints(g, w, at.buttons, part === 'people' ? [{ id: '@ok', text: `${cap('ok')} Play as ${t.name}` }, { id: '@back', text: `${cap('back')} Go on` }] : [{ id: '@ok', text: `${cap('ok')} Go on` }]);
  }
  /** Where it belongs, and who is still missing there. */
  private drawGroup(g: G, { part, thing: t, news: { group: { who }, line, special, full }, widest }: Won, { line: y, row }: Places, view: View): void {
    const age = view.time, mine = this.options.mine(part), blinks = !view.calm && age < AT.settled && Math.floor(age * 8) % 2 === 0;
    const has = (id: string) => mine.includes(id) && !(blinks && id === t.id), { width: w } = g.canvas, x = Math.round(w / 2);
    // room for the widest of them, or a little less where the window is narrow
    const slot = Math.min(Math.floor((w - 8) / who.length), widest), left = x - (who.length * slot) / 2;
    px(g, COLOR.night, x - textWidth(line) / 2 - 3, y - 3, textWidth(line) + 6, 11); // small letters get lost between the dots of the veil
    drawText(g, line, x, y, special ? COLOR.ink : COLOR.dim, 1, 'center');
    who.forEach((id, i) => {
      const from = Math.round(left + i * slot);
      px(g, has(id) ? COLOR.gold : COLOR.line, from + 2, row, slot - 4, 1);
      drawThing(g, thingOf(part, id), from + slot / 2, row, { view, chosen: t, has, how: () => 'idle' }, COLOR.line);
      if (id === t.id) corners(g, from + 1, row - ROW + 1, slot - 2, ROW + 1);
    });
    if (full) drawSparks(g, x, row - 10, 160, 2, (age - AT.settled) / 1.2, [COLOR.gold, COLOR.ink], view, 5);
  }
}

/** With its feet at (x, y), and every pixel of it `k` big. `amount`: how much of it has filled its dark shape. */
function drawBig(g: G, t: Thing, x: number, y: number, k: number, view: View, amount: number): void {
  const left = Math.round(x - (t.w / 2) * k), top = Math.round(y - (t.feet - reachOf(t).gap) * k);
  if (amount < 1) g.drawImage(shapeOf(t, COLOR.plum), left, top, t.w * k, t.h * k);
  if (amount <= 0) return;
  const pen = paintedOf(t, view, amount < 1 ? 'idle' : 'dance');
  if (amount < 1) {
    pen.globalCompositeOperation = 'destination-in';
    // never the empty pattern: from then on this canvas would be drawn without the graphics card, a hundred times slower
    pen.fillStyle = ditherPattern(pen, COLOR.night, Math.max(1 / 64, amount));
    pen.fillRect(0, 0, t.w, t.h);
    pen.globalCompositeOperation = 'source-over';
  }
  g.drawImage(pen.canvas, left, top, t.w * k, t.h * k);
}
/** Ground to stand on. It thins out to both sides and below. */
function drawGround(g: G, x: number, y: number, w: number): void {
  const left = Math.round(x - w / 2), fade = Math.min(24, Math.round(w / 5));
  for (let i = 0; i < 4; i++) {
    const inset = Math.round(fade * (1 - i / 4)), wide = w - 2 * inset;
    ditherRect(g, { x: left + inset, y, w: wide, h: 2 }, COLOR.gold, (i + 1) / 4);
    ditherRect(g, { x: left + inset, y: y + 2, w: wide, h: 14 - i * 3 }, COLOR.plum, 0.25 + i * 0.11);
  }
}
/** Small squares that fly outwards. `age`: 0 … 1. */
function drawSparks(g: G, x: number, y: number, reach: number, size: number, age: number, colors: readonly string[], { calm }: View, seed = 0): void {
  if (calm || age <= 0 || age >= 1) return;
  for (let i = 0; i < 40; i++) {
    if (noise(i, 13 + seed) < age - 0.15) continue; // they go out one after the other
    const turn = noise(i, 11 + seed) * Math.PI * 2, far = reach * (0.35 + 0.65 * noise(i, 12 + seed)) * (1 - (1 - age) ** 3), s = i % 3 ? size : size * 2;
    px(g, colors[i % colors.length]!, x + Math.cos(turn) * far - s / 2, y + Math.sin(turn) * far * 0.75 - s / 2, s, s);
  }
}
