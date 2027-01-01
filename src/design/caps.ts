/**
 * Pictures of keys and gamepad buttons: a cream face with dark pixel letters, a
 * dusty side below it, a dark rim around it. Pressed ones sink in and turn gold.
 *
 * Every cap has a name:
 *   keys       what is printed on them: 'A', 'Space', 'Shift', 'Esc', '←'. Any short text works
 *   clusters   'WASD' and 'Arrows', laid out like on a keyboard
 *   gamepads   the kind and the place: 'xbox bottom', 'nintendo l2', 'dualsense stick left'.
 *              `padCap` in src/game/controls.ts finds the right one for the gamepad in hand
 */
import { COLOR } from './palette';
import { glyphRows, textWidth } from './text';

/** What is printed on a gamepad differs between these. dualshock: the older PlayStation ones, with words on them. */
export const PADS = ['xbox', 'dualsense', 'dualshock', 'nintendo'] as const;
export type PadKind = (typeof PADS)[number];
/** Where a button is. up, down, west and east are the d-pad. l3 and r3 are the sticks, pressed. */
export const PAD_PARTS = [
  'bottom', 'right', 'left', 'top', 'l1', 'r1', 'l2', 'r2', 'select', 'start', 'l3', 'r3', 'dpad', 'up', 'down', 'west', 'east',
  'stick', 'stick left', 'stick right', 'stick up', 'stick down', 'right stick', 'right stick up',
] as const;
export type PadPart = (typeof PAD_PARTS)[number];

/** What a pixel of a cap can be. */
export const FACE = 1, SIDE = 2, DARK = 3, BASE = 4;
/** How high the side is, which is also how far a pressed cap sinks. */
const DEEP = 2;
/** Face of a normal key. Odd, so that letters stand exactly in the middle. */
const WIDE = 11, TALL = 9;
/** From one key to the next. Neighbours share their rim. */
const STEP = WIDE + 1;
/** Space is as wide as the three keys above it. */
const SPACE = STEP * 3 - 1;

/** A small picture as plain numbers, so it can be tested without a canvas. */
export interface CapArt { w: number; h: number; cells: Uint8Array }

type Rows = readonly string[];

// ── Symbols ───────────────────────────────────────────────────────────────

const SYMBOLS: Record<string, Rows> = {
  '←': ['..#', '.##', '###', '.##', '..#'],
  '→': ['#..', '##.', '###', '##.', '#..'],
  '↑': ['..#..', '.###.', '#####'],
  '↓': ['#####', '.###.', '..#..'],
  '✕': ['#...#', '.#.#.', '..#..', '.#.#.', '#...#'],
  '○': ['.###.', '#...#', '#...#', '#...#', '.###.'],
  '□': ['#####', '#...#', '#...#', '#...#', '#####'],
  '△': ['..#..', '.#.#.', '.#.#.', '#...#', '#####'],
  '−': ['#####'],
  '+': ['..#..', '..#..', '#####', '..#..', '..#..'],
  view: ['####.', '#..#.', '#.###', '###.#', '..###'],
  menu: ['#####', '.....', '#####', '.....', '#####'],
  create: ['#..#..#', '#..#..#', '.#.#.#.', '.#.#.#.'],
};

/** The pixels of a symbol, or of a word in the pixel font. */
function printed(text: string): Rows {
  if (SYMBOLS[text]) return SYMBOLS[text];
  const letters = [...text].map(glyphRows);
  return [0, 1, 2, 3, 4].map(row => letters.map(l => l[row]!).join('.'));
}

// ── Shapes ────────────────────────────────────────────────────────────────

const box = (w: number, h = TALL): Rows => Array.from({ length: h }, () => '#'.repeat(w));
/** Rows that start and end a few pixels further in. */
const inset = (w: number, rows: readonly (readonly [number, number])[]): Rows =>
  rows.map(([l, r]) => '.'.repeat(l) + '#'.repeat(w - l - r) + '.'.repeat(r));
const both = (...rows: number[]) => rows.map(n => [n, n] as const);
const flip = (rows: Rows): Rows => rows.map(r => [...r].reverse().join(''));

const ROUND = inset(11, both(3, 1, 1, 0, 0, 0, 1, 1, 3));
const PILL = (w: number): Rows => inset(w, both(2, 1, 0, 0, 0, 0, 0, 1, 2));
/** The left one of each pair. The right one is its mirror picture. */
const BUMPER = inset(15, [[4, 0], [2, 0], [1, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0]]);
const TRIGGER = inset(13, [[5, 2], [3, 1], [2, 0], [1, 0], [1, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 1], [1, 2]]);
const CROSS = inset(11, both(3, 3, 3, 0, 0, 0, 0, 0, 3, 3, 3));
const KNOB = inset(9, both(2, 1, 0, 0, 0, 0, 0, 1, 2));
const SOCKET = inset(15, both(5, 3, 2, 1, 1, 0, 0, 0, 0, 0, 1, 1, 2, 3, 5));

class Sheet implements CapArt {
  readonly cells: Uint8Array;
  constructor(readonly w: number, readonly h: number) { this.cells = new Uint8Array(w * h); }
  get(x: number, y: number): number { return x < 0 || y < 0 || x >= this.w || y >= this.h ? 0 : this.cells[y * this.w + x]!; }
  stamp(rows: Rows, x: number, y: number, value: number): void {
    rows.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] === '#') this.cells[(y + j) * this.w + x + i] = value; });
  }
  /** Into the middle of a w × h box at (x, y). What can't be in the middle goes up and left. */
  middle(rows: Rows, x: number, y: number, w: number, h: number, value = DARK): void {
    this.stamp(rows, x + Math.floor((w - rows[0]!.length) / 2), y + Math.floor((h - rows.length) / 2), value);
  }
  /** The dark line around everything that is there. `square`: corners too, nothing is rounded. */
  rim(square: boolean): void {
    const out: number[] = [];
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (this.get(x, y)) continue;
      let near = this.get(x - 1, y) || this.get(x + 1, y) || this.get(x, y - 1) || this.get(x, y + 1);
      if (square) near ||= this.get(x - 1, y - 1) || this.get(x + 1, y - 1) || this.get(x - 1, y + 1) || this.get(x + 1, y + 1);
      if (near) out.push(y * this.w + x);
    }
    for (const i of out) this.cells[i] = DARK;
  }
  /** Put another picture here. */
  add(other: CapArt, x: number, y: number): void {
    for (let j = 0; j < other.h; j++) for (let i = 0; i < other.w; i++) {
      const value = other.cells[j * other.w + i]!;
      if (value) this.cells[(y + j) * this.w + x + i] = value;
    }
  }
}

/** One cap: the face in this shape with something printed on it, its side, its rim. */
function capOf(shape: Rows, print: Rows, pressed: boolean, square = false): Sheet {
  const w = shape[0]!.length, h = shape.length, sheet = new Sheet(w + 2, h + DEEP + 2), top = pressed ? 1 + DEEP : 1;
  if (!pressed) for (let i = 1; i <= DEEP; i++) sheet.stamp(shape, 1, 1 + i, SIDE);
  sheet.stamp(shape, 1, top, FACE);
  sheet.middle(print, 1, top, w, h);
  sheet.rim(square);
  return sheet;
}

const keyCap = (text: string, pressed: boolean): Sheet => {
  const print = printed(text), w = text === 'Space' ? SPACE : Math.max(WIDE, print[0]!.length + 8);
  return capOf(box(w), print, pressed, true);
};

const CLUSTERS: Record<string, readonly [string, string, string, string]> = { WASD: ['W', 'A', 'S', 'D'], Arrows: ['↑', '←', '↓', '→'] };
function cluster(keys: readonly [string, string, string, string], pressed: boolean): Sheet {
  const row = TALL + DEEP + 1, sheet = new Sheet(STEP * 3 + 1, row * 2 + 1), [up, ...below] = keys;
  sheet.add(keyCap(up, pressed), STEP, 0);
  below.forEach((key, i) => sheet.add(keyCap(key, pressed), STEP * i, row));
  return sheet;
}

/** The d-pad. Arrows on the arms that are meant. */
function cross(arms: readonly PadPart[], pressed: boolean): Sheet {
  const print = new Sheet(11, 11);
  if (arms.includes('up')) print.stamp(['.#.', '###'], 4, 1, DARK);
  if (arms.includes('down')) print.stamp(['###', '.#.'], 4, 8, DARK);
  if (arms.includes('west')) print.stamp(['.#', '##', '.#'], 1, 4, DARK);
  if (arms.includes('east')) print.stamp(['#.', '##', '#.'], 8, 4, DARK);
  const rows = Array.from({ length: 11 }, (_, y) => Array.from({ length: 11 }, (_, x) => (print.get(x, y) ? '#' : '.')).join(''));
  return capOf(CROSS, rows, pressed);
}

/** A stick in its socket. An arrow beside it: push it there. An arrow above it that points down at it: press it in. */
function stick(letter: string, way: 'left' | 'right' | 'up' | 'down' | 'in' | null, pressed: boolean): Sheet {
  const left = way === 'left' ? 4 : 0, right = way === 'right' ? 4 : 0, above = way === 'up' || way === 'in' ? 4 : 0, below = way === 'down' ? 4 : 0;
  const sheet = new Sheet(17 + left + right, 17 + above + below), x = 1 + left, y = 1 + above;
  sheet.stamp(SOCKET, x, y, BASE);
  if (way === 'left') sheet.stamp(SYMBOLS['←']!, 1, y + 5, FACE);
  if (way === 'right') sheet.stamp(SYMBOLS['→']!, x + 16, y + 5, FACE);
  if (way === 'up') sheet.stamp(SYMBOLS['↑']!, x + 5, 1, FACE);
  if (way === 'in') sheet.stamp(SYMBOLS['↓']!, x + 5, 1, FACE);
  if (way === 'down') sheet.stamp(SYMBOLS['↓']!, x + 5, y + 16, FACE);
  sheet.rim(false);
  const dx = way === 'left' ? -2 : way === 'right' ? 2 : 0, dy = way === 'up' ? -2 : way === 'down' ? 1 : 0;
  sheet.add(capOf(KNOB, printed(letter), pressed), x + 2 + dx, y + 1 + dy);
  return sheet;
}

// ── What is printed where ─────────────────────────────────────────────────

/** [what the picture shows, what it is called] */
type Print = readonly [string, string];
const FACES = { bottom: 0, right: 1, left: 2, top: 3 } as const;
const PRINTS: Record<PadKind, { faces: readonly [Print, Print, Print, Print]; l1: string; r1: string; l2: string; r2: string; select: Print; start: Print }> = {
  xbox: {
    faces: [['A', 'A'], ['B', 'B'], ['X', 'X'], ['Y', 'Y']],
    l1: 'LB', r1: 'RB', l2: 'LT', r2: 'RT', select: ['view', 'View'], start: ['menu', 'Menu'],
  },
  dualsense: {
    faces: [['✕', 'Cross'], ['○', 'Circle'], ['□', 'Square'], ['△', 'Triangle']],
    l1: 'L1', r1: 'R1', l2: 'L2', r2: 'R2', select: ['create', 'Create'], start: ['menu', 'Options'],
  },
  dualshock: {
    faces: [['✕', 'Cross'], ['○', 'Circle'], ['□', 'Square'], ['△', 'Triangle']],
    l1: 'L1', r1: 'R1', l2: 'L2', r2: 'R2', select: ['Share', 'Share'], start: ['Options', 'Options'],
  },
  nintendo: {
    faces: [['B', 'B'], ['A', 'A'], ['Y', 'Y'], ['X', 'X']],
    l1: 'L', r1: 'R', l2: 'ZL', r2: 'ZR', select: ['−', 'Minus'], start: ['+', 'Plus'],
  },
};
const CROSS_ARMS: Partial<Record<PadPart, readonly PadPart[]>> = { dpad: ['up', 'down', 'west', 'east'], up: ['up'], down: ['down'], west: ['west'], east: ['east'] };
const CROSS_WORDS: Partial<Record<PadPart, string>> = { dpad: 'D-pad', up: 'D-pad up', down: 'D-pad down', west: 'D-pad left', east: 'D-pad right' };

function padArt(kind: PadKind, part: PadPart, pressed: boolean): Sheet {
  const print = PRINTS[kind];
  if (part in FACES) return capOf(ROUND, printed(print.faces[FACES[part as keyof typeof FACES]][0]), pressed);
  if (part === 'l1') return capOf(BUMPER, printed(print.l1), pressed);
  if (part === 'r1') return capOf(flip(BUMPER), printed(print.r1), pressed);
  if (part === 'l2') return capOf(TRIGGER, printed(print.l2), pressed);
  if (part === 'r2') return capOf(flip(TRIGGER), printed(print.r2), pressed);
  if (part === 'select' || part === 'start') {
    const rows = printed(print[part][0]);
    return capOf(rows[0]!.length > 5 ? PILL(rows[0]!.length + 6) : ROUND, rows, pressed);
  }
  if (CROSS_ARMS[part]) return cross(CROSS_ARMS[part], pressed);
  if (part === 'l3') return stick('L', 'in', pressed);
  if (part === 'r3') return stick('R', 'in', pressed);
  if (part === 'right stick' || part === 'right stick up') return stick('R', part === 'right stick' ? null : 'up', pressed);
  return stick('L', (part.split(' ')[1] ?? null) as 'left' | 'right' | 'up' | 'down' | null, pressed);
}
function padWord(kind: PadKind, part: PadPart): string {
  const print = PRINTS[kind];
  if (part in FACES) return print.faces[FACES[part as keyof typeof FACES]][1];
  if (part === 'l1' || part === 'r1' || part === 'l2' || part === 'r2') return print[part];
  if (part === 'select' || part === 'start') return print[part][1];
  if (part === 'l3') return 'Press the left stick';
  if (part === 'r3') return 'Press the right stick';
  return CROSS_WORDS[part] ?? part.replace(/^stick/, 'Left stick').replace(/^right/, 'Right');
}

/** 'xbox bottom' → ['xbox', 'bottom']. null = a key. */
function padName(name: string): [PadKind, PadPart] | null {
  const [kind, ...rest] = name.split(' '), part = rest.join(' ');
  return PADS.includes(kind as PadKind) && PAD_PARTS.includes(part as PadPart) ? [kind as PadKind, part as PadPart] : null;
}

// ── For everybody ─────────────────────────────────────────────────────────

const known = new Map<string, CapArt>();
/** The picture of a cap as numbers. */
export function capArt(name: string, pressed = false): CapArt {
  const key = `${name}/${pressed}`;
  let art = known.get(key);
  if (!art) {
    const pad = padName(name);
    known.set(key, art = pad ? padArt(pad[0], pad[1], pressed) : CLUSTERS[name] ? cluster(CLUSTERS[name], pressed) : keyCap(name, pressed));
  }
  return art;
}

const KEY_WORDS: Record<string, string> = { '←': 'Left arrow', '→': 'Right arrow', '↑': 'Up arrow', '↓': 'Down arrow', WASD: 'W A S D', Arrows: 'Arrow keys' };
/** What a cap is called, for screen readers and wherever there is no picture. */
export function capWord(name: string): string {
  const pad = padName(name);
  return pad ? padWord(...pad) : KEY_WORDS[name] ?? name;
}

/** Draw a cap in level pixels. (x, y) is its top left corner, rim included. 'quiet': it is only there because it is there in reality. 'gold': it stands out among the others. Returns its width. */
export function drawCap(g: CanvasRenderingContext2D, name: string, x: number, y: number, how: boolean | 'quiet' | 'gold' = false): number {
  const { w, h, cells } = capArt(name, how === true);
  const paints = how === 'quiet' ? ['', COLOR.panel, COLOR.night, COLOR.line, COLOR.night] : ['', how ? COLOR.gold : COLOR.ink, how === 'gold' ? COLOR.orange : COLOR.dim, COLOR.night, COLOR.line];
  x = Math.round(x); y = Math.round(y);
  for (let row = 0; row < h; row++) for (let col = 0; col < w; col++) {
    const value = cells[row * w + col]!;
    if (!value) continue;
    let run = 1;
    while (col + run < w && cells[row * w + col + run] === value) run++;
    g.fillStyle = paints[value]!;
    g.fillRect(x + col, y + row, run, 1);
    col += run - 1;
  }
  return w;
}

// ── A big cross ───────────────────────────────────────────────────────────

export type Arm = 'up' | 'down' | 'west' | 'east';
/** Face of the big cross, and how wide an arm is. */
const BIG = 21, ARM = 7;
/** How much room `drawCross` needs. */
export const CROSS_SIZE = { w: BIG + 2, h: BIG + 2 + DEEP } as const;
const ARROWS: readonly (readonly [Arm, string, number, number])[] = [['up', '↑', 8, 2], ['down', '↓', 8, 16], ['west', '←', 2, 8], ['east', '→', 16, 8]];

/** The d-pad on its own, big enough for four words around it. `gold`: the arms that matter right now. `quiet`: nobody needs it. */
export function drawCross(g: CanvasRenderingContext2D, x: number, y: number, gold: readonly Arm[] = [], quiet = false): void {
  const at = (BIG - ARM) / 2, plus = (dx: number, dy: number, more: number, color: string) => {
    g.fillStyle = color;
    g.fillRect(x + 1 + at + dx - more, y + 1 + dy - more, ARM + more * 2, BIG + more * 2);
    g.fillRect(x + 1 + dx - more, y + 1 + at + dy - more, BIG + more * 2, ARM + more * 2);
  };
  const rim = quiet ? COLOR.line : COLOR.night;
  plus(0, 0, 1, rim); plus(0, DEEP, 1, rim);
  plus(0, DEEP, 0, quiet ? COLOR.night : COLOR.dim);
  plus(0, 0, 0, quiet ? COLOR.panel : COLOR.ink);
  for (const [arm, sign, sx, sy] of ARROWS) {
    if (gold.includes(arm)) {
      g.fillStyle = COLOR.gold;
      g.fillRect(x + 1 + (arm === 'east' ? at + ARM : arm === 'west' ? 0 : at), y + 1 + (arm === 'down' ? at + ARM : arm === 'up' ? 0 : at), ...((arm === 'up' || arm === 'down' ? [ARM, at] : [at, ARM]) as [number, number]));
    }
    g.fillStyle = quiet ? COLOR.line : COLOR.night;
    SYMBOLS[sign]!.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] === '#') g.fillRect(x + 1 + sx + i, y + 1 + sy + j, 1, 1); });
  }
}

/** 'Hold [Space] in the air' → words and caps in turn. */
const partsOf = (text: string): { cap: boolean; text: string }[] =>
  text.split(/\[(.+?)\]/).map((part, i) => ({ cap: i % 2 === 1, text: part.trim() })).filter(p => p.text);
const GAP = 4;

/** Size of a line of drawCapText. */
export function capTextSize(text: string): { w: number; h: number } {
  const sizes = partsOf(text).map(p => (p.cap ? capArt(p.text) : { w: textWidth(p.text), h: 5 }));
  return { w: sizes.reduce((sum, s) => sum + s.w, GAP * Math.max(0, sizes.length - 1)), h: Math.max(5, ...sizes.map(s => s.h)) };
}
/**
 * One line of pixel text with caps in it: 'Hold [Space] in the air'. (x, y) is
 * its top left or top centre. `write` draws the words, for example with a rim.
 */
export function drawCapText(
  g: CanvasRenderingContext2D, text: string, x: number, y: number,
  write: (text: string, x: number, y: number) => void, align: 'left' | 'center' = 'left', pressed = false,
): void {
  const size = capTextSize(text);
  let at = Math.round(align === 'center' ? x - size.w / 2 : x);
  for (const part of partsOf(text)) {
    if (part.cap) {
      const { w, h } = capArt(part.text);
      drawCap(g, part.text, at, y + Math.floor((size.h - h) / 2), pressed);
      at += w + GAP;
    } else {
      write(part.text, at, Math.round(y) + Math.floor((size.h - 5) / 2));
      at += textWidth(part.text) + GAP;
    }
  }
}

/** A cap for the page. Screen readers and copied text get its word. Looks are in ui.css, `--cap` is its scale. */
export function capElement(name: string, pressed = false): HTMLElement {
  const el = document.createElement('kbd'), canvas = document.createElement('canvas'), word = document.createElement('span');
  const { w, h } = capArt(name, pressed);
  el.className = 'cap';
  el.title = capWord(name);
  canvas.width = w; canvas.height = h;
  canvas.style.setProperty('--w', String(w));
  canvas.setAttribute('aria-hidden', 'true');
  drawCap(canvas.getContext('2d')!, name, 0, 0, pressed);
  word.className = 'sr-only';
  word.textContent = capWord(name);
  el.append(canvas, word);
  return el;
}
/** The same for a sentence with caps in it: 'Press [F] to dance'. */
export function capSentence(text: string): (string | HTMLElement)[] {
  return text.split(/\[(.+?)\]/).map((part, i) => (i % 2 ? capElement(part) : part)).filter(p => p !== '');
}
