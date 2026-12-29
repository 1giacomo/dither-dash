import { leg, type Creature } from '../creature';
import { Frame, MAIN, SHADE } from '../frame';
import { COAT } from './coat';
import { eye, moodOf, slip, wave } from './kit';

/** A grain of corn under great pressure. Goes off in every jump, and sometimes just like that. */
const SEED = [
  '....aa....',
  '...aaaa...',
  '..aaaaaa..',
  '.aaaaaaaa.',
  '.aaaaaaaa.',
  'aaaaaaaaaa',
  'aaaaaaaaaa',
  'aaaaaaaaaa',
  'aaaaaaaaab',
  'baaaaaaabb',
  '.bllllllb.',
  '..llllll..',
];
const PUFFS = [[-3, -1, 4.2], [7, -2, 3.8], [2, -6, 4.8], [-2, 5, 3.8], [7, 4, 3.6], [3, 1, 5.4]] as const;

export const kernel: Creature = {
  id: 'kernel', name: 'Kernel', ...COAT.corn, offset: 78.2, back: 1, onWall: 2,
  dance: { tempo: 2.7, steps: ['hop', 'squash', 'hop', 'robot'] },
  legs: { walk: { stride: 12, stance: 6, lift: 2 }, run: { stride: 24, stance: 8, lift: 4 }, front: 6, stand: [1, 6] },
  build(f, pose) {
    const { move } = pose, air = move === 'jump' || move === 'fall', sliding = move === 'slide';
    leg(f, 2, 11, sliding ? { x: 7, lift: 0 } : pose.feet[0], ['eee'], 1, SHADE);
    leg(f, 6, 11, sliding ? { x: 7, lift: 4 } : pose.feet[1], ['eee'], 1, SHADE);
    // the pressure rises for four seconds
    const t = (pose.clock % 5.2), popped = air || move === 'win' || (move === 'idle' && pose.clock > 0 && pose.glitch > 0.1 && t > 4.2);
    const tension = move === 'idle' && pose.clock && !popped ? Math.max(0, t - 2.4) / 1.8 : 0, shake = tension ? Math.round(Math.sin(pose.clock * 44) * tension * (0.5 + pose.glitch)) : 0;
    const b = new Frame(), y = 1 - pose.bob + (pose.thud > 0.4 ? 1 : 0), mood = moodOf(pose, tension > 0.5 ? 'wide' : 'open'), look: [number, number] = [1, air ? pose.rise : 0];
    if (popped) {
      for (const [i, [px, py, r]] of PUFFS.entries()) b.disc(px + slip(pose, 520 + i, 2), y + 3 + py + 0.5 * wave(pose, 1.4, i * 0.3), r, 'w', i % 2 ? 'l' : 'w');
      // what is left of the shell
      b.stamp(['aa..', '.aaa', '..aa'], -4, y + 8); b.stamp(['..a', 'aaa', 'aa.'], 7, y + 8); b.stamp(['.aa', 'aa.'], 5, y - 5);
      b.stamp(['dd', 'd.'], 0, y - 3);
      eye(b, 1, y + 2, 3, 4, mood === 'wide' ? 'open' : mood, { look, pupil: [2, 3] }); eye(b, 6, y + 2, 3, 4, mood === 'wide' ? 'open' : mood, { look, pupil: [2, 3] });
      b.stamp(['nnn', '.n.'], 4, y + 7);
    } else {
      b.stamp(SEED, -0, y - 1);
      if (pose.stretch) b.stretch(y + 4, pose.stretch);
      const top = y + 4 - pose.stretch;
      b.stamp(['ww', 'w.'], 2, top - 2);
      eye(b, 1, top, 3, 4, mood, { look, pupil: [2, 2] }); eye(b, 6, top, 3, 4, mood, { look, pupil: [2, 2] });
      b.stamp(tension > 0.5 ? ['nnnn'] : ['.nn.'], 3, top + 5);
      if (tension > 0.7) b.stamp(['e..e', '.ee.'], 3, top - 2);
      b.lean(12, Math.min(2, pose.lean));
    }
    f.add(b, shake);
    if (pose.clock && move === 'run') for (let i = 0; i < 3; i++) f.stamp(['.w', 'ww'], -7 - i * 5 - (pose.distance % 5), 6 + ((i * 3 + Math.floor(pose.distance / 9)) % 6));
    f.set(4, 12, MAIN);
  },
  // pops one last time
  scatter: (x, y, a, b) => ({ wait: 0, vx: (x - 4) * 6 + (a - 0.5) * 20, vy: (y - 6) * 5 - 20 - b * 16, fall: 110 }),
};
