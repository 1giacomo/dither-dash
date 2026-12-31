import type { Vec } from '../core/types';
import { capArt, CROSS_SIZE, drawCap, type PadPart } from '../design/caps';
import { drawGamepad, PAD_SIZE, padSpot } from '../design/gamepad';
import { COLOR } from '../design/palette';
import { drawText, textWidth } from '../design/text';
import { padKind } from '../motion/gamepad';
import { CONTROLS, controlsOf, partOf, type Control, type ControlName, type Mode, type PadPlace } from './controls';

type G = CanvasRenderingContext2D;

/** Size of the picture in its own pixels, whatever is in hand. */
export const PICTURE = { w: 312, h: 124 } as const;

const PAD = { x: (PICTURE.w - PAD_SIZE.w) / 2, y: 12 } as const;
/** Where the words end on the left of the gamepad, and begin on the right. */
const LEFT = 72, RIGHT = PICTURE.w - LEFT;

type Align = 'left' | 'center' | 'right';
/** One word or two at the end of a line, and what it does when it is held, quieter. */
function label(g: G, name: ControlName, x: number, y: number, align: Align): void {
  const { does, more } = CONTROLS[name] as Control, from = (text: string) => Math.round(align === 'right' ? x - textWidth(text) : align === 'center' ? x - textWidth(text) / 2 : x);
  drawText(g, does, from(does), y - 2, COLOR.ink);
  if (more) drawText(g, more, from(more), y + 6, COLOR.dim);
}
/** Straight lines from corner to corner, in front of a dark rim. Several of them may meet. */
function wires(g: G, ...lines: Vec[][]): void {
  for (const [color, rim] of [[COLOR.night, 1], [COLOR.gold, 0]] as const) {
    g.fillStyle = color;
    for (const points of lines) for (let i = 1; i < points.length; i++) {
      const a = points[i - 1]!, b = points[i]!, x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
      g.fillRect(x - rim, y - rim, Math.abs(a.x - b.x) + 1 + rim * 2, Math.abs(a.y - b.y) + 1 + rim * 2);
    }
  }
}
/** A line from the edge of a button around some corners, and what it does at its end. */
function lead(g: G, name: ControlName, ...points: Vec[]): void {
  const end = points.at(-1)!, before = points.at(-2)!, right = end.x > before.x;
  wires(g, points);
  if (end.x === before.x) label(g, name, end.x, end.y + (end.y < before.y ? -6 : 6), 'center'); else label(g, name, end.x + (right ? 4 : -3), end.y, right ? 'left' : 'right');
}

// ── Gamepad ───────────────────────────────────────────────────────────────

function drawPad(g: G, mode: Mode, id: string): void {
  const kind = padKind(id), used = controlsOf(mode).flatMap(name => (CONTROLS[name].pad as readonly PadPlace[]).map(p => partOf(p, id)));
  const spot = (part: PadPart): Vec => { const { x, y } = padSpot(kind, part); return { x: PAD.x + Math.round(x), y: PAD.y + Math.round(y) }; };
  const half = (part: PadPart) => Math.ceil((part === 'dpad' ? CROSS_SIZE.w : capArt(`${kind} ${part}`).w) / 2);
  const left = LEFT + 3, right = RIGHT - 4;
  // what belongs to a button goes straight to its side, from its edge
  const side = (name: ControlName, part: PadPart) => { const { x, y } = spot(part), out = x > PICTURE.w / 2 ? 1 : -1; lead(g, name, { x: x + out * half(part), y }, { x: out > 0 ? right : left, y }); };
  drawGamepad(g, kind, used, PAD.x, PAD.y);
  const stick = spot('stick'), cross = spot('dpad'), start = spot('start');
  const top = { x: cross.x, y: cross.y - 14 }, below = { x: cross.x, y: cross.y + 14 }, east = { x: cross.x + 13, y: cross.y };
  if (mode === 'run') {
    side('run', 'r2'); side('restart', 'top'); side('jump', 'bottom');
    lead(g, 'menu', { x: start.x, y: start.y - 8 }, { x: start.x, y: 10 });
    // every way of the cross has a line of its own: up above everything, left straight out, down and right below
    const lower = cross.y > stick.y, up = lower ? stick.y - 15 : cross.y - 17, flag = cross.y + (lower ? 22 : 20), far = lower ? 111 : 106, around = cross.x + (lower ? 17 : 31);
    lead(g, 'build', top, { x: top.x, y: up }, { x: left, y: up });
    side('help', 'dpad');
    lead(g, 'practice', below, { x: below.x, y: flag }, { x: left, y: flag });
    lead(g, 'shuffle', east, { x: around, y: east.y }, { x: around, y: far }, { x: left, y: far });
    if (lower) side('move', 'stick'); else lead(g, 'move', { x: stick.x, y: stick.y + 9 }, { x: stick.x, y: stick.y + 14 }, { x: left, y: stick.y + 14 });
    return;
  }
  side('undo', 'top');
  for (const place of ['ok', 'back'] as const) side(place === 'ok' ? 'place' : 'done', partOf(place, id));
  // two buttons that do the same meet at one word
  const l1 = spot('l1'), r1 = spot('r1'), mid = (l1.x + r1.x) / 2, high = l1.y - 3, word = Math.ceil(textWidth(CONTROLS.piece.does) / 2) + 3;
  label(g, 'piece', mid, high, 'center');
  wires(g, [{ x: l1.x + half('l1'), y: high }, { x: mid - word, y: high }], [{ x: r1.x - half('r1'), y: high }, { x: mid + word, y: high }]);
  const join = left + 10, between = Math.round((stick.y + cross.y) / 2);
  wires(g, [{ x: stick.x - half('stick'), y: stick.y }, { x: join, y: stick.y }, { x: join, y: cross.y }, { x: cross.x - half('dpad'), y: cross.y }], [{ x: join, y: between }, { x: left, y: between }]);
  label(g, 'shift', left - 3, between, 'right');
  // these two lie further in: below everything, and out
  const x = spot('left'), turn = spot('right stick'), low = PAD.y + 78;
  lead(g, 'away', { x: x.x + 3, y: x.y + 7 }, { x: x.x + 3, y: low }, { x: right, y: low });
  lead(g, 'turn', { x: turn.x, y: turn.y + 9 }, { x: turn.x, y: low + 14 }, { x: right, y: low + 14 });
}

// ── Keyboard and mouse ────────────────────────────────────────────────────

/** Numbers are keys without a sign, so many pixels wide. They leave room on both sides of Space for the lines that go down. */
const ROWS: readonly (readonly (string | number)[])[] = [
  ['Esc', ...'1234567890'], ['Tab', ...'QWERTYUIOP'], ['Caps', ...'ASDFGHJKL', 'Enter'], ['Shift', ...'ZXCVBNM', ',', '.'], ['Ctrl', 'Alt', 17, 'Space', 13, 'Alt', 'Ctrl'],
];
const widthOf = (key: string | number): number => (typeof key === 'number' ? key : capArt(key).w);
/** Size of a key, from one row to the next, and how wide they all are. */
const KEY = capArt('Q').h, ROW = KEY - 1, KEYS = ROWS.map(row => row.reduce<number>((sum, key) => sum + widthOf(key) - 1, 1)).reduce((a, b) => Math.max(a, b));
/** Top left corner of the keyboard, and the middle of the arrows and the mouse beside it. */
const BOARD = { x: 50, y: 20 } as const, BESIDE = 262;
/** The keys that move: they stand out, so the arrows are seen to do the same as W A S D. */
const MOVING: readonly string[] = [...'WASD', '↑', '←', '↓', '→'];

/** Which single keys a cap stands for. */
const singles = (cap: string): string[] => (cap === 'WASD' ? [...cap] : cap === 'Arrows' ? ['↑', '←', '↓', '→'] : [cap]);

/** A key without a sign. */
function blank(g: G, x: number, y: number, w: number): void {
  for (const [color, by, less] of [[COLOR.line, 0, 0], [COLOR.night, 1, 0], [COLOR.panel, 1, 2]] as const) {
    g.fillStyle = color;
    g.fillRect(x + by, y + by, w - by * 2, KEY - by * 2 - less);
  }
}

interface Key { sign: string | number; x: number; w: number; j: number }
/** Every key and where it is. The wide ones at the start push the others over, as on a real one, and a key without a sign fills the row. */
const KEYBOARD: readonly Key[] = ROWS.flatMap((row, j) => {
  let x = BOARD.x;
  const keys = row.map((sign): Key => { const w = widthOf(sign), key = { sign, x, w, j }; x += w - 1; return key; }), rest = BOARD.x + KEYS - x;
  return rest < 6 ? keys : [...keys, { sign: rest, x, w: rest, j }];
});

function drawKeys(g: G, mode: Mode): void {
  const lit = new Set<string>(controlsOf(mode).flatMap(name => CONTROLS[name].keys.flatMap(singles))), bright = ({ sign }: Key) => typeof sign === 'string' && lit.has(sign);
  const arrows = capArt('Arrows'), bottom = BOARD.y + 5 * ROW + 1, top = ({ j }: Key) => BOARD.y + j * ROW, mid = ({ x, w }: Key) => x + (w >> 1);
  const find = (sign: string) => KEYBOARD.find(key => key.sign === sign)!;
  // lines go up or down from a key, over others. They come last, and what they would run through gets no sign
  const lines: (() => void)[] = [], bare = new Set<Key>();
  const from = (sign: string, way: -1 | 1, dx = 0): Vec => {
    const key = find(sign), x = mid(key) + dx;
    for (const other of KEYBOARD) if ((other.j - key.j) * way > 0 && Math.abs(mid(other) - x) <= textWidth(String(other.sign)) / 2 + 1) bare.add(other);
    return { x, y: way < 0 ? top(key) - 1 : top(key) + KEY };
  };
  const left = (name: ControlName, sign: string) => { const y = top(find(sign)) + 5; lines.push(() => lead(g, name, { x: BOARD.x - 2, y }, { x: BOARD.x - 13, y })); };
  /** Around one corner: up or down to that height, and a little to the side. */
  const around = (name: ControlName, at: Vec, y: number, side: number) => lines.push(() => lead(g, name, at, { x: at.x, y }, { x: at.x + side, y }));
  // the letters and the arrows meet at one word, below everything else
  const moves = (at: Vec) => lines.push(() => {
    const y = low[3], word = Math.round((at.x + BESIDE) / 2), room = Math.ceil(textWidth(CONTROLS.move.does) / 2) + 3;
    wires(g, [at, { x: at.x, y }, { x: word - room, y }], [{ x: BESIDE, y: bottom }, { x: BESIDE, y }, { x: word + room, y }]);
    label(g, 'move', word, y, 'center');
  });
  const high = 4, low = [bottom + 7, bottom + 21, bottom + 30, bottom + 39] as const;
  if (mode === 'run') {
    left('menu', 'Esc'); left('build', 'Tab'); left('run', 'Shift');
    around('restart', from('R', -1), high, -4);
    around('help', from('H', -1), high, 4);
    // like stairs, so that none has to cross another
    around('shuffle', from('N', 1, 2), low[0], 4);
    around('jump', from('Space', 1), low[1], 4);
    around('practice', from('C', 1, -2), low[2], 4);
    moves(from('S', 1, 3));
  } else {
    left('done', 'Tab');
    const q = from('Q', -1), e = from('E', -1), y = high + 5;
    lines.push(() => { wires(g, [q, { x: q.x, y }], [e, { x: e.x, y }]); label(g, 'piece', (q.x + e.x) / 2 - 5, high, 'center'); });
    around('turn', from('R', -1), high, 4);
    around('undo', from('Z', 1), low[0], -4);
    around('away', from('X', 1), low[0] + 11, -4);
    around('place', from('Space', 1), low[0], 4);
    moves(from('D', 1, 2));
    drawMouse(g, BESIDE - 10, 14);
  }
  for (const key of [...KEYBOARD.filter(k => !bright(k)), ...KEYBOARD.filter(bright)]) {
    const { sign, x, w } = key;
    if (typeof sign === 'number' || (bare.has(key) && !bright(key))) blank(g, x, top(key), w);
    else drawCap(g, sign, x, top(key), !bright(key) ? 'quiet' : MOVING.includes(sign) ? 'gold' : false);
  }
  drawCap(g, 'Arrows', BESIDE - Math.floor(arrows.w / 2), bottom - arrows.h, 'gold');
  for (const line of lines) line();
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
  lead(g, 'place', { x: x - 2, y: y + 8 }, { x: x - 9, y: y + 8 });
  lead(g, 'away', { x: x + w + 1, y: y + 8 }, { x: x + w + 8, y: y + 8 });
  lead(g, 'piece', { x: x + 10, y: y - 1 }, { x: x + 10, y: y - 4 });
}

/** What does what, as a picture of the thing in hand: gamepad, or keyboard and mouse. */
export function drawControls(g: G, mode: Mode, pad: string | null): void {
  g.clearRect(0, 0, PICTURE.w, PICTURE.h);
  if (pad === null) drawKeys(g, mode); else drawPad(g, mode, pad);
}
