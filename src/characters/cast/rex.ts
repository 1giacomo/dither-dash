import { leg, type Creature } from '../creature';
import { CLEAR, Frame, MAIN, SHADE } from '../frame';
import { COAT } from './coat';
import { eye, moodOf, now, slip, wave } from './kit';

/** A dinosaur from a much older version. Still runs, at half the resolution. */
const HEAD = [
  '..aaaaaaaa..',
  '.aaaaaaaaaa.',
  'aaaaaaaaaaaa',
  'aaaaaaaaaaaa',
  'aaaaaaaaaaaa',
  'aaaaaaaaaaaa',
  'aaaaaawwwwww',
  'aaaaaawwwwww',
  'aaaaaaaaaa..',
  '.eeaaaaaaa..',
];

/** Bigger pixels: every block takes the value it has most of. Blocks stand on the ground. */
function coarse(f: Frame, size: number): Frame {
  if (size < 2) return f;
  const out = new Frame();
  for (let by = 14 - size * Math.ceil(31 / size); by < 26; by += size) for (let bx = -size * Math.ceil(30 / size); bx < 30; bx += size) {
    const seen = [0, 0, 0, 0, 0];
    for (let y = by; y < by + size; y++) for (let x = bx; x < bx + size; x++) seen[f.get(x, y)]!++;
    if (seen[CLEAR]! > size * size / 2) continue;
    const value = [1, 2, 3, 4].reduce((a, v) => (seen[v]! > seen[a]! ? v : a), 1);
    for (let y = by; y < by + size; y++) for (let x = bx; x < bx + size; x++) out.set(x, y, value);
  }
  return out;
}

export const rex: Creature = {
  id: 'rex', name: 'Rex', ...COAT.dinosaur, offset: 38.1, back: 1, onWall: 3,
  dance: { tempo: 2.2, steps: ['stomp', 'groove', 'headbang', 'robot'] },
  legs: { walk: { stride: 16, stance: 8, lift: 2 }, run: { stride: 32, stance: 10, lift: 4 }, front: 7, stand: [-1, 5] },
  build(out, pose) {
    const { move } = pose, air = move === 'jump' || move === 'fall', sliding = move === 'slide', f = new Frame();
    const y = -pose.bob + (pose.thud > 0.4 ? 2 : 0), wag = Math.round(wave(pose, 0.6 + pose.speed) * 2 + pose.rise * 4);
    f.path([[-2, y + 6], [-7, y + 8 - Math.round(wag / 2)], [-12, y + 6 - wag]], 3, 'b');
    f.path([[-2, y + 5], [-6, y + 6]], 5, 'a');
    leg(f, 0, 9, sliding ? { x: 7, lift: 0 } : pose.feet[0], ['eeee', 'eeee'], 1, SHADE);
    leg(f, 1, 9, sliding ? { x: 7, lift: 0 } : pose.feet[0], ['eeee', 'eeee'], 2, SHADE);
    f.disc(1.5, y + 6, 5, 'a', 'b');
    leg(f, 4, 9, sliding ? { x: 7, lift: 5 } : pose.feet[1], ['aaaa', 'aaaa'], 1, MAIN);
    leg(f, 5, 9, sliding ? { x: 7, lift: 5 } : pose.feet[1], ['aaaa', 'aaaa'], 2, MAIN);
    // bites, on principle
    const bite = move === 'idle' && now(pose, 4, 0.9) && Math.floor(pose.clock * 8) % 2 === 0, hx = move === 'run' ? 2 : 0, hy = y - 9 - pose.stretch + (move === 'run' ? 3 : 0);
    f.path([[1, y + 2], [hx + 1, hy + 6]], 6, 'a');
    f.stamp(HEAD, hx, hy);
    if (bite || air || move === 'win') f.stamp(['nnnnnn', 'nnnnnn'], hx + 6, hy + 7);
    // arms that never got an update
    f.path([[5, y + 3], [7, y + 5 + (pose.clock && Math.floor(pose.clock * 6) % 2 ? 1 : 0)]], 2, 'e');

    const size = pose.glitch < 0.1 ? 2 : now(pose, 2.9, 0.4) ? 4 : now(pose, 2.9, 0.7) ? 3 : now(pose, 4.7, 0.3, 2) ? 1 : 2;
    const old = coarse(f, size);
    const off = slip(pose, 340, 2) * 2;
    old.slip(-17, hy + 9, off);
    out.add(old);
    // the eye was replaced once, and doesn't match
    eye(out, hx + 3 + off, hy + 1, 4, 4, moodOf(pose, 'angry', 'open'), { look: [1, air ? pose.rise : 0], pupil: [2, 2], nose: 1, lid: 'a' });
  },
  // the pixels get bigger and bigger, then there are none
  scatter: (x, y) => ({ wait: ((((x + 40) >> 2) + ((y + 40) >> 2) * 3) % 4) * 0.07, vx: (((x + 40) >> 2) - 10) * 5, vy: 0, fall: 90, stay: 0.1 }),
};
