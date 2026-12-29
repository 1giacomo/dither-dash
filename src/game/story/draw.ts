import { HEIGHT, PLAYER_H, PLAYER_W, WIDTH } from '../../core/constants';
import type { CharacterDef, PlayerState, View } from '../../core/types';
import { bayer, ditherRect } from '../../design/dither';
import { COLOR } from '../../design/palette';
import { drawText, textWidth } from '../../design/text';
import { T } from '../../design/theme';
import { gap, limitOf, MEDALS, seconds, tenths, type Medal } from './medals';
import type { Race } from './race';
import type { Best } from './records';

/** Everything the story draws on top of a level: the ghost, the clock, and what a run was worth. */

const METAL: Record<Medal, { main: string; light: string; shade: string }> = {
  bronze: { main: '#c9723f', light: '#f2b183', shade: '#84421f' },
  silver: { main: '#b9c0d0', light: '#f4f6fb', shade: '#737b90' },
  gold: { main: COLOR.gold, light: COLOR.ink, shade: COLOR.orange },
};
/** A round piece of metal: o rim, m metal, l light, s shade, * the sign on it. One pip, two pips or a star, so that nobody has to tell colors apart. */
const DISC = ['..ooooo..', '.ollmmmo.', 'olmmmmmso', 'olmmmmmso', 'ommmmmmso', 'ommmmmsso', 'ommmmmsso', '.ommssso.', '..ooooo..'];
const SIGN: Record<Medal, readonly [number, number][]> = {
  bronze: [[4, 3], [4, 4], [4, 5]],
  silver: [[3, 3], [3, 4], [3, 5], [5, 3], [5, 4], [5, 5]],
  gold: [[4, 2], [4, 3], [2, 4], [3, 4], [4, 4], [5, 4], [6, 4], [4, 5], [3, 5], [5, 5], [4, 6]],
};
export const MEDAL_SIZE = 9;

/** (x, y) is the top left. Not `won` yet: only its rim and its sign. null: the place where one could be. */
export function drawMedal(g: CanvasRenderingContext2D, x: number, y: number, medal: Medal | null, scale = 1, won = true): void {
  const dot = (cx: number, cy: number, color: string) => { g.fillStyle = color; g.fillRect(x + cx * scale, y + cy * scale, scale, scale); };
  const metal = medal && METAL[medal];
  DISC.forEach((row, cy) => [...row].forEach((c, cx) => {
    if (c === '.') return;
    if (!metal || !won) { dot(cx, cy, c === 'o' ? COLOR.line : COLOR.panel); return; }
    dot(cx, cy, c === 'o' ? COLOR.night : c === 'l' ? metal.light : c === 's' ? metal.shade : metal.main);
  }));
  if (medal) for (const [cx, cy] of SIGN[medal]) dot(cx, cy, METAL[medal].shade);
}

/** Text that can be read in front of anything. */
export function rimmed(g: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, scale = 1): void {
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) if (dx || dy) drawText(g, text, x + dx, y + dy, T.outline, scale, 'center');
  drawText(g, text, x, y, color, scale, 'center');
}

export function box(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, line: string = COLOR.line, fill: string = COLOR.night): void {
  g.fillStyle = fill; g.fillRect(x, y, w, h);
  g.fillStyle = line;
  g.fillRect(x, y, w, 1); g.fillRect(x, y + h - 1, w, 1); g.fillRect(x, y, 1, h); g.fillRect(x + w - 1, y, 1, h);
}

// ── The ghost ─────────────────────────────────────────────────────────────

const SIZE = 64, MIDDLE = 24;
let paper: CanvasRenderingContext2D | null = null, holes: HTMLCanvasElement | null = null;

/** Every other pixel, more or less: what is left of a creature that is only a memory. */
function loose(): HTMLCanvasElement {
  if (holes) return holes;
  holes = document.createElement('canvas');
  holes.width = holes.height = SIZE;
  const g = holes.getContext('2d')!;
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) if (bayer(x & 3, y & 3) < 0.5) g.fillRect(x, y, 1, 1);
  return holes;
}

/** The character out of loose pixels. The holes move along with it, so it does not flicker while it runs. */
export function drawGhost(g: CanvasRenderingContext2D, c: CharacterDef, p: Readonly<PlayerState>, view: View): void {
  if (!paper) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    paper = canvas.getContext('2d')!;
  }
  const s = paper, left = Math.round(p.x) - MIDDLE, top = Math.round(p.y) - MIDDLE;
  s.save();
  s.clearRect(0, 0, SIZE, SIZE);
  s.translate(-left, -top);
  c.draw(s, p, view);
  s.restore();
  s.save();
  s.globalCompositeOperation = 'destination-in';
  s.drawImage(loose(), 0, 0);
  s.restore();
  g.drawImage(s.canvas, left, top);
}

// ── While you run ─────────────────────────────────────────────────────────

/** The clock in the top right corner, and the time to beat. */
export function drawClock(g: CanvasRenderingContext2D, race: Race, tick: number, counts: boolean): void {
  const goal = race.goal, most = goal?.ticks ?? race.mine?.ticks ?? race.par, now = race.result?.ticks ?? tick;
  const time = tenths(now), aim = tenths(most), wide = Math.max(textWidth('00.0'), textWidth(time)), w = wide + textWidth(aim) + 25, x = WIDTH - 3 - w;
  g.fillStyle = COLOR.night;
  g.fillRect(x, 3, w, 11);
  drawText(g, time, x + 3 + wide, 6, !counts ? COLOR.line : now > most ? COLOR.dim : COLOR.ink, 1, 'right');
  drawMedal(g, x + wide + 9, 4, goal?.medal ?? 'gold');
  drawText(g, aim, x + w - 3, 6, COLOR.dim, 1, 'right');
}

/** The name of the level, while one looks around. */
export function drawName(g: CanvasRenderingContext2D, name: string): void {
  const w = textWidth(name, 2) + 16, x = Math.round((WIDTH - w) / 2);
  box(g, x, 20, w, 20);
  drawText(g, name, WIDTH / 2, 25, COLOR.ink, 2, 'center');
}

/** How long the halfway time stays, in ticks. */
const SPLIT = 80;
/** Halfway, above the head: how far ahead or behind. */
export function drawSplit(g: CanvasRenderingContext2D, race: Race, tick: number, at: { x: number; y: number }, view: View): void {
  const { split } = race;
  if (!split || tick - split.tick > SPLIT) return;
  const up = view.calm ? 0 : Math.max(0, 4 - (tick - split.tick)), above = at.y - 26 - up;
  const x = Math.max(24, Math.min(WIDTH - 24, at.x + PLAYER_W / 2));
  rimmed(g, gap(split.behind), x, above < 4 ? at.y + PLAYER_H + 10 : above, split.behind < 0 ? COLOR.gold : COLOR.ink, 2);
}

// ── At the flag ───────────────────────────────────────────────────────────

const PANEL = { w: 196, h: 92 };
/** Seconds after the finish until it shows, and until it is all there. */
const WAIT = 0.35, COME = 0.25;

/** What the run was worth. `keys` is the line at the bottom, drawn by whoever knows the keys. */
export function drawResult(g: CanvasRenderingContext2D, race: Race, best: Best, age: number, view: View, keys: (cx: number, y: number) => void): void {
  const { result, par } = race;
  if (!result || age < WAIT) return;
  const { w, h } = PANEL, x = Math.round((WIDTH - w) / 2), y = Math.round((HEIGHT - h) / 2) - 20, here = view.calm ? 1 : Math.min(1, (age - WAIT) / COME);
  if (here < 1) { ditherRect(g, { x, y, w, h }, COLOR.night, here); return; }
  box(g, x, y, w, h);
  drawMedal(g, x + 10, y + 9, result.medal, 2);
  drawText(g, seconds(result.ticks), x + 36, y + 11, COLOR.ink, 3);
  // what is new about it, on the right
  const { before, better, counts } = result, right = x + w - 10;
  if (!counts) drawText(g, 'practice', right, y + 11, COLOR.dim, 1, 'right');
  else if (!before) drawText(g, 'first win', right, y + 11, COLOR.gold, 1, 'right');
  else {
    drawText(g, gap(result.ticks - before.ticks), right, y + 11, better ? COLOR.gold : COLOR.dim, 1, 'right');
    drawText(g, better ? 'new best' : `best ${tenths(before.ticks)}`, right, y + 20, better ? COLOR.gold : COLOR.dim, 1, 'right');
  }
  g.fillStyle = COLOR.line;
  g.fillRect(x + 10, y + 34, w - 20, 1);
  const have = result.medal ? MEDALS.indexOf(result.medal) : -1, step = (w - 20) / 3;
  MEDALS.forEach((m, i) => {
    const cx = Math.round(x + 10 + i * step);
    drawMedal(g, cx, y + 41, m, 1, i <= have);
    drawText(g, seconds(limitOf(m, par)), cx + 13, y + 43, i <= have ? COLOR.ink : COLOR.dim);
  });
  drawText(g, `WR ${best.who} ${seconds(best.ticks)}`, x + 10, y + 57, best.who === 'You' ? COLOR.gold : COLOR.dim);
  g.fillStyle = COLOR.line;
  g.fillRect(x + 10, y + 68, w - 20, 1);
  keys(x + w / 2, y + 75);
}
