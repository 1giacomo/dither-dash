import { leg, type Creature } from '../creature';
import { Frame, MAIN, SHADE } from '../frame';
import type { Gait, Pose } from '../pose';
import { COAT } from './coat';
import { eye, mod, moodOf, step, wave } from './kit';

/** A sloth. Everybody else moves sixty times a second. Four is plenty. */
const HEAD = [
  '...aaaaaaa...',
  '.aaaaaaaaaaa.',
  'aaawwwwwwwaaa',
  'aawwwwwwwwwaa',
  'awwwwwwwwwwwa',
  'awwwwwwwwwwwa',
  'awwwwwwwwwwwa',
  'aawwwwwwwwwaa',
  '.aaawwwwwaaa.',
  '...aaaaaaa...',
];
const BODY = ['..aaaaaaaa.', '.aaaaaaaaaa', 'aaaaaaaaaaa', 'aaaaaaaaaaa', 'baaaaaaaaab', '.cbbbbbbbc.'];
const WALK: Gait = { stride: 12, stance: 6, lift: 1 }, RUN: Gait = { stride: 24, stance: 8, lift: 2 };

export const hang: Creature = {
  id: 'hang', name: 'Hang', ...COAT.sloth, offset: 54.4, back: 2, onWall: 2,
  dance: { tempo: 0.9, steps: ['sway', 'limbo', 'cheer'] },
  legs: { walk: WALK, run: RUN, front: 6, stand: [1, 6] },
  build(out, live) {
    // the picture stays where it was until the next one is ready
    const slow = live.clock > 0 && live.glitch > 0.05, far = 6 + Math.round(live.glitch * 8), behind = slow && live.move !== 'idle' ? mod(live.distance, far) : 0;
    const pose: Pose = slow ? { ...live, clock: Math.floor(live.clock * 4) / 4 + 0.01, distance: live.distance - behind, bob: 0 } : live;
    const { move } = pose, air = move === 'jump' || move === 'fall', sliding = move === 'slide', f = new Frame(), y = 7;
    const back = sliding ? { x: 7, lift: 0 } : step(pose, 1, 0.5, WALK, RUN), front = sliding ? { x: 7, lift: 3 } : step(pose, 5, 0, WALK, RUN);
    leg(f, 2, 11, back, ['eee', 'wnw'], 1, SHADE);
    leg(f, 6, 11, front, ['aaa', 'wnw'], 1, MAIN);
    f.stamp(BODY, -1, y);
    // arms for hanging from things. There is nothing here
    const waving = move === 'idle' && pose.clock % 7 > 4.4, up = air || waving || move === 'win';
    const arm = (sx: number, tx: number, ty: number, letter: string): void => { const bow = (sx + tx) / 2 + (tx < sx ? -2 : 2), mid = (y + ty) / 2 + 1; if (letter === 'a') f.path([[sx, y], [bow, mid - 1], [tx, ty]], 4, 'n'); f.path([[sx + 1, y + 1], [bow + 1, mid], [tx + 1, ty]], 2, letter); f.stamp(['wnw'], tx, ty + (ty < y ? -1 : 2)); };
    if (sliding) { arm(6, 9, -4, 'a'); arm(5, 9, 2, 'd'); } else {
      arm(0, up ? -5 : -3, up ? -5 + Math.round(wave(pose, 1) * 2) : 11, 'd');
      arm(6, move === 'win' ? 10 : 7, move === 'win' ? -5 : move === 'walk' || move === 'run' ? 11 - front.lift : 11, 'a');
    }
    const sleepy = move === 'idle' && pose.clock % 7 < 3.2, hx = -2 + (move === 'run' ? 1 : 0), hy = -3 + (sleepy ? 1 : 0);
    f.stamp(HEAD, hx, hy);
    for (const x of [hx + 1, hx + 8]) { f.stamp(['eeee', 'eeee', 'eee.'], x, hy + 4); eye(f, x + (x > hx + 4 ? 0 : 1), hy + 3, 3, 3, sleepy && move === 'idle' ? 'shut' : moodOf({ ...pose, blink: false }, 'half', 'half'), { look: [1, 0], pupil: [1, 2], lid: 'e' }); }
    f.stamp(['nn'], hx + 5, hy + 5);
    f.stamp(['n...n', '.nnn.'], hx + 4, hy + 7);
    out.add(f, -behind);
  },
  // hears about it half a second later
  cheer: age => ({ up: age > 0.5 && age < 0.8 ? 3 : 0, facing: 1, stretch: 0 }),
  // will get round to it
  scatter: (x, y, a, b) => ({ wait: 0.16 + Math.floor(a * 4) * 0.09, vx: (x - 4) * 1.6, vy: 0, fall: 130 + b * 40 - y * 2, stay: 0.2 }),
};
