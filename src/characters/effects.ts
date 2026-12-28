import { HEIGHT, PLAYER_H, PLAYER_W } from '../core/constants';
import type { View } from '../core/types';
import { bayer } from '../design/dither';
import { noise } from '../design/glitch';
import { COLOR } from '../design/palette';
import { T } from '../design/theme';
import { frameOf, type Cheer, type Creature, type Shard } from './creature';
import { INK, MAIN, NIGHT, SHADE } from './frame';
import { GLITCH, type Pose } from './pose';

/** Seconds until nothing is left of a character that died. */
export const DEATH_TIME = 0.7;
/** Seconds the celebration takes. Afterwards the character stands there, happy. */
export const WIN_TIME = 0.9;

/** At first the picture tears, as glitches do in this game. */
const TEAR_TIME = 0.07;
const SPARKS = 12;

const still = (c: Creature, move: Pose['move'], over: Partial<Pose> = {}): Pose => ({
  move, feet: [{ x: c.legs.stand[0], lift: 0 }, { x: c.legs.stand[1], lift: 0 }],
  bob: 0, stretch: 0, lean: 0, drag: 0, lift: 0, blink: false, dust: 0, clock: 0, distance: 0, speed: 0, rise: 0, thud: 0, leap: 0, glitch: 0, age: 0, ...over,
});

const burst = (x: number, y: number, a: number, b: number): Shard => {
  const angle = Math.atan2(y - 6, x - 4.5) + (a - 0.5) * 0.9, speed = 5 + b * 16;
  return { wait: 0, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 14, fall: 70 };
};

/**
 * The character breaks into pixels that fly apart and thin out in the dither
 * pattern. (x, y) is where the collision box was, age is seconds since then.
 * Calm: the pixels thin out where they are.
 */
export function drawDeathOf(g: CanvasRenderingContext2D, c: Creature, x: number, y: number, age: number, view: View, glitch = GLITCH): void {
  if (age < 0 || age >= DEATH_TIME) return;
  const left = Math.round(x), top = Math.min(Math.round(y), HEIGHT - PLAYER_H); // fell out: burst at the edge
  const t = age / DEATH_TIME, tearing = !view.calm && age < TEAR_TIME;
  // the dark rim flies along: it is what shows in front of a bright sky
  const paints: Record<number, string> = { [MAIN]: c.color, [SHADE]: c.shade, [INK]: COLOR.ink, [NIGHT]: T.outline };
  const stay = (dx: number, dy: number): number => c.scatter?.(dx, dy, 0.5, 0.5).stay ?? 0;
  frameOf(c, still(c, 'hurt', { age, glitch: view.calm ? 0 : glitch })).each((dx, dy, value) => {
    // the same threshold as every other dither, so it thins out evenly
    if (bayer(dx & 7, dy & 7) < (t - 0.15 - stay(dx, dy)) / (0.85 - stay(dx, dy))) return;
    let px = left + dx, py = top + dy, size = 1;
    if (tearing) {
      // strips jump sideways for a moment before everything bursts
      px += Math.round((noise((dy + 40) >> 1, Math.floor(age * 40)) - 0.5) * 10);
    } else if (!view.calm) {
      const a = noise(dx + 40, dy + 40), b = noise(dy + 90, dx + 90);
      const shard = (c.scatter ?? burst)(dx, dy, a, b);
      const fly = Math.max(0, age - TEAR_TIME - shard.wait), slow = 1 - Math.exp(-fly * 5);
      px += Math.round(shard.vx * slow);
      py += Math.round(shard.vy * slow + shard.fall * fly * fly);
      size = b > 0.8 && t < 0.6 ? 2 : 1;
    }
    g.fillStyle = tearing && value !== NIGHT ? COLOR.ink : paints[value]!;
    g.fillRect(px, py, size, size);
  });
}

/** One jump with a spin in it, then a small hop. How far up, and which way it looks. */
function hop(age: number): Cheer {
  if (age < 0.1) return { up: 0, facing: 1, stretch: -2 };
  if (age < 0.52) {
    const t = (age - 0.1) / 0.42;
    return { up: Math.round(Math.sin(t * Math.PI) * 14), facing: Math.floor(t * 6) % 2 ? -1 : 1, stretch: t < 0.8 ? 1 : 0 };
  }
  if (age < 0.6) return { up: 0, facing: 1, stretch: -1 };
  if (age < 0.8) return { up: Math.round(Math.sin(((age - 0.6) / 0.2) * Math.PI) * 4), facing: 1, stretch: 0 };
  return { up: 0, facing: 1, stretch: 0 };
}

/** A jump for joy inside a ring of sparks. Calm: happy face and resting sparks. */
export function drawWinOf(g: CanvasRenderingContext2D, c: Creature, x: number, y: number, age: number, view: View, glitch = GLITCH): void {
  const left = Math.round(x), top = Math.round(y), cx = left + PLAYER_W / 2, cy = top + 2;
  const { up, facing, stretch } = view.calm ? { up: 0, facing: 1 as const, stretch: 0 } : (c.cheer ?? hop)(age);
  // sparks fly outwards behind the character, a third of them in its own colour
  const burst = view.calm ? 0.45 : (age - 0.16) / (WIN_TIME - 0.16);
  if (burst > 0 && burst < 1) {
    const reach = 10 + 16 * (1 - (1 - burst) ** 3);
    for (let i = 0; i < SPARKS; i++) {
      if (noise(i, 5) < burst * 1.4 - 0.4) continue;
      const angle = (i / SPARKS) * Math.PI * 2 + 0.26, far = reach * (i % 2 ? 1 : 0.7);
      const sx = Math.round(cx + Math.cos(angle) * far), sy = Math.round(cy + Math.sin(angle) * far * 0.9);
      const star = i % 2 && burst < 0.6, size = burst < 0.4 ? 2 : 1;
      // first the rim, then the spark
      for (const rim of [1, 0]) {
        g.fillStyle = rim ? T.outline : [COLOR.gold, c.color, COLOR.ink][i % 3]!;
        if (star) {
          g.fillRect(sx - 1 - rim, sy, 3 + 2 * rim, 1);
          g.fillRect(sx, sy - 1 - rim, 1, 3 + 2 * rim);
          if (rim) g.fillRect(sx - 1, sy - 1, 3, 3);
        } else {
          g.fillRect(sx - rim, sy, size + 2 * rim, size);
          g.fillRect(sx, sy - rim, size, size + 2 * rim);
        }
      }
    }
  }
  const pose = still(c, 'win', { stretch, age, glitch: view.calm ? 0 : glitch, clock: view.calm ? 0 : age, lift: up > 6 ? -1 : up > 0 ? 1 : 0 });
  if (up > 1) pose.feet = [{ x: c.legs.stand[0] - 2, lift: 1 }, { x: c.legs.stand[1] + 2, lift: 2 }];
  frameOf(c, pose).paint(g, left, top - up, facing, c);
}
