import { WIDTH } from '../core/constants';
import { pieceRect } from '../core/geometry';
import type { Level, Rect, View } from '../core/types';
import { capTextSize, drawCapText } from '../design/caps';
import { ditherRect } from '../design/dither';
import { COLOR } from '../design/palette';
import { drawText, textWidth } from '../design/text';
import { T } from '../design/theme';
import { padCap, type PadPlace } from '../game/controls';
import { pieceDef } from '../pieces';
import { Alone, drawDraft, drawIcon } from './draft';
import type { Hand } from './hand';
import { words, type Ideas } from './ideas';

type G = CanvasRenderingContext2D;

/** How high the panel at the bottom is: with the ideas in it, and with the pieces. */
export const HIGH = { ideas: 76, hand: 58 } as const;
/** A piece on the shelf, and how many of them are in the picture before the row begins to move. */
const CELL = 66, ROW = 7;
/** A card with an idea. */
const CARD = { w: 132, h: 58, gap: 10 } as const;

/** Something in the panel one can click on. */
export interface Spot { x: number; w: number; index: number }
export const spotAt = (spots: readonly Spot[], x: number): Spot | undefined => spots.find(s => x >= s.x && x < s.x + s.w);

/** Everything about the moment that is not the hand or the ideas. */
export interface Look {
  view: View;
  /** Seconds since the last picture. */
  dt: number;
  level: Level;
  /** Where the panel begins, in px of the level. */
  top: number;
  bottom: number;
  /** Name of the gamepad in hand. null = keyboard and mouse. */
  pad: string | null;
  /** 1 = something was just not possible, then back to 0. */
  shake: number;
}

// ── Small parts ───────────────────────────────────────────────────────────

function plate(g: G, x: number, y: number, w: number, h: number, line: string = COLOR.line): void {
  g.fillStyle = line; g.fillRect(x, y, w, h);
  g.fillStyle = COLOR.night; g.fillRect(x + 1, y + 1, w - 2, h - 2);
}

/** '{ok} place' with the button of the gamepad in hand. */
const forPad = (text: string, pad: string): string => text.replace(/\{(.+?)\}/g, (_, part: PadPlace) => `[${padCap(part, pad)}]`);
/** What to press, once for each device. */
const say = (pad: string | null, buttons: string, keys: string): string => (pad === null ? keys : forPad(buttons, pad));

/** Words and buttons on a plate. `cx` is their middle, or their left or right end. */
export function sign(g: G, text: string, cx: number, y: number, color: string = COLOR.ink, align: 'left' | 'center' | 'right' = 'center'): void {
  if (!text) return;
  const { w, h } = capTextSize(text), full = w + 8, x = Math.round(align === 'center' ? cx - full / 2 : align === 'right' ? cx - full : cx);
  const left = Math.max(2, Math.min(WIDTH - full - 2, x));
  plate(g, left, Math.round(y), full, h + 6);
  drawCapText(g, text, left + 4, Math.round(y) + 3, (t, tx, ty) => drawText(g, t, tx, ty, color));
}

/** Four corners around something, with a dark rim so that they show in front of anything. */
function corners(g: G, r: Rect, gap: number, color: string): void {
  const x = Math.round(r.x) - gap, y = Math.round(r.y) - gap, w = Math.round(r.w) + gap * 2, h = Math.round(r.h) + gap * 2;
  for (const [paint, rim] of [[T.outline, 1], [color, 0]] as const) {
    g.fillStyle = paint;
    for (const [cx, dx] of [[x, 1], [x + w - 1, -1]] as const) for (const [cy, dy] of [[y, 1], [y + h - 1, -1]] as const) for (let i = 0; i < 5; i++) {
      g.fillRect(cx + dx * i - rim, cy - rim, 1 + rim * 2, 1 + rim * 2);
      g.fillRect(cx - rim, cy + dy * i - rim, 1 + rim * 2, 1 + rim * 2);
    }
  }
}

/** Crossed out. */
function cross(g: G, r: Rect): void {
  const size = Math.max(10, Math.min(28, Math.round(Math.min(r.w, r.h)) + 4)), x = Math.round(r.x + (r.w - size) / 2), y = Math.round(r.y + (r.h - size) / 2);
  for (const [paint, rim] of [[T.outline, 2], [COLOR.red, 1]] as const) {
    g.fillStyle = paint;
    for (let i = 0; i < size; i++) for (const at of [i, size - 1 - i]) g.fillRect(x + i - rim, y + at - rim, 1 + rim * 2, 1 + rim * 2);
  }
}

/** The panel itself, coming up from below. */
function panel(g: G, { top, bottom }: Look): void {
  g.fillStyle = COLOR.night; g.fillRect(0, top, WIDTH, bottom - top);
  ditherRect(g, { x: 0, y: top - 6, w: WIDTH, h: 6 }, COLOR.night, 0.5);
  g.fillStyle = COLOR.gold; g.fillRect(0, top, WIDTH, 1);
}

// ── Building ──────────────────────────────────────────────────────────────

const draft = new Alone();

/** What can be done with the piece under the hand, or in it. Moving and placing explain themselves, so they are not there for a piece in the hand. */
export function commands(hand: Hand, pad: string | null): string {
  const { under, carries, canTurn } = hand, away = say(pad, '{left} delete', '[X] delete');
  if (under) {
    const allowed = hand.allowed(under);
    return allowed === 'fixed' ? 'Part of this map' : allowed === 'move' ? `${say(pad, '{ok} move', '[Click] move')} ${away}` : away;
  }
  return [canTurn && say(pad, '{right stick} turn', '[R] turn'), carries && away].filter(Boolean).join(' ');
}

/** What the hand is about to do: the piece that is not there yet, or the one it points at. What to press stands right there, where the eyes are. */
export function drawHand(g: G, hand: Hand, look: Look): void {
  const { pad, view, level } = look, { under } = hand, x = Math.round(Math.sin(look.shake * 20) * look.shake * 3);
  if (under) {
    const r = pieceRect(under), breathe = view.calm ? 0 : Math.round(Math.abs(Math.sin(view.time * 4.5)) * 2);
    corners(g, { ...r, x: r.x + x }, 2 + breathe, hand.allowed(under) === 'fixed' ? COLOR.dim : COLOR.gold);
  } else {
    const { piece, fits } = hand;
    g.save();
    g.translate(x, 0);
    drawDraft(g, draft.set(level, piece).step(look.dt), view, fits);
    if (!fits) cross(g, pieceRect(piece));
    g.restore();
  }
  const text = commands(hand, pad), r = pieceRect(under ?? hand.piece), above = r.y - capTextSize(text).h - 13;
  sign(g, text, r.x + r.w / 2, above > 2 ? above : r.y + r.h + 7);
  // with a mouse there is an arrow already
  if (pad === null && !under) return;
  const cx = Math.round(hand.at.x), cy = Math.round(hand.at.y);
  g.fillStyle = T.outline; g.fillRect(cx - 4, cy - 1, 9, 3); g.fillRect(cx - 1, cy - 4, 3, 9);
  g.fillStyle = COLOR.ink; g.fillRect(cx - 3, cy, 7, 1); g.fillRect(cx, cy - 3, 1, 7);
}

/** For the very first time: what to do, and when that is done, how to go on. */
export const firstWords = (placed: boolean, pad: string | null): string =>
  `${placed ? '' : `Time stands still   ${say(pad, '{ok} place it', '[Space] place it')}   `}${say(pad, '{back} go on', '[Tab] go on')}`;
export const drawFirst = (g: G, placed: boolean, pad: string | null): void => sign(g, firstWords(placed, pad), WIDTH / 2, 20);

/** Where the row of pieces is on its way to. */
let slide = 0, frameAt = 0;

/** The pieces one has. Returns what can be clicked. */
export function drawShelf(g: G, hand: Hand, shelf: readonly string[], look: Look): Spot[] {
  const { top, view, dt, pad, level } = look, n = shelf.length, mid = WIDTH / 2, spots: Spot[] = [];
  panel(g, look);
  if (hand.carries && pad === null) {
    sign(g, 'Drop it here to delete it', mid, top + 20);
  } else {
    // a few stand still and the frame goes from one to the next, many move along behind it
    const ease = view.calm ? 1 : Math.min(1, dt * 18), still = n <= ROW, goal = still ? (n - 1) / 2 : hand.index;
    slide += (goal - slide) * (Math.abs(goal - slide) > ROW ? 1 : ease);
    frameAt += (hand.index - frameAt) * (Math.abs(hand.index - frameAt) > ROW ? 1 : ease);
    shelf.forEach((_, index) => {
      const x = mid + (index - slide) * CELL;
      if (Math.abs(index - slide) > ROW / 2 + 0.5) return;
      spots.push({ x: x - CELL / 2, w: CELL, index });
    });
    if (!hand.carries) plate(g, Math.round(mid + (frameAt - slide) * CELL) - 32, top + 4, 64, 34, COLOR.gold);
    for (const { x, w, index } of spots) drawIcon(g, level, shelf[index]!, x + w / 2, top + 21, 50, 28, view, dt);
    drawText(g, pieceDef(hand.type).name, mid, top + 43, COLOR.ink, 2, 'center');
  }
  return spots;
}

// ── Ideas ─────────────────────────────────────────────────────────────────

const previews: Alone[] = [];

/** The chosen idea, right there in the level. */
export function drawIdea(g: G, { idea }: Ideas, { view, dt }: Look): void {
  if (!idea) return;
  for (const p of idea.removed) {
    const r = pieceRect(p);
    ditherRect(g, r, COLOR.night, 0.6);
    corners(g, r, 3, COLOR.red);
    cross(g, r);
  }
  idea.added.forEach((p, i) => {
    drawDraft(g, (previews[i] ??= new Alone()).set(idea.level, p).step(dt), view);
    corners(g, pieceRect(p), 5 + (view.calm ? 0 : Math.round(Math.abs(Math.sin(view.time * 5)) * 3)), COLOR.gold);
  });
}

/** The ideas as cards, and "build it yourself" after them. Returns what can be clicked. */
export function drawIdeas(g: G, ideas: Ideas, look: Look): Spot[] {
  const { top, view, dt, level } = look, waiting = ideas.busy, n = ideas.list.length + 1 + +waiting, spots: Spot[] = [];
  panel(g, look);
  let x = Math.round((WIDTH - n * CARD.w - (n - 1) * CARD.gap) / 2);
  for (let i = 0; i < n; i++, x += CARD.w + CARD.gap) {
    const thinking = waiting && i === ideas.list.length, index = waiting && i > ideas.list.length ? i - 1 : i, on = !thinking && index === ideas.index, mid = x + CARD.w / 2;
    const y = top + (on ? 6 : 10);
    plate(g, x, y, CARD.w, CARD.h, on ? COLOR.gold : COLOR.line);
    if (thinking) {
      ditherRect(g, { x: x + 4, y: y + 4, w: CARD.w - 8, h: CARD.h - 8 }, COLOR.plum, view.calm ? 0.2 : 0.2 + 0.15 * Math.sin(view.time * 5));
      drawText(g, 'Thinking', mid, y + CARD.h / 2 - 2, COLOR.dim, 1, 'center');
      continue;
    }
    spots.push({ x, w: CARD.w, index });
    const idea = ideas.list[index], color = on ? COLOR.gold : COLOR.ink;
    if (!idea) {
      drawText(g, 'Build it', mid, y + 18, color, 2, 'center');
      drawText(g, 'yourself', mid, y + 35, COLOR.dim, 1, 'center');
      continue;
    }
    const [what, name] = words(idea), p = idea.added[0] ?? idea.removed[0]!;
    drawIcon(g, level, p.type, mid, y + 19, 60, 28, view, dt);
    if (!idea.added.length) cross(g, { x: mid - 9, y: y + 10, w: 18, h: 18 });
    drawText(g, what, mid, y + 38, COLOR.dim, 1, 'center');
    drawText(g, fitted(name, CARD.w - 8), mid, y + 47, color, 1, 'center');
  }
  return spots;
}

/** As many letters as there is room for. */
function fitted(text: string, w: number): string {
  if (textWidth(text) <= w) return text;
  while (text && textWidth(`${text}.`) > w) text = text.slice(0, -1).trimEnd();
  return `${text}.`;
}
