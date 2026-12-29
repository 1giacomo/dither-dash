import { leg, type Creature } from '../creature';
import { Frame, INK, SHADE } from '../frame';
import { COAT } from './coat';
import { eye, mod, moodOf, now, slip } from './kit';

/** A toaster. Something pops up all the time, and it's never what you were doing. */
const BOX = [
  '..aaaaaaaaaaa..',
  '.aeeeeeaeeeeea.',
  'aaaaaaaaaaaaaaa',
  'awwaaaaaaaaaaaa',
  'awaaaaaaaaaaaab',
  'aaaaaaaaaaaaaab',
  'aaaaaaaaaaaaaab',
  'aaaaaaaaaaaaabb',
  'baaaaaaaaaaabbb',
  'eeeeeeeeeeeeeee',
];
const SLICE = ['.eeee.', 'elllle', 'ellwle', 'elwlle', 'elllle', 'elllle'];

export const toast: Creature = {
  id: 'toast', name: 'Toast', ...COAT.toaster, offset: 87.6, back: 4, onWall: 4,
  dance: { tempo: 2.3, steps: ['cheer', 'robot', 'hop', 'step'] },
  legs: { walk: { stride: 14, stance: 7, lift: 1 }, run: { stride: 26, stance: 8, lift: 3 }, front: 9, stand: [0, 8] },
  build(f, pose) {
    const { move } = pose, sliding = move === 'slide', y = 2 - pose.bob + (pose.thud > 0.4 ? 1 : 0);
    // down, down, down, ping
    const t = mod(pose.clock, 3), high = move === 'win' ? 6 : move === 'jump' ? 5 + Math.round(pose.rise * -3) : move === 'fall' ? 7 : move === 'idle' && pose.clock && t > 2.1 ? Math.round(Math.sin(((t - 2.1) / 0.9) * Math.PI) * (4 + pose.glitch * 6)) : pose.stretch;
    for (const i of [0, 1]) {
      // the second slice comes back in the wrong place
      const lost = i && pose.glitch > 0.3 && high > 5 ? slip(pose, 551, 8) - 2 : 0;
      f.stamp(SLICE, -1 + i * 6 + lost, y - 2 - Math.max(0, high - i * 2));
    }
    leg(f, 1, y + 9, sliding ? { x: 8, lift: 0 } : pose.feet[0], ['eee'], 1, SHADE);
    leg(f, 9, y + 9, sliding ? { x: 8, lift: 4 } : pose.feet[1], ['eee'], 1, SHADE);
    const b = new Frame();
    b.stamp(BOX, -3, y);
    // the lever knows first
    const lever = high > 2 ? 3 : 6;
    b.stamp(['ee', 'ee'], -5, y + lever);
    const mood = moodOf(pose, high > 3 ? 'wide' : 'open', 'wide'), look: [number, number] = [1, high > 3 ? -1 : 0];
    eye(b, 1, y + 4, 4, 4, mood, { look, pupil: [2, 2], lid: 'c' }); eye(b, 7, y + 4, 4, 4, mood, { look, pupil: [2, 2], lid: 'c' });
    if (high > 3) b.stamp(['nn', 'nn'], 5, y + 7); else b.stamp(['nnn'], 5, y + 8);
    b.slip(y + 3, y + 5, slip(pose, 552, 3));
    f.add(b);
    // and once more, because you didn't click it away
    if (pose.clock && pose.glitch > 0.3 && move === 'idle' && now(pose, 3, 0.7)) f.ghost(b, -7, -4, 0.2);
    if (move === 'run' && pose.clock) for (let i = 0; i < 4; i++) f.set(-6 - ((i * 7 + pose.distance) % 13), 3 + ((i * 5) % 8), i % 2 ? INK : SHADE);
  },
  // everything out at once
  scatter: (x, y, a, b) => ({ wait: y < 2 ? 0 : 0.1, vx: (x - 4) * 3 + (a - 0.5) * 10, vy: y < 2 ? -70 : -14 - b * 10, fall: 140 }),
};
