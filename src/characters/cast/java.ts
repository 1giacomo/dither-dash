import { leg, type Creature } from '../creature';
import { Frame, INK, SHADE } from '../frame';
import { COAT } from './coat';
import { eye, moodOf, now, slip, wave } from './kit';

/** A mug of coffee that has had a mug of coffee. Can't stop shaking. */
const MUG = [
  '.wwwwwwwww.',
  'weeeeeeeeew',
  'aewweewweea',
  'aaaaaaaaaaa',
  'aaaaaaaaaab',
  'aaaaaaaaaab',
  'aaaaaaaaaab',
  'aaaaaaaaabb',
  'aaaaaaaaabb',
  'baaaaaaabbc',
  '.bbbbbbbbc.',
];

export const java: Creature = {
  id: 'java', name: 'Java', ...COAT.mug, offset: 71.3, back: 1, onWall: 1,
  dance: { tempo: 2.9, steps: ['squash', 'shuffle', 'headbang', 'spin'] },
  legs: { walk: { stride: 12, stance: 6, lift: 2 }, run: { stride: 22, stance: 8, lift: 4 }, front: 7, stand: [1, 6] },
  build(f, pose) {
    const { move } = pose, air = move === 'jump' || move === 'fall', sliding = move === 'slide';
    // the shakes come in waves
    const shaky = pose.clock ? (now(pose, 3.7, 1.6) ? 1.4 : 0.5) * pose.glitch : 0, shake = Math.round(Math.sin(pose.clock * 47) * shaky);
    const y = 1 - pose.bob + (pose.thud > 0.4 ? 1 : 0), b = new Frame();
    leg(f, 2, 11, sliding ? { x: 7, lift: 0 } : pose.feet[0], ['eee'], 1, SHADE);
    leg(f, 7, 11, sliding ? { x: 7, lift: 4 } : pose.feet[1], ['eee'], 1, SHADE);
    // the handle is only loosely connected
    const hx = -1 - slip(pose, 501, 3) * (pose.glitch > 0.3 ? 1 : 0) - Math.max(0, pose.drag >> 1);
    b.path([[hx, y + 3], [hx - 4, y + 3], [hx - 4, y + 7], [hx, y + 8]], 2, 'b');
    b.stamp(MUG, -1, y);
    // sloshes, and some of it leaves
    const tip = Math.round(wave(pose, 1.3) + pose.speed);
    if (tip) b.stamp(['ww'], tip > 0 ? 7 : 1, y + 1);
    if (move === 'jump' || pose.thud > 0.3) for (let i = 0; i < 4; i++) f.stamp(['ee', 'ee'], i * 3 - pose.drag, y - 3 - ((i * 5) % 4));
    const mood = moodOf(pose, 'wide', 'wide'), look: [number, number] = [shake || 0.6, air ? pose.rise : 0];
    eye(b, 1, y + 4, 4, 4, mood, { look }); eye(b, 6, y + 4, 4, 4, mood, { look });
    b.stamp(move === 'win' ? ['nnnnn', '.www.'] : shake ? ['nwnwn'] : ['wnwnw'], 3, y + 9);
    b.stretch(y + 3, pose.stretch);
    b.lean(12, Math.min(2, pose.lean));
    f.add(b, shake);
    // steam
    if (pose.clock && !air) for (const i of [0, 1]) {
      const points = [0, 1, 2, 3, 4].map(k => [1 + i * 5 + Math.round(1.3 * wave(pose, 0.9, i * 0.4 - k * 0.22)) - Math.round(pose.drag * k * 0.4), y - 4 - pose.stretch - k * 2] as const);
      f.path(points.slice(0, 3 + ((Math.floor(pose.clock * 3) + i) % 3)), 2, 'w');
    }
    if (move === 'hurt') f.set(4, y - 1, INK);
  },
  // spilled
  scatter: (x, y, a, b) => ({ wait: y > 3 ? 0.08 : 0, vx: (x - 4) * (y > 3 ? 1.5 : 5), vy: y > 3 ? 0 : -30 - a * 20, fall: 150 + b * 30 }),
};
