import { noise } from '../../design/glitch';
import { leg, type Creature } from '../creature';
import { CLEAR, Frame, MAIN, SHADE } from '../frame';
import { COAT } from './coat';
import { chain, eye, moodOf, now, wave } from './kit';

/** A raccoon. Steals out of habit, lately from its own picture. */
const HEAD = [
  '.aa......aa..',
  'aeea....aeea.',
  'aeeaaaaaaeea.',
  '.aaaaaeaaaaa.',
  'aaawwwewwwaaa',
  'aeeeeeaeeeeea',
  'eeeeeeaeeeeee',
  '.eeeewwweeee.',
  '..awwwwwwwa..',
  '....wwwww....',
];
const BODY = ['..aaaaaa..', '.aaaaaaaa.', 'aaaalllaaa', 'aaallllaaa', 'aaallllaaa', '.aaalllaa.', '..bbbbbb..'];

export const swipe: Creature = {
  id: 'swipe', name: 'Swipe', ...COAT.raccoon, offset: 68.9, back: 3, onWall: 3,
  dance: { tempo: 2.3, steps: ['moonwalk', 'twist', 'spin', 'shuffle'] },
  legs: { walk: { stride: 14, stance: 7, lift: 2 }, run: { stride: 28, stance: 9, lift: 4 }, front: 7, stand: [1, 6] },
  build(f, pose) {
    const { move } = pose, air = move === 'jump' || move === 'fall', sliding = move === 'slide', b = new Frame(), y = 6 - pose.bob + (pose.thud > 0.4 ? 1 : 0);
    // rings all the way
    const tail = chain(-1, y + 4, 7, 1.8, i => (move === 'run' ? 0 : 0.5) - pose.rise * 0.9 + i * 0.16 + 0.22 * wave(pose, 0.5 + Math.max(0, pose.speed), -i * 0.1));
    for (const [i, [x, ty]] of tail.entries()) if (i) f.disc(x, ty, [0, 1.6, 2.2, 2.6, 2.7, 2.6, 2.2, 1.4][i]!, i % 2 ? 'a' : 'e');
    leg(f, 2, 11, sliding ? { x: 8, lift: 0 } : pose.feet[0], ['eee', 'eee'], 1, SHADE);
    leg(f, 5, 11, sliding ? { x: 8, lift: 5 } : pose.feet[1], ['eee', 'eee'], 1, SHADE);
    b.stamp(BODY, -1, y);
    const hy = y - 10 - pose.stretch + (move === 'run' ? 1 : 0), hx = -2 + (move === 'run' ? 1 : 0);
    b.stamp(HEAD, hx, hy);
    // looks left, looks right
    const shifty = move === 'idle' ? (now(pose, 2.6, 0.7) ? -1 : now(pose, 2.6, 1.3) ? 1 : 0.4) : 1;
    for (const x of [hx + 2, hx + 8]) eye(b, x, hy + 4, 3, 3, moodOf(pose, 'open'), { look: [shifty, air ? pose.rise : 0], pupil: [1, 2] });
    b.stamp(['nn'], hx + 6, hy + 7);
    b.stamp(move === 'win' ? ['nnnn', '.nn.'] : ['.nnn'], hx + 5, hy + 9);

    // takes a piece out of one place and carries it to another
    const beat = Math.floor(pose.clock * 1.4), size = Math.round(2 + pose.glitch * 4), at = noise(beat, 440), phase = (pose.clock * 1.4) % 1;
    const loot = new Frame();
    if (pose.clock && pose.glitch > 0.1 && move !== 'hurt') {
      const px = -2 + Math.floor(at * (12 - size)), py = hy + (noise(beat, 441) < 0.5 ? 0 : 10) + Math.floor(noise(beat, 442) * 3);
      const tx = air || move === 'run' ? -10 - Math.round(phase * 5) : -8, ty = hy + 1 - Math.round(Math.sin(phase * Math.PI) * 4);
      for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
        const v = b.get(px + i, py + j);
        if (v) { loot.set(tx + i, ty + j, v); b.set(px + i, py + j, (i + j) % 2 && phase < 0.15 ? MAIN : CLEAR); }
      }
      loot.outline(99);
    }
    f.add(b);
    f.add(loot);
    // busy little hands
    const rub = Math.floor(pose.clock * 8) % 2;
    if (sliding || air || move === 'win') { f.path([[6, y + 2], [9, y - 2]], 2, 'e'); f.path([[1, y + 2], [-3, y - 1]], 2, 'e'); } else { f.stamp(['eee', 'eee'], 3 + rub, y + 2); f.stamp(['ee', 'ee'], 6 - rub, y + 3); }
  },
  // gone, together with the evidence
  scatter: (x, y, a) => ({ wait: Math.max(0, 12 - x) * 0.008, vx: 60, vy: (5 - y) * 1.6, fall: a * 6 }),
};
