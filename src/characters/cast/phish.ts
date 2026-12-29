import type { Creature } from '../creature';
import { Frame, INK, NIGHT } from '../frame';
import { hollow } from './bones';
import { COAT } from './coat';
import { moodOf, now, slip, wave } from './kit';

/** Fish bones with a light on a hook. Looks trustworthy. Has something for you, just click here. */
const SKULL = [
  '...aaaaa..',
  '.aaaaaaaa.',
  'aaaaaaaaaa',
  'aaaaaaaaaa',
  'aaaaaaaaaa',
  'aaaaaaaaaa',
  'aaaaa.w.w.',
  'aaaaaa....',
  '.aaaaaaaa.',
  '...aaaaa..',
];
const FIN = ['aa...', '.aa..', '.aaa.', '..aaa', '.aaa.', '.aa..', 'aa...'];

export const phish: Creature = {
  id: 'phish', name: 'Phish', ...COAT.fishbone, offset: 136.7, back: 1, onWall: 1,
  dance: { tempo: 2.0, steps: ['wave', 'headstand', 'cheer', 'shuffle'] },
  legs: { walk: { stride: 12, stance: 6, lift: 2 }, run: { stride: 22, stance: 8, lift: 4 }, front: 5, stand: [-3, 4] },
  build(f, pose) {
    const { move } = pose, air = move === 'jump' || move === 'fall', sliding = move === 'slide', y = 5 - pose.bob - pose.stretch + (pose.thud > 0.4 ? 2 : 0);
    // swims, wherever it is
    const fast = 0.7 + Math.abs(pose.speed) * 1.2, bend = (x: number): number => Math.round(Math.max(0, 2 - x) * 0.14 * wave(pose, fast, x * 0.05) * 1.4 + Math.max(0, 2 - x) * pose.rise * 0.35);
    for (let x = 2; x > -14; x--) f.stamp(['a'], x, y + bend(x));
    for (let i = 0; i < 5; i++) {
      const x = -1 - i * 2 - (i > 2 ? 1 : 0) + slip(pose, 750 + i, 2), deep = [4, 4, 3, 2, 1][i]!, mid = y + bend(x);
      for (let j = -deep; j <= deep; j++) f.stamp(['a'], x - (Math.abs(j) > 2 ? 1 : 0), mid + j);
    }
    f.stamp(FIN, -17 + slip(pose, 756, 3), y - 3 + bend(-14));
    // two of the bones do the walking
    const [back, front] = sliding ? [{ x: 7, lift: 0 }, { x: 7, lift: 4 }] : pose.feet;
    f.path([[-2, y + 3], [back.x, 13 - back.lift]], 1, 'a'); f.stamp(['aa'], back.x, 13 - back.lift);
    f.path([[4, y + 4], [front.x, 13 - front.lift]], 1, 'a'); f.stamp(['aa'], front.x, 13 - front.lift);
    const b = new Frame(), hy = y - 5;
    b.stamp(SKULL, 0, hy);
    const mood = moodOf(pose, 'open'), look: [number, number] = [now(pose, 4.8, 1.5) ? -1 : 1, air ? pose.rise : 0];
    hollow(b, 1, hy + 2, 4, 4, mood, look); hollow(b, 6, hy + 2, 3, 3, mood, look);
    f.add(b);
    // the offer
    const dangle = Math.round(wave(pose, 0.6) * 1.4 - pose.drag * 0.5), bx = 9 + dangle, by = hy - 6 + Math.round(Math.abs(wave(pose, 0.6)));
    f.path([[4, hy], [3, hy - 5], [5, hy - 8], [bx, hy - 8], [bx, by]], 1, 'e');
    const lit = !now(pose, 1.6, 0.3 * pose.glitch);
    f.stamp(lit ? ['.w.', 'www', '.w.'] : ['.e.', 'eee', '.e.'], bx - 1, by);
    if (lit && move === 'win') for (const [dx, dy] of [[-3, 1], [3, 1], [0, -2], [0, 4]] as const) f.set(bx + dx, by + dy, INK);
    if (move === 'hurt') f.set(bx, by + 1, NIGHT);
  },
  // the light goes out last
  scatter: (x, y, a, b) => ({ wait: y < -3 ? 0.3 : 0, vx: (x + 4) * 3, vy: (y - 5) * 4 - 10 * a, fall: 80 + b * 20 }),
};
