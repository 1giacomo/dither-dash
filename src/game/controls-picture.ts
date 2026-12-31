import type { Vec } from '../core/types';
import { capArt, CROSS_SIZE, drawCap, type PadPart } from '../design/caps';
import { drawGamepad, PAD_SIZE, padSpot } from '../design/gamepad';
import { COLOR } from '../design/palette';
import { drawText, textWidth } from '../design/text';
import { padKind } from '../motion/gamepad';
import { capsFor, CONTROLS, controlsOf, partOf, type Control, type ControlName, type Mode, type PadPlace } from './controls';

type G = CanvasRenderingContext2D;

/** Size of the picture in its own pixels, whatever is in hand. */
export const PICTURE = { w: 312, h: 124 } as const;

const PAD = { x: (PICTURE.w - PAD_SIZE.w) / 2, y: 12 } as const;
/** Where the words end on the left of the gamepad, and begin on the right. */
const LEFT = 72, RIGHT = PICTURE.w - LEFT;

/** One word or two, the second one smaller in what it says and quieter. */
function label(g: G, name: ControlName, x: number, y: number, align: 'left' | 'center' | 'right', does: string = CONTROLS[name].does): void {
  const { more } = CONTROLS[name] as Control, from = (text: string) => Math.round(align === 'right' ? x - textWidth(text) : align === 'center' ? x - textWidth(text) / 2 : x);
  drawText(g, does, from(does), y - 2, COLOR.ink);
  if (more) drawText(g, more, from(more), y + 6, COLOR.dim);
}
/** Straight lines from corner to corner, in front of a dark rim. */
function wire(g: G, ...points: Vec[]): void {
  for (const [color, rim] of [[COLOR.night, 1], [COLOR.gold, 0]] as const) {
    g.fillStyle = color;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1]!, b = points[i]!, x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
      g.fillRect(x - rim, y - rim, Math.abs(a.x - b.x) + 1 + rim * 2, Math.abs(a.y - b.y) + 1 + rim * 2);
    }
  }
}

// ── Gamepad ───────────────────────────────────────────────────────────────

const ARMS: readonly PadPart[] = ['up', 'west', 'east', 'down'];

function drawPad(g: G, mode: Mode, id: string): void {
  const kind = padKind(id), names = controlsOf(mode), used = names.flatMap(name => (CONTROLS[name].pad as readonly PadPlace[]).map(p => partOf(p, id)));
  const spot = (part: PadPart): Vec => { const { x, y } = padSpot(kind, part); return { x: PAD.x + Math.round(x), y: PAD.y + Math.round(y) }; };
  // what belongs to a button goes straight to its side, from its edge
  const side = (name: ControlName, part: PadPart, does?: string) => {
    const at = spot(part), right = at.x > PICTURE.w / 2, half = Math.ceil((part === 'dpad' ? CROSS_SIZE.w : capArt(`${kind} ${part}`).w) / 2);
    wire(g, { x: at.x + (right ? half : -half), y: at.y }, { x: right ? RIGHT - 4 : LEFT + 3, y: at.y });
    label(g, name, right ? RIGHT : LEFT, at.y, right ? 'left' : 'right', does);
  };
  drawGamepad(g, kind, used, PAD.x, PAD.y);
  const stick = spot('stick'), cross = spot('dpad'), out = cross.x - Math.ceil(CROSS_SIZE.w / 2);
  if (mode === 'run') {
    side('move', 'stick'); side('run', 'r2'); side('restart', 'top'); side('jump', 'bottom');
    const start = spot('start');
    wire(g, { x: start.x, y: start.y - 8 }, { x: start.x, y: 10 });
    label(g, 'menu', start.x, 4, 'center');
    // the four of the cross stand together at its height, each with its arrow
    const high = 46, top = cross.y < stick.y ? 8 : PICTURE.h - high - 8;
    wire(g, { x: out, y: cross.y }, { x: LEFT + 11, y: cross.y }, { x: LEFT + 11, y: top + (cross.y < stick.y ? 2 : 0) });
    wire(g, { x: LEFT + 11, y: top }, { x: LEFT + 11, y: top + high });
    let y = top + 2;
    for (const part of ARMS) {
      const name = names.find(n => (CONTROLS[n].pad as readonly PadPlace[]).includes(part))!;
      arrow(g, part, LEFT + 3, y);
      label(g, name, LEFT, y, 'right');
      y += (CONTROLS[name] as Control).more ? 16 : 11;
    }
    return;
  }
  side('piece', 'l1', 'Piece'); side('piece', 'r1', 'Piece');
  side('undo', 'top'); side('shift', 'stick'); side('shift', 'dpad');
  for (const place of ['ok', 'back'] as const) side(place === 'ok' ? 'place' : 'done', partOf(place, id));
  // these two lie further in: below everything, and out
  const x = spot('left'), turn = spot('right stick'), low = PAD.y + 78;
  wire(g, { x: x.x + 3, y: x.y + 7 }, { x: x.x + 3, y: low }, { x: RIGHT - 4, y: low });
  label(g, 'away', RIGHT, low, 'left');
  wire(g, { x: turn.x, y: turn.y + 9 }, { x: turn.x, y: low + 14 }, { x: RIGHT - 4, y: low + 14 });
  label(g, 'turn', RIGHT, low + 14, 'left');
}

/** A small arrow in gold: this way on the cross. */
function arrow(g: G, way: PadPart, x: number, y: number): void {
  g.fillStyle = COLOR.gold;
  for (let i = 0; i < 3; i++) {
    const wide = 1 + i * 2;
    if (way === 'up') g.fillRect(x + 2 - i, y - 1 + i, wide, 1);
    if (way === 'down') g.fillRect(x + 2 - i, y + 1 - i, wide, 1);
    if (way === 'west') g.fillRect(x + 1 + i, y - i, 1, wide);
    if (way === 'east') g.fillRect(x + 3 - i, y - i, 1, wide);
  }
}

// ── Keyboard and mouse ────────────────────────────────────────────────────

const ROWS: readonly (readonly string[])[] = [
  ['Esc', ...'1234567890'], ['Tab', ...'QWERTYUIOP'], ['Caps', ...'ASDFGHJKL', 'Enter'], ['Shift', ...'ZXCVBNM', ',', '.'], ['Ctrl', 'Alt', 'Space', 'Alt', 'Ctrl'],
];
/** From one row to the next, and how wide they all are. */
const ROW = 12, KEYS = ROWS.map(row => row.reduce((sum, key) => sum + capArt(key).w - 1, 1)).reduce((a, b) => Math.max(a, b));

/** Which single keys a cap stands for. */
const singles = (cap: string): string[] => (cap === 'WASD' ? [...cap] : cap === 'Arrows' ? ['↑', '←', '↓', '→'] : [cap]);

function drawKeys(g: G, mode: Mode): void {
  const names = controlsOf(mode), lit = new Set<string>(names.flatMap(name => CONTROLS[name].keys.flatMap(singles)));
  const mouse = mode === 'build', wide = KEYS + 12 + 37 + (mouse ? 80 : 0), left = Math.round((PICTURE.w - wide) / 2);
  ROWS.forEach((row, j) => {
    // the wide keys at the start push the others over, as on a real one, and a blank one fills the row
    let x = left;
    for (const key of row) x += drawCap(g, key, x, 2 + j * ROW, lit.has(key) ? false : 'quiet') - 1;
    const rest = left + KEYS - x, high = capArt('Q').h;
    if (rest < 6) return;
    for (const [color, by, less] of [[COLOR.line, 0, 0], [COLOR.night, 1, 0], [COLOR.panel, 1, 2]] as const) {
      g.fillStyle = color;
      g.fillRect(x + by, 2 + j * ROW + by, rest - by * 2, high - by * 2 - less);
    }
  });
  drawCap(g, 'Arrows', left + KEYS + 12, 2 + 3 * ROW, lit.has('↑') ? false : 'quiet');
  if (mouse) drawMouse(g, left + KEYS + 12 + 37 + 32, 14);

  // below it, what the bright ones do: three columns, read from top to bottom
  const per = Math.ceil(names.length / 3), columns = [0, 1, 2].map(i => names.slice(i * per, (i + 1) * per));
  const caps = (name: ControlName) => capsFor(name, null).filter(c => c !== 'Arrows').flatMap(singles);
  const capsWide = (name: ControlName) => caps(name).reduce((sum, c) => sum + capArt(c).w - 1, 1);
  const widths = columns.map(list => Math.max(0, ...list.map(n => capsWide(n) + 5 + Math.max(textWidth(CONTROLS[n].does), textWidth((CONTROLS[n] as Control).more ?? '')))));
  const gap = 18;
  let x = Math.round((PICTURE.w - widths.reduce((a, b) => a + b, gap * 2)) / 2);
  columns.forEach((list, i) => {
    const edge = x + Math.max(0, ...list.map(capsWide));
    list.forEach((name, j) => {
      const y = 72 + j * 17;
      let at = edge - capsWide(name);
      for (const cap of caps(name)) at += drawCap(g, cap, at, y) - 1;
      label(g, name, edge + 5, y + ((CONTROLS[name] as Control).more ? 3 : 6), 'left');
    });
    x += widths[i]! + gap;
  });
}

/** With the mouse in hand: both of its buttons and the wheel. */
function drawMouse(g: G, x: number, y: number): void {
  const w = 21, h = 33, row = (j: number) => (j < 1 ? 4 : j < 2 ? 2 : j < 4 ? 1 : j > h - 2 ? 5 : j > h - 3 ? 3 : j > h - 5 ? 1 : 0);
  for (let j = 0; j < h; j++) {
    const cut = row(j);
    g.fillStyle = COLOR.dim; g.fillRect(x + cut, y + j, w - cut * 2, 1);
    const inner = Math.max(cut + 1, j < 1 || j > h - 2 ? w : 0);
    if (inner >= w / 2) continue;
    g.fillStyle = j < 14 ? COLOR.ink : COLOR.line; g.fillRect(x + inner, y + j, w - inner * 2, 1);
  }
  g.fillStyle = COLOR.night; g.fillRect(x + 10, y + 1, 1, 14); g.fillRect(x + 1, y + 14, w - 2, 1); g.fillRect(x + 8, y + 3, 5, 9);
  g.fillStyle = COLOR.gold; g.fillRect(x + 9, y + 4, 3, 7);
  drawText(g, 'Place', x - 4 - textWidth('Place'), y + 5, COLOR.ink);
  drawText(g, 'Delete', x + w + 4, y + 5, COLOR.ink);
  drawText(g, 'Piece', x + 11 - Math.round(textWidth('Piece') / 2), y - 8, COLOR.ink);
}

/** What does what, as a picture of the thing in hand: gamepad, or keyboard and mouse. */
export function drawControls(g: G, mode: Mode, pad: string | null): void {
  g.clearRect(0, 0, PICTURE.w, PICTURE.h);
  if (pad === null) drawKeys(g, mode); else drawPad(g, mode, pad);
}
