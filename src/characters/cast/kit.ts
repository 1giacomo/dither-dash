import { noise } from '../../design/glitch';
import { leg } from '../creature';
import { Frame, INK, MAIN, NIGHT, SHADE, toneAt } from '../frame';
import { footAt, type Foot, type Gait, type Pose } from '../pose';

const TAU = Math.PI * 2;
export const wave = (pose: Pose, perSecond: number, shift = 0): number => Math.sin((pose.clock * perSecond + shift) * TAU);
/** True for `length` seconds in every `period`. Never in calm mode. */
export const now = (pose: Pose, period: number, length: number, shift = 0): boolean =>
  pose.clock > 0 && (pose.clock + shift) % period < length;
/** Mostly 0. Now and then a part jumps out of place by up to `most` pixels: more often and further with more glitch. */
export function slip(pose: Pose, seed: number, most: number): number {
  const beat = Math.floor(pose.clock * 11);
  if (!pose.clock || noise(beat, seed) > pose.glitch * 0.34) return 0;
  const by = Math.round((noise(beat, seed + 9) - 0.5) * 2 * most * (0.5 + pose.glitch));
  return by || 1;
}

export type Mood = 'open' | 'wide' | 'half' | 'angry' | 'shut' | 'happy' | 'dead';
export interface EyeOptions {
  /** -1 … 1: where the pupil sits. */
  look?: [number, number];
  /** Pupil size. */
  pupil?: [number, number];
  /** Tone of the lid. */
  lid?: string;
  /** Which side the nose is on, for frowning. */
  nose?: 1 | -1;
}
/** Something worth looking at (see ../idle.ts): -1 … 1 each. null = everybody looks wherever they like. */
export const gaze: { at: [number, number] | null } = { at: null };
/** One big readable eye. */
export function eye(f: Frame, x: number, y: number, w: number, h: number, mood: Mood, o: EyeOptions = {}): void {
  if (gaze.at) o = { ...o, look: gaze.at };
  const mid = y + Math.floor(h / 2);
  if (mood === 'shut') { for (let i = 0; i < w; i++) f.set(x + i, mid, NIGHT); return; }
  if (mood === 'happy') {
    for (let i = 0; i < w; i++) f.set(x + i, i === 0 || i === w - 1 ? mid : mid - 1, NIGHT);
    return;
  }
  if (mood === 'dead') {
    for (let i = 0; i < 3; i++) { f.set(x + i, mid - 1 + i, NIGHT); f.set(x + 2 - i, mid - 1 + i, NIGHT); }
    return;
  }
  const round = w > 3 && h > 3;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    if (round && (i === 0 || i === w - 1) && (j === 0 || j === h - 1)) continue;
    f.set(x + i, y + j, INK);
  }
  const [pw, ph] = mood === 'wide' ? [1, 1] : o.pupil ?? [w - 1 > 2 ? 2 : w - 1, Math.min(2, h)], [lx, ly] = mood === 'wide' ? (o.look ?? [0, 0]).map(v => v * 0.4) as [number, number] : o.look ?? [1, 0];
  const px = x + Math.round(((w - pw) * (lx + 1)) / 2), py = y + Math.round(((h - ph) * (ly + 1)) / 2);
  for (let j = 0; j < ph; j++) for (let i = 0; i < pw; i++) f.set(px + i, py + j, NIGHT);
  const lid = o.lid ?? 'e';
  if (mood === 'half') for (let j = 0; j < (h > 3 && w > 3 && (o.pupil?.[1] ?? 2) > 1 ? 2 : 1); j++) for (let i = 0; i < w; i++) f.set(x + i, y + j, toneAt(lid, x + i, y + j));
  if (mood === 'angry') for (let i = 0; i < w; i++) {
    // the brow comes down towards the nose
    const depth = Math.ceil(((o.nose ?? 1) > 0 ? i + 1 : w - i) * (h / 2 / w));
    for (let j = -1; j < depth; j++) f.set(x + i, y + j, j === depth - 1 ? NIGHT : toneAt(lid, x + i, y + j));
  }
}

/** Where a leg's foot is: stepping with the ground when walking or running, else straight under the hip. */
export function step(pose: Pose, hip: number, shift: number, walk: Gait, run: Gait): Foot {
  if (pose.move !== 'walk' && pose.move !== 'run') return { x: hip, lift: 0 };
  const gait = pose.move === 'walk' ? walk : run;
  return footAt(pose.distance + Math.round(shift * gait.stride), gait, hip + Math.floor(gait.stance / 2));
}

/** A chain of points for tails. angle(i): 0 = straight back, positive = up. */
export function chain(x: number, y: number, count: number, length: number, angle: (i: number) => number): [number, number][] {
  const points: [number, number][] = [[x, y]];
  for (let i = 0; i < count; i++) {
    const a = angle(i);
    points.push([x -= Math.cos(a) * length, y -= Math.sin(a) * length]);
  }
  return points;
}
/** Triangle hop: 0 on the ground, `height` in the middle. */
export const arc = (t: number, height: number): number => (t <= 0 || t >= 1 ? 0 : Math.round(Math.sin(t * Math.PI) * height));

export const mod = (a: number, n: number): number => ((a % n) + n) % n;

/** The face most of them make. */
export function moodOf(pose: Pose, calm: Mood = 'open', air: Mood = 'wide'): Mood {
  if (pose.move === 'hurt') return 'dead';
  if (pose.move === 'win') return 'happy';
  if (pose.blink) return 'shut';
  return pose.move === 'jump' || pose.move === 'fall' || pose.move === 'slide' ? air : calm;
}

/** Four legs, the far ones first. hips: far back, far front, near back, near front. */
export function fourLegs(f: Frame, pose: Pose, hips: readonly number[], y: number, walk: Gait, run: Gait, sole: readonly string[], far: readonly string[], ankle = 1): void {
  const { move } = pose, air = move === 'jump' || move === 'fall';
  const shifts = move === 'run' ? [0.1, 0.6, 0, 0.5] : [0.5, 0, 0, 0.5];
  hips.forEach((hip, i) => {
    const foot = step(pose, hip, shifts[i]!, walk, run);
    if (air) { foot.x += i % 2 ? 2 : -2; foot.lift = i % 2 ? 2 : 0; }
    if (move === 'skid') foot.x -= 2;
    leg(f, hip + ankle, y, foot, i < 2 ? far : sole, ankle, i < 2 ? SHADE : MAIN);
  });
}

/** Lay a picture on top of another one, with a dark line where it covers something. */
export function layer(f: Frame, other: Frame, dx = 0, dy = 0): void {
  const edged = new Frame();
  edged.add(other, dx, dy);
  edged.outline(99);
  edged.each((x, y, value) => { if (value !== NIGHT || other.get(x - dx, y - dy) || f.get(x, y)) f.set(x, y, value); });
}
