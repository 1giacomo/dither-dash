import { HEIGHT, PLAYER_H, PLAYER_W, TILE, WIDTH } from '../core/constants';
import { pieceRect } from '../core/geometry';
import type { CharacterDef, Piece, SimEvent, View } from '../core/types';
import { ditherRect } from '../design/dither';
import { noise } from '../design/glitch';
import { COLOR } from '../design/palette';
import { T } from '../design/theme';
import { drawText, textWidth } from '../design/text';

interface Spark { x: number; y: number; vx: number; vy: number; born: number; life: number; size: number; color: string; weight: number }

const WIPE = 0.4, ARRIVE = 1.4, MESSAGE = 2.2;

/** Everything on screen that only decorates: dust, sparks, the wipe between scenarios, messages. */
export class Effects {
  private sparks: Spark[] = [];
  private wipedAt = -9;
  private arrivals: Piece[] = [];
  private arrivedAt = -9;
  private text = '';
  private textAt = -9;
  private count = 0;

  /** A new scenario: the picture builds up out of the dark. */
  wipe(now: number): void { this.wipedAt = now; this.arrivals = []; }
  /** Point at pieces that were just added. */
  arrive(pieces: Piece[], now: number): void { this.arrivals = pieces; this.arrivedAt = now; }
  /** Another level was loaded from outside: nothing from the last one may stay on screen. */
  clear(): void { this.sparks = []; this.arrivals = []; this.wipedAt = this.arrivedAt = this.textAt = -9; }
  message(text: string, now: number): void { this.text = text; this.textAt = now; }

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
      if (e.type === 'finish') this.burst(46, x, e.y, now, { speed: 130, up: 70, colors: [COLOR.gold, COLOR.ink, COLOR.orange, character.color], life: 1.1, weight: 220 });
      if (e.type === 'die') this.burst(22, x, Math.min(e.y + PLAYER_H / 2, HEIGHT - 4), now, { speed: 120, up: 50, colors: [character.color, character.shade, COLOR.ink], life: 0.7, weight: 260 });
    }
  }

  draw(g: CanvasRenderingContext2D, { time: now, calm }: View): void {
    this.sparks = this.sparks.filter(s => now < s.born + s.life);
    if (!calm) for (const s of this.sparks) {
      const t = now - s.born;
      g.fillStyle = s.color;
      g.fillRect(Math.round(s.x + s.vx * t), Math.round(s.y + s.vy * t + s.weight * t * t), s.size, s.size);
    }

    const arrival = now - this.arrivedAt;
    if (arrival < ARRIVE && (calm || Math.floor(arrival * 8) % 2 === 0)) for (const p of this.arrivals) {
      const r = pieceRect(p), gap = calm ? 3 : 3 + Math.round(Math.max(0, 1 - arrival * 4) * 10);
      corners(g, r.x - gap, r.y - gap, r.w + gap * 2, r.h + gap * 2);
    }

    const wiped = (now - this.wipedAt) / WIPE;
    if (wiped < 1 && !calm) {
      const band = 32;
      for (let x = 0; x < WIDTH; x += band) ditherRect(g, { x, y: 0, w: band, h: HEIGHT }, COLOR.night, 1.6 - wiped * 2.6 + (x / WIDTH) * 1);
    }

    if (now - this.textAt < MESSAGE) banner(g, this.text);
  }
}

function corners(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  g.fillStyle = COLOR.ink;
  for (const [cx, dx] of [[x, 1], [x + w - 1, -1]] as const) for (const [cy, dy] of [[y, 1], [y + h - 1, -1]] as const) {
    for (let i = 0; i < 5; i++) { g.fillRect(cx + dx * i, cy, 1, 1); g.fillRect(cx, cy + dy * i, 1, 1); }
  }
}

function banner(g: CanvasRenderingContext2D, text: string): void {
  const scale = textWidth(text, 2) < WIDTH - TILE * 2 ? 2 : 1, w = textWidth(text, scale) + 16, h = 5 * scale + 10;
  const x = Math.round((WIDTH - w) / 2), y = 20;
  g.fillStyle = COLOR.night;
  g.fillRect(x, y, w, h);
  g.fillStyle = COLOR.line;
  g.fillRect(x, y, w, 1); g.fillRect(x, y + h - 1, w, 1); g.fillRect(x, y, 1, h); g.fillRect(x + w - 1, y, 1, h);
  drawText(g, text, WIDTH / 2, y + 5, COLOR.ink, scale, 'center');
}

/** Round, deaths and difficulty along the top edge. */
export function drawStatus(g: CanvasRenderingContext2D, s: { round: number; deaths: number; difficulty: number; edited: boolean }): void {
  const y = 6, left = s.edited ? 'Your level' : `Round ${s.round}`, right = `Deaths ${s.deaths}`;
  g.fillStyle = COLOR.night;
  g.fillRect(3, y - 3, textWidth(left) + 6 + (s.edited ? 0 : 36), 11);
  g.fillRect(WIDTH - 9 - textWidth(right), y - 3, textWidth(right) + 6, 11);
  drawText(g, left, 6, y, COLOR.dim);
  drawText(g, right, WIDTH - 6, y, COLOR.dim, 1, 'right');
  if (s.edited) return;
  // difficulty: five steps, filling up
  const x = 6 + textWidth(left) + 7;
  for (let i = 0; i < 5; i++) {
    g.fillStyle = s.difficulty * 5 > i + 0.001 ? (i > 2 ? COLOR.red : COLOR.gold) : COLOR.line;
    g.fillRect(x + i * 5, y + 4 - i, 3, 1 + i);
  }
}
