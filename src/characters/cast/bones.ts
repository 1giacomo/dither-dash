import { CLEAR, INK, NIGHT, type Frame } from '../frame';
import type { Gait, Pose } from '../pose';
import { step, type Mood } from './kit';

/** What all skeletons are made of. The gaps between the bones go dark by themselves: that is the outline. */

/** An empty socket with a light in it. */
export function hollow(f: Frame, x: number, y: number, w: number, h: number, mood: Mood, look: [number, number] = [1, 0]): void {
  const mid = y + Math.floor(h / 2);
  if (mood === 'shut') { for (let i = 0; i < w; i++) f.set(x + i, mid, NIGHT); return; }
  if (mood === 'happy') { for (let i = 0; i < w; i++) f.set(x + i, i === 0 || i === w - 1 ? mid : mid - 1, NIGHT); return; }
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (!(w > 3 && h > 3 && (i === 0 || i === w - 1) && (j === 0 || j === h - 1))) f.set(x + i, y + j, NIGHT);
  if (mood === 'dead') return; // nobody home
  const pw = w > 3 && mood !== 'wide' ? 2 : 1, ph = h > 3 && mood !== 'wide' ? 2 : 1, px = x + Math.round(((w - pw) * (look[0] * 0.6 + 1)) / 2), py = y + Math.round(((h - ph) * (look[1] * 0.6 + 1)) / 2);
  for (let j = 0; j < ph; j++) for (let i = 0; i < pw; i++) f.set(px + i, py + j, INK);
}

/** Four thin legs with knees, the far ones first. hips: far back, far front, near back, near front. */
export function legBones(f: Frame, pose: Pose, hips: readonly number[], y: number, walk: Gait, run: Gait): void {
  const { move } = pose, air = move === 'jump' || move === 'fall', shifts = move === 'run' ? [0.1, 0.6, 0, 0.5] : [0.5, 0, 0, 0.5];
  hips.forEach((hip, i) => {
    const foot = step(pose, hip, shifts[i]!, walk, run);
    if (air) { foot.x += i % 2 ? 2 : -3; foot.lift = i % 2 ? 2 : 0; }
    if (move === 'skid') foot.x -= 2;
    const top = 13 - foot.lift, kx = Math.round((hip + foot.x) / 2) + (i % 2 ? 1 : -1), ky = Math.round((y + top) / 2);
    f.path([[hip, y], [kx, ky], [foot.x, top]], 1, 'a');
    f.stamp(['aa'], kx, ky);
    f.stamp(['aaa'], foot.x, top);
  });
}

/** Ribs hanging from a spine: every other column. top(x) is the spine, deep(i) how far down rib i goes. */
export function ribs(f: Frame, from: number, to: number, top: (x: number) => number, deep: (i: number) => number): void {
  for (let x = from; x <= to; x++) f.stamp(['a'], x, Math.round(top(x)));
  for (let x = from + 1, i = 0; x < to; x += 2, i++) for (let j = 0; j <= deep(i); j++) f.stamp(['a'], x + (j === Math.round(deep(i)) ? -1 : 0), Math.round(top(x)) + j);
}

/** Bones on a string, with air in between. */
export function beads(f: Frame, points: readonly (readonly [number, number])[], rows: readonly string[]): void {
  for (const [x, y] of points) {
    const px = Math.round(x), py = Math.round(y);
    // a dark gap around each of them
    for (let j = -1; j <= rows.length; j++) for (let i = -1; i <= rows[0]!.length; i++) if (f.get(px + i, py + j)) f.set(px + i, py + j, CLEAR);
    f.stamp(rows, px, py);
  }
}
