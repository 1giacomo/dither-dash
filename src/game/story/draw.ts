import { HEIGHT, PLAYER_H, PLAYER_W, WIDTH } from '../../core/constants';
import type { CharacterDef, PlayerState, View } from '../../core/types';
import { bayer, ditherRect } from '../../design/dither';
import { COLOR } from '../../design/palette';
import { drawText, textWidth } from '../../design/text';
import { T } from '../../design/theme';
import { clock, gap } from './times';
import type { Race } from './race';
import type { Best } from './records';

/** Everything the story draws on top of a level: the ghost, the clock, and what a run was worth. */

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

/** The clock in the top right corner, and below it the time to beat: your own, or the best there is. */
export function drawClock(g: CanvasRenderingContext2D, race: Race, best: Best, tick: number, counts: boolean): void {
  const { mine } = race, most = mine?.ticks ?? best.ticks, now = race.result?.ticks ?? tick, time = clock(now), aim = `${mine ? 'best' : 'WR'} ${clock(most)}`;
  const w = Math.max(textWidth('00.00', 2), textWidth(time, 2), textWidth(aim)) + 8, x = WIDTH - 3 - w, right = x + w - 4;
  g.fillStyle = COLOR.night;
  g.fillRect(x, 3, w, most ? 25 : 16);
  drawText(g, time, right, 6, !counts ? COLOR.line : most && now > most ? COLOR.dim : COLOR.ink, 2, 'right');
  if (most) drawText(g, aim, right, 20, COLOR.dim, 1, 'right');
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

const PANEL = { w: 252, h: 134 };
/** Seconds after the finish until it shows, and until it is all there. */
const WAIT = 0.35, COME = 0.25;
/** How big the time is. It is what this screen is about, and what one would show to others. */
const BIG = 9;

/** Your time. `keys` is the line at the bottom, drawn by whoever knows the keys. */
export function drawResult(g: CanvasRenderingContext2D, race: Race, best: Best, age: number, view: View, keys: (cx: number, y: number) => void): void {
  const { result, stage } = race;
  if (!result || age < WAIT) return;
  const { w, h } = PANEL, x = Math.round((WIDTH - w) / 2), y = Math.round((HEIGHT - h) / 2) - 12, cx = x + w / 2, here = view.calm ? 1 : Math.min(1, (age - WAIT) / COME);
  if (here < 1) { ditherRect(g, { x, y, w, h }, COLOR.night, here); return; }
  const { before, better, counts, ticks } = result, time = clock(ticks), record = better && best.who === 'You';
  box(g, x, y, w, h, better ? COLOR.gold : COLOR.line);
  drawText(g, stage.name, cx, y + 9, COLOR.dim, 1, 'center');
  // minutes are long, but still have to fit
  let scale = BIG;
  while (textWidth(time, scale) > w - 24) scale--;
  drawText(g, time, cx, y + 21 + Math.floor(((BIG - scale) * 5) / 2), better ? COLOR.gold : COLOR.ink, scale, 'center');
  const [news, color] = !counts ? ['practice', COLOR.dim] : record ? ['world record', COLOR.gold] : !before ? ['first win', COLOR.gold]
    : better ? [`new best ${gap(ticks - before.ticks)}`, COLOR.gold] : [ticks === before.ticks ? 'your best again' : `${gap(ticks - before.ticks)} to your best`, COLOR.ink];
  drawText(g, news, cx, y + 75, color, 2, 'center');
  const mine = before && !better ? `best ${clock(before.ticks)}   ` : '';
  drawText(g, `${mine}WR ${best.who} ${clock(best.ticks)}`, cx, y + 93, COLOR.dim, 1, 'center');
  g.fillStyle = COLOR.line;
  g.fillRect(x + 10, y + 106, w - 20, 1);
  keys(cx, y + 116);
}
