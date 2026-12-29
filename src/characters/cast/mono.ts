import { leg, type Creature } from '../creature';
import { Frame, MAIN, SHADE } from '../frame';
import { COAT } from './coat';
import { eye, mod, moodOf, now, slip, wave } from './kit';

/** A panda that sees everything in black and white. Which is which changes. */
const HEAD = [
  '.ee.......ee.',
  'eeee.....eeee',
  'eeaaaaaaaaaee',
  '.aaaaaaaaaaa.',
  'aaaaaaaaaaaaa',
  'aaeeeaaaeeeaa',
  'aeeeeaaaeeeea',
  'aeeeeaaaeeeea',
  'aeeeaaaaaeeea',
  '.aaaaaaaaaaa.',
  '...aaaaaaa...',
];
const BODY = [
  '..eeeeeeeee..',
  '.eeeeeeeeeee.',
  'eeeaaaaaaaeee',
  'eeaaaaaaaaaee',
  'eeaaaaaaaaaee',
  '.aaaaaaaaaaa.',
  '..aaaaaaaaa..',
];

export const mono: Creature = {
  id: 'mono', name: 'Mono', ...COAT.panda, offset: 16.8, back: 3, onWall: 3,
  dance: { tempo: 1.8, steps: ['negative', 'squash', 'groove', 'headstand'] },
  legs: { walk: { stride: 14, stance: 7, lift: 1 }, run: { stride: 24, stance: 8, lift: 2 }, front: 6, stand: [0, 6] },
  build(f, pose) {
    const { move } = pose, air = move === 'jump' || move === 'fall', sliding = move === 'slide', sitting = move === 'idle' || move === 'win' || move === 'hurt';
    const y = 5 - pose.bob + (sitting ? 1 : 0) + (pose.thud > 0.4 ? 1 : 0), b = new Frame();
    if (sitting) { b.stamp(BODY, -2, y); b.stamp(['eee.....eee', 'eee.....eee'], -1, 12); } else {
      leg(f, 2, 11, sliding ? { x: 9, lift: 0 } : pose.feet[0], ['eeee', 'eeee'], 1, SHADE);
      leg(f, 6, 11, sliding ? { x: 9, lift: 5 } : pose.feet[1], ['eeee', 'eeee'], 1, SHADE);
      b.stamp(BODY, -2, y);
      if (air || sliding) b.path([[8, y + 2], [11, y - 1 - Math.round(pose.rise * 2)]], 3, 'e');
    }
    // sighs, and looks at the other side of the matter
    const nod = move === 'idle' && now(pose, 5, 1.8) ? 1 : 0, hy = y - 10 - pose.stretch + nod + (move === 'run' ? 1 : 0);
    b.stamp(HEAD, -2, hy);
    const look: [number, number] = [move === 'idle' && now(pose, 5, 1.8) ? -1 : 1, air ? pose.rise : 1];
    for (const x of [0, 6]) eye(b, x, hy + 6, 3, 3, moodOf(pose, 'half'), { look, pupil: [2, 2], lid: 'e' });
    b.stamp(['.nn', 'nnnn', '.nn'], 3, hy + 8 - 1);
    b.lean(12, Math.min(2, pose.lean) + (move === 'walk' ? (pose.feet[0].lift ? 1 : -1) : 0));

    // the other way round: a band runs over it, sometimes the whole picture
    if (pose.clock) {
      const all = now(pose, 3.1, 0.22 * pose.glitch), at = mod(Math.floor(pose.clock * 16), 40) - 8, tall = Math.round(pose.glitch * 7);
      const swapped = new Frame();
      b.each((x, yy, v) => swapped.set(x, yy, (all || (yy >= at && yy < at + tall)) && (v === MAIN || v === SHADE) ? (v === MAIN ? SHADE : MAIN) : v));
      swapped.slip(at, at + tall - 1, Math.round(wave(pose, 0.7) * pose.glitch * 2) + slip(pose, 250, 3));
      f.add(swapped);
    } else f.add(b);
  },
  // too heavy for this
  cheer: age => ({ up: age < 0.6 ? Math.round(Math.abs(Math.sin(age * 10.5)) * 3) : 0, facing: 1, stretch: 0 }),
  // black goes left, white goes right
  scatter: (x, y, a, b) => ({ wait: 0.02, vx: (y < 2 && y > -6) === (x % 13 > 4) ? 30 + a * 8 : -30 - a * 8, vy: -10 - b * 6, fall: 40 }),
};
