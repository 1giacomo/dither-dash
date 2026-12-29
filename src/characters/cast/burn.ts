import { noise } from '../../design/glitch';
import { leg, type Creature } from '../creature';
import { Frame, SHADE } from '../frame';
import { COAT } from './coat';
import { eye, moodOf, now, wave } from './kit';

/** A campfire that calls itself a firewall. Afraid of drizzle. */
export const burn: Creature = {
  id: 'burn', name: 'Burn', ...COAT.fire, offset: 96.1, back: 3, onWall: 3,
  dance: { tempo: 2.4, steps: ['wave', 'hop', 'limbo', 'stomp'] },
  legs: { walk: { stride: 12, stance: 6, lift: 1 }, run: { stride: 24, stance: 8, lift: 3 }, front: 7, stand: [0, 6] },
  build(f, pose) {
    const { move } = pose, air = move === 'jump' || move === 'fall', sliding = move === 'slide', y = 10 - pose.bob, b = new Frame();
    leg(f, 1, 12, sliding ? { x: 8, lift: 0 } : pose.feet[0], ['eeee'], 1, SHADE);
    leg(f, 7, 12, sliding ? { x: 8, lift: 4 } : pose.feet[1], ['eeee'], 1, SHADE);
    // burns at eight pictures a second. The top is allowed to be late
    const beat = Math.floor(pose.clock * 8), scared = pose.glitch > 0.1 && move === 'idle' && now(pose, 5.3, 1.1);
    const tall = (scared ? 9 : 17) + pose.stretch * 2 - Math.round(pose.rise * 4) - (pose.thud > 0.4 ? 6 : 0) + (move === 'win' ? 2 : 0);
    const bend = (row: number): number => -pose.drag * (row / 17) ** 1.4 * 2.6 + (pose.clock ? 1.7 * wave({ ...pose, clock: beat / 8 }, 0.8, -row * 0.07) * (row / 12) : 0);
    for (let row = 0; row < tall; row++) {
      // round at the bottom, three tongues at the top
      const u = row / tall, half = 6.8 * Math.sin(Math.min(1, u * 1.7 + 0.42) * Math.PI * 0.5) * (1 - Math.max(0, u - 0.35) ** 1.3 * 1.55);
      const mid = 4.5 + bend(row);
      for (let x = Math.round(mid - half); x <= Math.round(mid + half); x++) {
        const lick = u > 0.55 && noise(x + 40, beat) < (u - 0.5) * 0.9;
        if (!lick) b.stamp([u < 0.12 ? 'b' : 'a'], x, y - row);
      }
      const core = half * 0.62 - u * 3;
      if (core > 0) for (let x = Math.round(mid - core); x <= Math.round(mid + core); x++) b.stamp([u > 0.38 ? 'l' : 'w'], x, y - row);
    }
    // sparks that have left already
    if (pose.clock) for (let i = 0; i < Math.round(pose.glitch * 5); i++) {
      const u = (pose.clock * 0.8 + i * 0.21) % 1, x = Math.round(4.5 + bend(17) + (noise(i, Math.floor(pose.clock * 0.8 + i * 0.21)) - 0.7) * 12), py = Math.round(y - tall + 2 - u * 7);
      f.stamp([i % 2 ? 'a' : 'w'], x, py);
    }
    const mood = moodOf(pose, scared ? 'wide' : 'angry', 'open'), ey = y - 6 + (scared ? 1 : 0), ex = Math.round(bend(5));
    eye(b, ex, ey, 4, 4, mood, { look: [1, scared ? -1 : air ? pose.rise : 0], pupil: [2, 2], nose: 1, lid: 'a' }); eye(b, ex + 6, ey, 4, 4, mood, { look: [1, scared ? -1 : air ? pose.rise : 0], pupil: [2, 2], nose: -1, lid: 'a' });
    b.stamp(scared ? ['nwnw'] : ['nnn'], ex + 4 - (scared ? 1 : 0), ey + 5);
    f.add(b);
    // what it stands on, and eats
    f.stamp(['.eeeeeeeeeeeee', 'eeleeeeeeleeee'], -3, y + 1);
    f.stamp(['ee', 'we', 'ee'], -4, y); f.stamp(['ee', 'ew', 'ee'], 10, y);
  },
  // goes out
  scatter: (x, y, a, b) => ({ wait: a * 0.1, vx: (x - 4) * -0.8 + (b - 0.5) * 14, vy: -34 - a * 26, fall: y > 9 ? 160 : -10 }),
};
