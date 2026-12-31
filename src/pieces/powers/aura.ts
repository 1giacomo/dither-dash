import { PLAYER_H as H, PLAYER_W as W } from '../../core/constants';
import type { CharacterDef, Collider, PlayerState, View, World } from '../../core/types';
import { bayer, ditherPattern, ditherRect } from '../../design/dither';
import { noise } from '../../design/glitch';
import { COLOR } from '../../design/palette';
import { T } from '../../design/theme';
import { blinkTarget, canUse, isFrozen, POWER, wantsJump } from './act';
import { AIR_JUMP, BLINK, DASH, GLIDER, JETPACK, powerKind, SHIELD, SLOW, STAR } from './kinds';

/**
 * How a power-up looks on whoever has it. Worked out from the player's state
 * and the character's own drawing, so it fits all of them without a picture for each.
 */

// ── Shadows of the character ──────────────────────────────────────────────

const SIZE = 64, MIDDLE = 24;
let scratch: CanvasRenderingContext2D | null = null;
function paper(): CanvasRenderingContext2D {
  if (!scratch) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    scratch = canvas.getContext('2d')!;
  }
  return scratch;
}

/** How far the drawing of a character reaches behind their back, past the box. Measured once, on somebody standing still. */
const backs = new Map<string, number>();
function backOf(c: CharacterDef, p: Readonly<PlayerState>): number {
  let back = backs.get(c.id);
  if (back === undefined) {
    const s = paper();
    s.save();
    s.clearRect(0, 0, SIZE, SIZE);
    c.draw(s, { ...p, x: MIDDLE, y: MIDDLE, vx: 0, vy: 0, grounded: true, running: false, sliding: false, wall: 0, facing: 1, dead: false, finished: false }, { time: 0, calm: true });
    s.restore();
    const { data } = s.getImageData(0, MIDDLE, MIDDLE, H);
    let x = 0;
    while (x < MIDDLE && !Array.from({ length: H }, (_, y) => data[(y * MIDDLE + x) * 4 + 3]!).some(a => a > 0)) x++;
    backs.set(c.id, back = MIDDLE - x);
  }
  return back;
}

/** The character's shape in one color, thinned out by the dither pattern. (dx, dy) = moved away from the player. */
function shadow(g: CanvasRenderingContext2D, c: CharacterDef, p: Readonly<PlayerState>, view: View, color: string, amount: number, dx = 0, dy = 0): void {
  if (amount <= 0) return;
  const s = paper(), left = Math.round(p.x) - MIDDLE, top = Math.round(p.y) - MIDDLE;
  s.save();
  s.clearRect(0, 0, SIZE, SIZE);
  s.translate(-left, -top);
  c.draw(s, p, view);
  s.restore();
  s.save();
  s.globalCompositeOperation = 'source-in';
  s.fillStyle = color;
  s.fillRect(0, 0, SIZE, SIZE);
  if (amount < 1) {
    s.globalCompositeOperation = 'destination-in';
    s.fillStyle = ditherPattern(s, color, amount);
    s.fillRect(0, 0, SIZE, SIZE);
  }
  s.restore();
  g.drawImage(s.canvas, left + Math.round(dx), top + Math.round(dy));
}

// ── Time left ─────────────────────────────────────────────────────────────

/** The last part of something that runs out: half a second, or a third of it when there is little. */
export function isEnding(p: Readonly<PlayerState>): boolean {
  const lasts = powerKind(p.power)?.lasts;
  if (lasts === 'uses') return p.powerLeft <= 1;
  return (lasts === 'time' || lasts === 'fuel') && p.powerLeft <= Math.max(0.5, p.powerFull / 4) * Math.min(1, p.powerFull / 1.5);
}
const isGliding = (p: Readonly<PlayerState>): boolean => p.power === GLIDER && p.powerOn && p.vy > 0;
const blinkOn = (view: View): boolean => view.calm || Math.floor(view.time * 10) % 2 === 0;

/** A small bar, or a dot for each use, right above the head. */
function drawMeter(g: CanvasRenderingContext2D, p: Readonly<PlayerState>, view: View): void {
  const kind = powerKind(p.power);
  if (!kind || (kind.lasts === 'once' && p.powerFull <= 1)) return;
  const top = Math.round(p.y) - (isGliding(p) ? 28 : 14), cx = Math.round(p.x) + W / 2, y = top < 6 ? Math.round(p.y) + H + 4 : top;
  const ending = isEnding(p), color = !ending ? COLOR.power : blinkOn(view) ? COLOR.orange : COLOR.ink;
  const dots = kind.lasts === 'uses' || kind.lasts === 'once';
  const wide = dots ? p.powerFull * 4 - 1 : 14, x = Math.round(cx - wide / 2);
  g.fillStyle = T.outline;
  g.fillRect(x - 2, y - 1, wide + 4, 5);
  g.fillRect(x - 1, y - 2, wide + 2, 7);
  if (dots) for (let i = 0; i < p.powerFull; i++) {
    g.fillStyle = i < p.powerLeft ? color : COLOR.line;
    g.fillRect(x + i * 4, y, 3, 3);
  } else {
    g.fillStyle = COLOR.line;
    g.fillRect(x, y, wide, 3);
    g.fillStyle = color;
    g.fillRect(x, y, Math.max(1, Math.ceil((p.powerLeft / p.powerFull) * wide)), 3);
  }
}

// ── What hangs on the character ───────────────────────────────────────────

/** Rows of a small picture for somebody looking right, mirrored for the left. (x, y) from the top left of the box. */
function sprite(g: CanvasRenderingContext2D, p: Readonly<PlayerState>, facing: number, rows: readonly string[], x: number, y: number): void {
  const paint: Record<string, string> = { w: COLOR.ink, p: COLOR.power, s: COLOR.powerShade, n: T.outline, g: COLOR.gold, o: COLOR.orange };
  rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      const color = paint[row[i]!];
      if (!color) continue;
      g.fillStyle = color;
      g.fillRect(Math.round(p.x) + (facing > 0 ? x + i : W - 1 - x - i), Math.round(p.y) + y + j, 1, 1);
    }
  });
}

const PACK = [
  '..nnn..',
  '.nwwpn.',
  'nwpppsn',
  'nwppssn',
  'nnnnnnn',
  'nwpppsn',
  'nwppssn',
  'nppsssn',
  '.nssnn.',
  '.nnnn..'];
const ROLL = ['.nnnn.', 'nwwppn', 'npppsn', 'nnnnnn', 'nwwppn', 'npppsn', 'nnnnnn', 'nwpssn', '.nnnn.'];
const CANOPY = [
  '........nnnnnnnn........',
  '.....nnnwwwwwwwwnnn.....',
  '...nnwwwppppppppwwwnn...',
  '..nwwppppppppppppppwwn..',
  '.nwppppsppppppppspppppn.',
  'nwppppssppppppppsspppppn',
  'nppnnnnssnnnnnnssnnnnppn',
  'nnn...nnn......nnn...nnn'];
const WING_UP = [
  '.nnn......',
  'nwwwnn....',
  'nwpwwwnn..',
  '.nppppwwn.',
  'nwpppppwwn',
  '.nnppppppn',
  '...nsppsn.',
  '....nnnn..'];
const WING_DOWN = [
  '....nnnn..',
  '..nnwppsn.',
  '.nwwppppsn',
  'nwppppppn.',
  'nwppspnn..',
  'nwpsnn....',
  'npnn......',
  'nn........'];

function flame(g: CanvasRenderingContext2D, x: number, y: number, long: number, calm: boolean, beat: number): void {
  for (let i = 0; i < long; i++) {
    const at = i / long, wide = at < 0.45 ? 3 : at < 0.8 ? 2 : 1, off = calm ? 0 : Math.round((noise(beat, i) - 0.5) * at * 3);
    g.fillStyle = T.outline;
    g.fillRect(x - 1 + off, y + i, wide + 2, 1);
    g.fillStyle = at < 0.3 ? COLOR.ink : at < 0.65 ? COLOR.gold : COLOR.orange;
    g.fillRect(x + off, y + i, wide, 1);
  }
}

/** Four corners around where a blink would end. */
function drawTarget(g: CanvasRenderingContext2D, x: number, y: number): void {
  for (const [color, out] of [[T.outline, 1], [COLOR.power, 0]] as const) {
    g.fillStyle = color;
    for (const [cx, sx] of [[x - 1, 1], [x + W, -1]] as const) for (const [cy, sy] of [[y - 1, 1], [y + H, -1]] as const) {
      g.fillRect(Math.min(cx, cx + sx * 2) - out, cy - out, 3 + out * 2, 1 + out * 2);
      g.fillRect(cx - out, Math.min(cy, cy + sy * 2) - out, 1 + out * 2, 3 + out * 2);
    }
  }
}

/** A round bubble, brighter at the top left. It breaks up into gaps when it is about to give in. */
function drawBubble(g: CanvasRenderingContext2D, p: Readonly<PlayerState>, view: View): void {
  const cx = Math.round(p.x) + W / 2, cy = Math.round(p.y) + H / 2 - 1, r = 14, spin = view.calm ? 0 : view.time * 0.8;
  for (let y = -r - 1; y <= r; y++) for (let x = -r - 1; x <= r; x++) {
    const away = Math.hypot(x + 0.5, y + 0.5);
    if (away > r + 0.6 || away < r - 3.4) continue;
    const turn = Math.atan2(y + 0.5, x + 0.5), shine = Math.cos(turn - spin * 2) > 0.8;
    if (away > r - 0.4) g.fillStyle = T.outline;
    else if (away > r - 1.5) g.fillStyle = shine ? COLOR.ink : COLOR.power;
    else if (bayer((cx + x) & 7, (cy + y) & 7) < 0.3) g.fillStyle = COLOR.power;
    else continue;
    g.fillRect(cx + x, cy + y, 1, 1);
  }
}

// ── Both layers ───────────────────────────────────────────────────────────

/** Behind the character: packs, wings, shadows. Call it right before the character is drawn. */
export function drawPowerBehind(g: CanvasRenderingContext2D, c: CharacterDef, w: World, view: View): void {
  const p = w.player;
  if (p.dead || p.finished || (!p.power && !p.dash && !p.safe)) return;
  const facing = p.sliding && !p.grounded && p.wall ? p.wall : p.facing, x = Math.round(p.x), y = Math.round(p.y);
  const beat = Math.floor(view.time * 24);

  if (p.dash) for (let i = 3; i > 0; i--) shadow(g, c, p, view, i === 1 ? COLOR.power : COLOR.powerShade, 0.95 - i * 0.22, -Math.sign(p.dash) * i * 9);
  if (p.power === SLOW && !view.calm) for (let i = 3; i > 0; i--) shadow(g, c, p, view, i === 1 ? COLOR.power : COLOR.powerShade, 0.75 - i * 0.18, -p.vx * 0.045 * i, -p.vy * 0.045 * i);

  if (p.power === JETPACK) {
    if (p.powerOn) {
      // lit from the start of the jump, but small until it is the jetpack that carries them
      const full = p.vy >= -POWER.rise - 1 && !p.leap, long = (full ? 8 : 4) + (view.calm ? 1 : Math.floor(noise(beat, 3) * (full ? 7 : 3))), at = facing > 0 ? x - 4 : x + W + 1;
      flame(g, at, y + 11, long, view.calm, beat);
    }
  }
  if (p.power === GLIDER) {
    if (isGliding(p)) {
      const sway = view.calm ? 0 : Math.round(Math.sin(view.time * 5)), top = y - 20;
      g.fillStyle = T.outline;
      for (const side of [-1, 1]) for (let i = 0; i < 14; i++) g.fillRect(x + W / 2 - 1 + Math.round(side * (10 - i * 0.55)) + Math.round(sway * (1 - i / 14)), top + 7 + i, 1, 1);
      sprite(g, { ...p, x: x + sway, y: top }, 1, CANOPY, -7, 0);
    }
  }
  if (p.power === DASH && !p.dash) {
    // it can hardly wait: lines behind the back, longer when moving
    const long = 3 + Math.min(4, Math.round(Math.abs(p.vx) / 40)), gap = backOf(c, p) + 2, back = facing > 0 ? x - gap : x + W + gap;
    for (const [i, row] of [3, 7, 11].entries()) {
      const n = Math.max(2, long - (view.calm ? i : Math.floor(noise(beat >> 1, i) * 3))), from = facing > 0 ? back - n : back;
      g.fillStyle = T.outline;
      g.fillRect(from - 1, y + row - 1, n + 2, 3);
      g.fillStyle = i === 1 ? COLOR.ink : COLOR.power;
      g.fillRect(from, y + row, n, 1);
    }
  }
  // whoever shines still needs a dark rim, or they get lost in front of a bright sky
  if (p.safe > 0) for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) shadow(g, c, p, view, T.outline, 1, dx, dy);
  if (p.power === SLOW && view.calm === false && Math.hypot(p.vx, p.vy) < 40) for (const side of [-1, 1]) {
    // standing still: a slow echo of them breathes in and out
    shadow(g, c, p, view, side > 0 ? COLOR.power : COLOR.powerShade, 0.5, side * (2.5 + 2 * Math.sin(view.time * 2.5)));
  }
  if (p.power === BLINK) {
    // not quite here: a shadow of them flickers a little ahead
    const off = view.calm ? 4 : 3 + Math.floor(noise(beat >> 1) * 4);
    shadow(g, c, p, view, COLOR.power, 0.55, facing * off);
    shadow(g, c, p, view, COLOR.powerShade, 0.4, -facing * off);
  }
}

/** In front of the character: bubble, shine, and how much is left. */
export function drawPowerFront(g: CanvasRenderingContext2D, c: CharacterDef, w: World, colliders: readonly Collider[], view: View): void {
  const p = w.player;
  if (p.dead || p.finished) return;
  if (p.safe > 0) {
    const star = p.power === STAR, on = view.calm || Math.floor(view.time * (p.safe < 0.35 ? 9 : 20)) % 2 === 0;
    // running out: from shining all the time to blinking between shining and normal
    shadow(g, c, p, view, star && on ? COLOR.ink : COLOR.power, view.calm ? 0.4 : on ? 0.7 : p.safe < 0.35 ? 0 : 0.5);
    if (star) drawRays(g, p, view, on);
  }
  const facing = p.sliding && !p.grounded && p.wall ? p.wall : p.facing;
  if (p.power === JETPACK) sprite(g, p, facing, PACK, -7, 2);
  if (p.power === GLIDER && !isGliding(p)) sprite(g, p, facing, ROLL, -6, 3);
  if (p.power === AIR_JUMP) {
    const up = p.grounded || view.calm || p.vy >= 0 || Math.floor(view.time * 14) % 2 === 0;
    sprite(g, p, facing, up ? WING_UP : WING_DOWN, -9, up ? 0 : 5);
  }
  if (isFrozen(p)) drawFlakes(g, p, view);
  if (p.power === SHIELD) drawBubble(g, p, view);
  if (p.power === BLINK && wantsJump(p) && canUse(w, colliders)) {
    const to = blinkTarget(p, colliders, p.facing);
    if (to !== null) drawTarget(g, Math.round(to), Math.round(p.y));
  }
  drawMeter(g, p, view);
}

function drawRays(g: CanvasRenderingContext2D, p: Readonly<PlayerState>, view: View, on: boolean): void {
  const cx = Math.round(p.x) + W / 2, cy = Math.round(p.y) + H / 2, turn = view.calm ? 0 : view.time * 4;
  for (let i = 0; i < 8; i++) {
    const a = turn + (i / 8) * Math.PI * 2, from = 13 + (i % 2) * 2, long = on ? 5 : 3;
    for (const [color, wide] of [[T.outline, 3], [i % 2 ? COLOR.power : COLOR.ink, 1]] as const) {
      g.fillStyle = color;
      for (let k = 0; k < long; k++) g.fillRect(Math.round(cx + Math.cos(a) * (from + k)) - (wide >> 1), Math.round(cy + Math.sin(a) * (from + k)) - (wide >> 1), wide, wide);
    }
  }
}

/** Snowflakes circle whoever stopped the world. */
function drawFlakes(g: CanvasRenderingContext2D, p: Readonly<PlayerState>, view: View): void {
  const cx = Math.round(p.x) + W / 2, cy = Math.round(p.y) + H / 2, turn = view.calm ? 0 : view.time * 1.6;
  for (let i = 0; i < 5; i++) {
    const a = turn + (i / 5) * Math.PI * 2, x = Math.round(cx + Math.cos(a) * 14), y = Math.round(cy + Math.sin(a) * 11), big = i % 2 === 0;
    for (const [color, out] of [[T.outline, 1], [big ? COLOR.ink : COLOR.power, 0]] as const) {
      g.fillStyle = color;
      const arm = big ? 2 : 1;
      g.fillRect(x - arm - out, y - out, arm * 2 + 1 + out * 2, 1 + out * 2);
      g.fillRect(x - out, y - arm - out, 1 + out * 2, arm * 2 + 1 + out * 2);
    }
  }
}

/** `color` over the shape of a collider, round ones included. */
function cover(g: CanvasRenderingContext2D, c: Collider, color: string, amount: number): void {
  if (!c.round) { ditherRect(g, c, color, amount); return; }
  const rx = c.w / 2, ry = c.h / 2, h = Math.round(c.h);
  for (let row = 0; row < h; row++) {
    const half = rx * Math.sqrt(Math.max(0, 1 - ((row + 0.5 - ry) / ry) ** 2));
    ditherRect(g, { x: c.x + rx - half, y: Math.round(c.y) + row, w: half * 2, h: 1 }, color, amount);
  }
}

/**
 * Over everything that stands still, call it after the pieces are drawn. What one
 * can stand on gets a little frost. What kills is under thick ice, in the color of
 * power-ups: it hurts nobody now. Just before it thaws, the ice gets thin.
 */
export function drawFrost(g: CanvasRenderingContext2D, w: World, view: View): void {
  if (!isFrozen(w.player)) return;
  const thin = isEnding(w.player) && (view.calm || Math.floor(view.time * 10) % 2 === 1);
  for (const rt of w.pieces) for (const c of rt.def.colliders(rt)) {
    const ice = c.kind === 'hazard';
    if (ice) cover(g, c, COLOR.power, thin ? 0.25 : 0.7);
    cover(g, c, COLOR.ink, thin ? 0.1 : 0.3);
    if (thin) continue;
    g.fillStyle = ice ? COLOR.ink : COLOR.power;
    const x = Math.round(c.x), y = Math.round(c.y), right = Math.round(c.x + c.w), bottom = Math.round(c.y + c.h);
    if (c.round) continue;
    for (let i = x; i < right; i += 2) if (noise(i, y) < 0.7) g.fillRect(i, y - 1, 1, 1); // rime on top
    for (let i = x + 1; i < right - 1; i += 5) g.fillRect(i, bottom, 1, 1 + Math.floor(noise(i, bottom) * 3)); // icicles
  }
}
