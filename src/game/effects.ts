import { HEIGHT, PLAYER_H, PLAYER_W, TILE, WIDTH } from '../core/constants';
import { pieceRect } from '../core/geometry';
import type { CharacterDef, Piece, SimEvent, Vec, View } from '../core/types';
import { capTextSize, drawCapText } from '../design/caps';
import { ditherRect } from '../design/dither';
import { noise } from '../design/glitch';
import { COLOR } from '../design/palette';
import { BLINK, powerKind } from '../pieces/powers/kinds';
import { T } from '../design/theme';
import { drawText, textWidth } from '../design/text';
import { withJumpCap } from './controls';

interface Spark { x: number; y: number; vx: number; vy: number; born: number; life: number; size: number; color: string; weight: number }

const WIPE = 0.4, ARRIVE = 1.4, MESSAGE = 2.2, HINT = 1.8;
/** How often a power-up explains itself. */
const EXPLAIN = 2;

/** Everything on screen that only decorates: dust, sparks, the wipe between scenarios, messages. */
export class Effects {
  private sparks: Spark[] = [];
  private wipedAt = -9;
  private arrivals: Piece[] = [];
  private arrivedAt = -9;
  private text = '';
  private textAt = -9;
  private partyAt = -9;
  private count = 0;
  /** The name of what was just picked up, and how to use it. */
  private hint = { name: '', how: '', x: 0, y: 0, at: -9 };
  private explained = new Map<number, number>();

  /** A new scenario: the picture builds up out of the dark. */
  wipe(now: number): void { this.wipedAt = now; this.arrivals = []; }
  /** Point at pieces that were just added. */
  arrive(pieces: Piece[], now: number): void { this.arrivals = pieces; this.arrivedAt = now; }
  /** Another level was loaded from outside: nothing from the last one may stay on screen. */
  clear(): void { this.sparks = []; this.arrivals = []; this.wipedAt = this.arrivedAt = this.textAt = this.partyAt = this.hint.at = -9; }
  message(text: string, now: number): void { this.text = text; this.textAt = now; }
  /** Nothing more to say. */
  hush(): void { this.textAt = -9; }

  /** A new record: gold pixels rain down behind the banner. */
  celebrate(now: number): void {
    this.partyAt = now;
    for (let i = 0; i < 110; i++) {
      const id = this.count++;
      this.sparks.push({
        x: noise(id, 1) * WIDTH, y: -8, vx: (noise(id, 2) - 0.5) * 40, vy: 10 + noise(id, 6) * 60, born: now + noise(id, 7) * 1.1,
        life: 2.2, size: noise(id, 4) < 0.5 ? 2 : 3, color: [COLOR.gold, COLOR.gold, COLOR.ink, COLOR.orange][Math.floor(noise(id, 5) * 4)]!, weight: 70,
      });
    }
  }

  /** What followed the player breaks. */
  shatter(at: Vec, now: number): void {
    this.burst(24, at.x, at.y, now, { speed: 90, up: 40, colors: [COLOR.gold, COLOR.gold, COLOR.orange, COLOR.ink], life: 0.9, weight: 200 });
  }

  /** What followed the player is theirs now. */
  gain(at: Vec, now: number): void {
    this.burst(40, at.x, at.y, now, { speed: 110, up: 20, colors: [COLOR.gold, COLOR.gold, COLOR.ink, COLOR.orange], life: 0.9, weight: 60 });
  }

  private burst(n: number, x: number, y: number, now: number, o: { speed: number; up: number; colors: readonly string[]; life: number; weight: number }): void {
    for (let i = 0; i < n; i++) {
      const id = this.count++, turn = noise(id, 1) * Math.PI * 2, speed = o.speed * (0.3 + noise(id, 2) * 0.7);
      this.sparks.push({
        x, y, vx: Math.cos(turn) * speed, vy: Math.sin(turn) * speed - o.up, born: now,
        life: o.life * (0.5 + noise(id, 3) * 0.5), size: noise(id, 4) < 0.3 ? 2 : 1,
        color: o.colors[Math.floor(noise(id, 5) * o.colors.length)]!, weight: o.weight,
      });
    }
  }

  sim(events: SimEvent[], character: CharacterDef, now: number): void {
    for (const e of events) {
      const x = e.x + PLAYER_W / 2, feet = e.y + PLAYER_H;
      if (e.type === 'jump') this.burst(4, x, feet, now, { speed: 25, up: 6, colors: [T.edge, T.line], life: 0.3, weight: 60 });
      if (e.type === 'walljump') this.burst(8, e.wall < 0 ? e.x : e.x + PLAYER_W, e.y + PLAYER_H / 2, now, { speed: 45, up: 4, colors: [T.edge, T.light, T.line], life: 0.35, weight: 90 });
      if (e.type === 'land') this.burst(6, x, feet - 1, now, { speed: 35, up: 14, colors: [T.edge, T.light, T.line], life: 0.35, weight: 120 });
      if (e.type === 'bounce') this.burst(10, x, feet, now, { speed: 60, up: 30, colors: [COLOR.gold, COLOR.ink], life: 0.45, weight: 160 });
      if (e.type === 'power') this.power(e, now);
      if (e.type === 'die') this.hint.at = -9;
      if (e.type === 'finish') this.burst(46, x, e.y, now, { speed: 130, up: 70, colors: [COLOR.gold, COLOR.ink, COLOR.orange, character.color], life: 1.1, weight: 220 });
    }
  }

  private power(e: SimEvent & { type: 'power' }, now: number): void {
    const x = e.x + PLAYER_W / 2, y = e.y + PLAYER_H / 2, kind = powerKind(e.power), colors = [COLOR.power, COLOR.ink, COLOR.powerShade];
    if (e.what === 'get' && kind) {
      this.burst(18, x, y, now, { speed: 90, up: 20, colors, life: 0.5, weight: 60 });
      const times = this.explained.get(e.power) ?? 0;
      this.explained.set(e.power, times + 1);
      this.hint = { name: kind.name, how: times < EXPLAIN ? kind.how : '', x, y: e.y, at: now };
    }
    if (e.what === 'use') this.burst(e.power === BLINK ? 26 : 10, x, e.power === BLINK ? y : e.y + PLAYER_H, now, { speed: e.power === BLINK ? 40 : 60, up: -10, colors, life: 0.4, weight: 40 });
    if (e.what === 'hit') this.burst(34, x, y, now, { speed: 150, up: 10, colors, life: 0.6, weight: 120 });
    if (e.what === 'end') this.burst(6, x, y, now, { speed: 40, up: 10, colors: [COLOR.powerShade, COLOR.dim], life: 0.35, weight: 90 });
  }

  draw(g: CanvasRenderingContext2D, { time: now, calm, bottom = HEIGHT }: View): void {
    this.sparks = this.sparks.filter(s => now < s.born + s.life);
    if (!calm) for (const s of this.sparks) {
      const t = now - s.born;
      if (t < 0) continue;
      g.fillStyle = s.color;
      g.fillRect(Math.round(s.x + s.vx * t), Math.round(s.y + s.vy * t + s.weight * t * t), s.size, s.size);
    }

    const { hint } = this, shown = now - hint.at;
    if (shown < HINT) {
      const up = calm ? 16 : 16 + Math.round(Math.min(1, shown * 3) * 8), how = hint.how && withJumpCap(hint.how), size = capTextSize(how);
      const half = Math.max(textWidth(hint.name), size.w) / 2 + 4, cx = Math.max(half, Math.min(WIDTH - half, hint.x)), high = how ? size.h + 10 : 7;
      const top = hint.y - up - high < 4 ? hint.y + PLAYER_H + 10 : hint.y - up - high;
      rimmed(g, hint.name, cx, top, COLOR.power);
      if (how) drawCapText(g, how, cx, top + 8, (text, x, y) => rimmed(g, text, x, y, COLOR.ink, 'left'), 'center');
    }

    const arrival = now - this.arrivedAt;
    if (arrival < ARRIVE && (calm || Math.floor(arrival * 8) % 2 === 0)) for (const p of this.arrivals) {
      const r = pieceRect(p), gap = calm ? 3 : 3 + Math.round(Math.max(0, 1 - arrival * 4) * 10);
      corners(g, r.x - gap, r.y - gap, r.w + gap * 2, r.h + gap * 2);
    }

    const wiped = (now - this.wipedAt) / WIPE;
    if (wiped < 1 && !calm) {
      const band = 32;
      for (let x = 0; x < WIDTH; x += band) ditherRect(g, { x, y: 0, w: band, h: bottom }, COLOR.night, 1.6 - wiped * 2.6 + (x / WIDTH) * 1);
    }

    if (now - this.textAt < MESSAGE) banner(g, this.text, this.partyAt === this.textAt ? COLOR.gold : COLOR.ink);
  }
}

function corners(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  g.fillStyle = COLOR.ink;
  for (const [cx, dx] of [[x, 1], [x + w - 1, -1]] as const) for (const [cy, dy] of [[y, 1], [y + h - 1, -1]] as const) {
    for (let i = 0; i < 5; i++) { g.fillRect(cx + dx * i, cy, 1, 1); g.fillRect(cx, cy + dy * i, 1, 1); }
  }
}

/** Text that can be read in front of anything. */
function rimmed(g: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, align: 'left' | 'center' = 'center'): void {
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) if (dx || dy) drawText(g, text, x + dx, y + dy, T.outline, 1, align);
  drawText(g, text, x, y, color, 1, align);
}

function banner(g: CanvasRenderingContext2D, text: string, color: string): void {
  const scale = textWidth(text, 2) < WIDTH - TILE * 2 ? 2 : 1, w = textWidth(text, scale) + 16, h = 5 * scale + 10;
  const x = Math.round((WIDTH - w) / 2), y = 20;
  g.fillStyle = COLOR.night;
  g.fillRect(x, y, w, h);
  g.fillStyle = COLOR.line;
  g.fillRect(x, y, w, 1); g.fillRect(x, y + h - 1, w, 1); g.fillRect(x, y, 1, h); g.fillRect(x + w - 1, y, 1, h);
  drawText(g, text, WIDTH / 2, y + 5, color, scale, 'center');
}

/** Round, best round and difficulty in the top left corner. Gold while this run is the furthest one ever. Returns where the next thing may be drawn. */
export function drawStatus(g: CanvasRenderingContext2D, s: { round: number; best: number; record: boolean; difficulty: number; edited: boolean }): number {
  const y = 6, left = s.edited ? 'Your level' : `Round ${s.round}`, best = !s.edited && s.best > s.round ? `best ${s.best}` : '';
  const dot = 6 + textWidth(left) + 3, words = best ? dot + 5 + textWidth(best) : 6 + textWidth(left);
  g.fillStyle = COLOR.night;
  g.fillRect(3, y - 3, words + (s.edited ? 0 : 33), 11);
  drawText(g, left, 6, y, !s.edited && s.record && s.round > 2 ? COLOR.gold : COLOR.dim);
  if (best) {
    g.fillRect(dot, y + 2, 1, 1);
    drawText(g, best, dot + 5, y, COLOR.dim);
  }
  const end = 3 + words + (s.edited ? 0 : 33) + 6;
  if (s.edited) return end;
  // difficulty: five steps, filling up
  for (let i = 0; i < 5; i++) {
    g.fillStyle = s.difficulty * 5 > i + 0.001 ? (i > 2 ? COLOR.red : COLOR.gold) : COLOR.line;
    g.fillRect(words + 7 + i * 5, y + 4 - i, 3, 1 + i);
  }
  return end;
}

/** Below the status: which key brings help. */
export function drawOffer(g: CanvasRenderingContext2D, line: string): void {
  const { w, h } = capTextSize(line);
  g.fillStyle = COLOR.night;
  g.fillRect(3, 16, w + 6, h + 4);
  drawCapText(g, line, 6, 18, (text, x, y) => drawText(g, text, x, y, COLOR.dim));
}
