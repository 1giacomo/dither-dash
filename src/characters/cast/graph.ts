import { noise } from '../../design/glitch';
import type { Creature } from '../creature';
import { Frame, INK, MAIN, SHADE } from '../frame';
import type { Gait } from '../pose';
import { COAT } from './coat';
import { eye, fourLegs, mod, moodOf, now, slip, wave } from './kit';

/** The great bear, on foot. The sky stays where it is while the bear walks past in front of it. */
const WALK: Gait = { stride: 16, stance: 8, lift: 1 }, RUN: Gait = { stride: 28, stance: 9, lift: 3 };
/** Its stars, and who is connected to whom. In theory. */
const STARS = [[-10, 4], [-6, 1], [-1, 2], [3, -1], [5, -5], [8, 2], [3, 6], [-3, 7], [-8, 8]] as const;
const LINES = [[0, 1], [1, 2], [2, 3], [3, 4], [3, 5], [2, 6], [6, 7], [7, 8], [8, 0], [7, 1]] as const;

export const graph: Creature = {
  id: 'graph', name: 'Graph', ...COAT.sky, offset: 172.8, back: 4,
  dance: { tempo: 1.2, steps: ['float', 'groove', 'wave', 'cheer'] },
  legs: { walk: WALK, run: RUN, front: 8, stand: [0, 6] },
  build(out, pose) {
    const { move } = pose, sliding = move === 'slide', f = new Frame(), air = move === 'jump' || move === 'fall', y = -pose.bob + (pose.thud > 0.4 ? 1 : 0), hy = y - pose.stretch + (air ? Math.round(pose.rise) : 0);
    fourLegs(f, pose, [-9, 1, -6, 4], 8 + y, WALK, RUN, ['aaaa', 'aaaa'], ['aaa', 'aaa'], 1);
    for (const [x, r] of [[-8, 9], [2, 9], [-5, 9], [5, 9]] as const) f.path([[x, r + y], [x, 11]], 3, 'a');
    f.disc(-7, 5 + y, 4.6, 'a'); f.disc(-2, 4.5 + y, 5, 'a'); f.disc(3, 4 + y, 4.4, 'a');
    f.disc(5.5, hy, 4.6, 'a'); f.stamp(['aaaaa', 'aaaaaa', 'aaaaaa', 'aaaaa'], 7, hy);
    f.disc(2, hy - 4.5, 1.9, 'a'); f.disc(8, hy - 4.5, 1.7, 'a');
    // a hole in the shape of a bear, with the night behind it
    const beat = Math.floor(pose.clock * 2), away = Math.round(pose.distance * 0.75);
    f.each((x, row, v) => {
      if (v !== MAIN) return;
      const star = noise(x + away + 400, row + 60);
      if (star > 0.965 && noise(x + away, beat + row) > 0.15) f.set(x, row, star > 0.985 ? INK : SHADE);
    });
    // a wish, every now and then
    const t = mod(pose.clock, 3.9) / 0.6;
    if (pose.clock && t < 1) for (let k = 0; k < 5; k++) { const x = Math.round(-14 + t * 28 - k), row = Math.round(-3 + t * 11 - k * 0.4) + y; if (f.get(x, row)) f.set(x, row, k < 2 ? INK : SHADE); }
    // lines from star to star. Some lead to the wrong one
    const wrong = Math.floor(pose.clock * 2.3), at = (i: number): [number, number] => {
      const [x, row] = STARS[i]!;
      return [x + slip(pose, 921 + i, 2), row + (i === 4 || i === 5 ? hy : y) + Math.round(0.5 * wave(pose, 0.3, i * 0.3))];
    };
    for (const [i, [a, z]] of LINES.entries()) {
      const to = pose.clock && noise(wrong, 931 + i) < pose.glitch * 0.3 ? Math.floor(noise(wrong, 945 + i) * STARS.length) : z;
      f.line(...at(a), ...at(to), SHADE);
    }
    for (let i = 0; i < STARS.length; i++) { const [x, row] = at(i); f.stamp(noise(beat, 960 + i) < 0.25 && pose.clock ? ['.w.', 'www', '.w.'] : ['ww', 'ww'], x - (noise(beat, 960 + i) < 0.25 && pose.clock ? 1 : 0), row - 1); }
    const mood = moodOf(pose, 'open'), look: [number, number] = [move === 'idle' && now(pose, 5.7, 2) ? -1 : 1, air ? pose.rise : move === 'idle' && now(pose, 5.7, 2) ? -1 : 0];
    if (mood === 'open' || mood === 'wide') { eye(f, 3, hy - 2, 3, 3, mood, { look, pupil: [2, 2] }); eye(f, 7, hy - 2, 3, 3, mood, { look, pupil: [2, 2] }); }
    else for (const x of [3, 7]) f.stamp(mood === 'happy' ? ['.w.', 'w.w'] : mood === 'dead' ? ['w.w', '.w.', 'w.w'] : ['www'], x, hy - 1);
    f.stamp(['nn', 'nn'], 11, hy);
    out.add(sliding ? f.ontoWall() : f);
  },
  // the stars go back up, the bear doesn't
  scatter: (x, y, a, b) => (((x + 40) * 7 + (y + 40) * 3) % 5 < 2 ? { wait: a * 0.1, vx: (x - 2) * 2, vy: -50 - b * 30, fall: -20, stay: 0.2 } : { wait: 0, vx: (x - 2) * 3, vy: 0, fall: 60 + a * 30 }),
};
