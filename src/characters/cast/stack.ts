import { leg, type Creature } from '../creature';
import { Frame, SHADE } from '../frame';
import { COAT } from './coat';
import { eye, now, slip, wave } from './kit';

/** Three small things that travel as one. They have never agreed on the order. */
const SHAPES = [
  ['.aaaaaaaaaa.', 'aaaaaaaaaaaa', 'aaaaaaaaaaaa', 'aaaaaaaaaaaa', 'baaaaaaaaaab', '.cbbbbbbbbc.'], // the one who carries
  ['..dddddd..', '.dddddddd.', 'dddddddddd', 'dddddddddd', 'edddddddde', '.eeeeeeee.'], // the one with the eye
  ['a......a', 'aa....aa', '.aaaaaa.', 'aaaaaaaa', 'aaaaaaaa', '.baaaab.'], // the one with ideas
] as const;

export const stack: Creature = {
  id: 'stack', name: 'Stack', ...COAT.trio, offset: 11.2, back: 2, onWall: 3,
  dance: { tempo: 2.0, steps: ['shuffle', 'hop', 'twist', 'cheer'] },
  legs: { walk: { stride: 14, stance: 7, lift: 2 }, run: { stride: 26, stance: 8, lift: 3 }, front: 7, stand: [1, 6] },
  build(f, pose) {
    const { move } = pose, hurt = move === 'hurt', win = move === 'win';
    leg(f, 3, 11, pose.feet[0], ['eee'], 1, SHADE);
    leg(f, 6, 11, pose.feet[1], ['aaa'], 1, SHADE);
    // the two on top change places when nobody looks
    const order = pose.glitch > 0.2 && now(pose, 3.4, 0.4 + pose.glitch) ? [0, 2, 1] : [0, 1, 2];
    for (const [i, who] of order.entries()) {
      const b = new Frame(), rows = SHAPES[who]!, wide = rows[0].length;
      const gap = Math.round(i * (pose.rise > 0 ? pose.rise * 3 : 0) - i * pose.thud * 1.4), hop = win ? Math.round(Math.abs(wave(pose, 1.4, i * 0.17)) * i * 2) : 0;
      const x = 5 - wide / 2 - Math.round(i * pose.speed * (0.6 + pose.glitch * 2.4)) + (pose.clock ? Math.round(wave(pose, 0.45, i * 0.2) * i * pose.glitch) : 0) + (i ? slip(pose, 70 + who, 5) : 0) + (move === 'slide' ? i : 0);
      const y = 6 - i * 6 - gap - hop - (i ? pose.stretch : 0);
      b.stamp(rows, x, y);
      if (who === 0) for (const ex of [x + 3, x + 7]) eye(b, ex, y + 1, 3, 3, hurt ? 'dead' : win ? 'happy' : pose.blink ? 'shut' : 'angry', { pupil: [1, 2], nose: ex === x + 3 ? 1 : -1 });
      if (who === 1) {
        const look: [number, number] = [now(pose, 2.7, 1.1) ? -1 : 1, pose.rise];
        eye(b, x + 3, y, 5, 5, hurt ? 'dead' : win ? 'happy' : now(pose, 3.9, 0.12) ? 'shut' : 'open', { look, lid: 'e' });
      }
      if (who === 2) {
        for (const ex of [x + 1, x + 5]) eye(b, ex, y + 2, 2, 3, hurt || win ? 'happy' : now(pose, 2.3, 0.1) ? 'shut' : 'open', { look: [1, move === 'fall' ? 1 : 0], pupil: [1, 2] });
        b.stamp(['nn'], x + 3 + (move === 'run' ? 1 : 0), y + 5);
      }
      b.outline(99);
      f.add(b, 0, -pose.bob);
    }
  },
  // for once, everybody goes their own way
  scatter: (_x, y, a, b) => ({ wait: y < -1 ? 0 : y < 6 ? 0.08 : 0.2, vx: (y < -1 ? -34 : y < 6 ? 34 : 0) + (a - 0.5) * 6, vy: -22 + b * 5, fall: 80 }),
};
