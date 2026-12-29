import type { Creature } from '../creature';
import { Frame, INK } from '../frame';
import type { Gait } from '../pose';
import { COAT } from './coat';
import { eye, layer, moodOf, now, slip, step, wave } from './kit';

/** A balloon dog. Squeaks with every step. The air inside goes wherever it likes. */
const WALK: Gait = { stride: 14, stance: 7, lift: 1 }, RUN: Gait = { stride: 28, stance: 9, lift: 3 };

export const pop: Creature = {
  id: 'pop', name: 'Pop', ...COAT.balloonDog, offset: 151.6, back: 0,
  dance: { tempo: 2.4, steps: ['twist', 'squash', 'headbang', 'float'] },
  legs: { walk: WALK, run: RUN, front: 7, stand: [0, 6] },
  build(out, pose) {
    const { move } = pose, sliding = move === 'slide', f = new Frame(), air = move === 'jump' || move === 'fall', y = 6 - pose.bob + (pose.thud > 0.4 ? 1 : 0);
    // one bulge travels through the whole dog, and everything else gets thinner
    const air1 = (i: number): number => (pose.clock ? pose.glitch * (1.5 * Math.max(0, wave(pose, 0.55, -i * 0.115)) ** 3 - 0.25) : 0) + (pose.thud > 0.4 ? 0.4 : 0);
    const sausage = (i: number, x0: number, y0: number, x1: number, y1: number, r: number, tone = 'a', under = 'c'): void => {
      const part = new Frame(), size = r + air1(i), steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
      for (let s = 0; s <= steps; s++) part.disc(x0 + ((x1 - x0) * s) / steps, y0 + ((y1 - y0) * s) / steps, size, tone, under);
      if (tone === 'a') part.stamp(['w'], Math.round(Math.min(x0, x1) - size / 2), Math.round(Math.min(y0, y1) - size / 2));
      layer(f, part);
    };
    const legs = [-6, 3, -4, 5].map((hip, i) => {
      const foot = step(pose, hip, (move === 'run' ? [0.1, 0.6, 0, 0.5] : [0.5, 0, 0, 0.5])[i]!, WALK, RUN);
      if (air) { foot.x += i % 2 ? 2 : -2; foot.lift = i % 2 ? 2 : 0; }
      if (move === 'skid') foot.x -= 2;
      return [hip, foot] as const;
    });
    const limb = (i: number): void => { const [hip, foot] = legs[i]!; sausage(2 + i, hip + 1, y + 3, foot.x + 1, 12 - foot.lift, 1.45, i < 2 ? 'e' : 'a', i < 2 ? 'e' : 'c'); };
    const wag = 0.5 * wave(pose, move === 'win' ? 5 : 2.4);
    sausage(0, -7, y - 1, -9 + wag * 3, y - 6 - pose.rise * -2, 1.3);
    f.stamp(['aa', 'aa'], Math.round(-9 + wag * 3), Math.round(y - 9 + pose.rise * 2));
    limb(0); limb(1);
    sausage(1, -5, y + 0.5, 3, y + 0.5, 2.3);
    limb(2); limb(3);
    const hx = slip(pose, 821, 3), hy = y - 7 - pose.stretch + (air ? Math.round(pose.rise * 2) : 0);
    sausage(6, 3, y - 1, 3 + hx, hy + 2, 1.6);
    const back = Math.max(0, pose.speed) * 3 + pose.drag * 0.4;
    sausage(7, 1 + hx, hy - 2, -1 + hx - back, hy - 7 + Math.abs(back) * 0.5, 1.4, 'a', 'c');
    sausage(8, 4 + hx, hy - 2, 3.5 + hx - back, hy - 8 + Math.abs(back) * 0.5, 1.4);
    sausage(9, 3 + hx, hy, 8 + hx, hy + 0.5, 2.9);
    const mood = moodOf(pose, 'open'), look: [number, number] = [move === 'idle' && now(pose, 4.7, 1.2) ? -1 : 1, air ? pose.rise : 0];
    eye(f, 2 + hx, hy - 2, 3, 3, mood, { look, pupil: [2, 2] }); eye(f, 6 + hx, hy - 2, 3, 3, mood, { look, pupil: [2, 2] });
    f.stamp(['nn'], 9 + hx, hy + 1);
    if (move === 'win' || now(pose, 3.1, 0.35)) f.stamp(['nnn'], 5 + hx, hy + 2);
    if (move === 'hurt') f.set(9, 2, INK);
    out.add(sliding ? f.ontoWall() : f);
  },
  cheer: age => ({ up: age < 0.9 ? Math.round(Math.abs(Math.sin((age / 0.45) * Math.PI)) * 6) : 0, facing: 1, stretch: 0 }),
  // guess
  scatter: (x, y, a, b) => ({ wait: 0, vx: (x - 3) * 9 + (a - 0.5) * 20, vy: (y - 5) * 9 + (b - 0.5) * 20, fall: 40 }),
};
