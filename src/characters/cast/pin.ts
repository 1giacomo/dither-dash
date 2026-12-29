import { noise } from '../../design/glitch';
import { leg, type Creature } from '../creature';
import { Frame, INK, SHADE } from '../frame';
import { COAT } from './coat';
import { eye, moodOf, now, slip, wave } from './kit';

/** A cactus. Please don't enter it anywhere. */
const TRUNK = [
  '..aaaaa..',
  '.aabaaba.',
  'aabaabaab',
  'aabaabaab',
  'aabaabaab',
  'aabaabaab',
  'aabaabaab',
  'aabaabaab',
  'aabaabaab',
  'aabaabaab',
  'aabaabaab',
  'babaabaab',
  'bbbaabbbb',
  '.bbbbbbb.',
];

export const pin: Creature = {
  id: 'pin', name: 'Pin', ...COAT.cactus, offset: 108.8, back: 2, onWall: 2,
  dance: { tempo: 1.9, steps: ['twist', 'cheer', 'moonwalk', 'shuffle'] },
  legs: { walk: { stride: 12, stance: 6, lift: 1 }, run: { stride: 22, stance: 7, lift: 3 }, front: 6, stand: [1, 5] },
  build(f, pose) {
    const { move } = pose, air = move === 'jump' || move === 'fall', sliding = move === 'slide', y = -2 - pose.bob + (pose.thud > 0.4 ? 2 : 0);
    leg(f, 2, 11, sliding ? { x: 7, lift: 0 } : pose.feet[0], ['eee'], 1, SHADE);
    leg(f, 6, 11, sliding ? { x: 7, lift: 4 } : pose.feet[1], ['eee'], 1, SHADE);
    const b = new Frame(), hands = move === 'win' || air || sliding ? 1 : 0;
    // the arms keep changing places when nobody counts
    const swap = pose.glitch > 0.1 && now(pose, 3.8, 1.3) ? 1 : 0, back = 4 + (swap ? 3 : 0), front = 6 - (swap ? 4 : 0), wag = Math.round(wave(pose, 0.7));
    b.path([[0, y + back + 3], [-4, y + back + 3], [-4, y + back - 1 - hands * 3 + wag]], 3, 'b');
    b.path([[7, y + front + 3], [9, y + front + 3], [9, y + front - hands * 5 - wag]], 3, 'a');
    b.stamp(TRUNK, 0, y);
    b.stretch(y + 8, pose.stretch);
    // a flower. It is very proud of that
    const fy = y - 3 - pose.stretch, nod = Math.round(pose.drag * -0.6);
    b.stamp(['w.w.w', '.wew.', '..w..'], 2 + nod, fy);
    const top = y + 4 - pose.stretch, mood = moodOf(pose, now(pose, 6, 1.8) ? 'half' : 'open'), look: [number, number] = [move === 'idle' && now(pose, 4.1, 1) ? -1 : 1, air ? pose.rise : 0];
    eye(b, 1, top, 3, 4, mood, { look, pupil: [2, 2], lid: 'c' }); eye(b, 5, top, 3, 4, mood, { look, pupil: [2, 2], lid: 'c' });
    b.stamp(move === 'win' ? ['n.n', '.n.'] : ['nnn'], 3, top + 5);
    // the number it stands for changes, four digits at a time
    const beat = Math.floor(pose.clock * 2.2);
    for (let i = 0; i < 4; i++) if (!pose.clock || noise(beat, 620 + i) > 0.3 * pose.glitch) b.stamp(['w'], 1 + i * 2, top + 7);
    b.slip(top + 5, top + 8, slip(pose, 625, 4));
    b.lean(12, Math.min(2, pose.lean));
    f.add(b);
    // spines. They shoot out when it is startled
    const out = pose.thud > 0.2 ? 3 : 0;
    for (const [sx, sy, dx] of [[-6, back, -1], [-6, back + 4, -1], [-1, 1, -1], [-1, 10, -1], [2, -1, 0], [8, -1, 0]] as const) {
      f.set(sx + dx * out, y + sy - (dx ? 0 : out), INK); if (out) f.set(sx + dx * (out + 1), y + sy - (dx ? 0 : out + 1), INK);
    }
  },
  // spines in all directions
  scatter: (x, y, a, b) => ({ wait: 0, vx: Math.sign(x - 4 || 1) * (20 + a * 50), vy: (y - 5) * 3 - 10, fall: 20 + b * 50 }),
};
