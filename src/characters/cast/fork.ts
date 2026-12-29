import { noise } from '../../design/glitch';
import type { Creature } from '../creature';
import { Frame } from '../frame';
import type { Gait } from '../pose';
import { COAT } from './coat';
import { chain, eye, fourLegs, moodOf, now, slip, wave } from './kit';

/** A solemn moose. Its antlers keep branching, and nobody ever merges them. */
const BODY = [
  '..aaaaaa....',
  'aaaaaaaaaaa.',
  'aaaaaaaaaaaa',
  'aaaaaaaaaaaa',
  'baaaaaaaaaab',
  '.cbbbbbbbbc.',
];
const HEAD = [
  '.aaaaa...',
  'aaaaaaa..',
  'aaaaaaaa.',
  'aaaaaaaaa',
  '.aaaaaaaa',
  '..baaaaaa',
  '....llnll',
  '....llll.',
];
const WALK: Gait = { stride: 20, stance: 10, lift: 2 }, RUN: Gait = { stride: 34, stance: 10, lift: 4 };

export const fork: Creature = {
  id: 'fork', name: 'Fork', ...COAT.moose, offset: 22.9, back: 5,
  dance: { tempo: 1.5, steps: ['stomp', 'headbang', 'step', 'sway'] },
  legs: { walk: WALK, run: RUN, front: 8, stand: [0, 6] },
  build(out, pose) {
    const { move } = pose, sliding = move === 'slide', f = new Frame(), air = move === 'jump' || move === 'fall';
    const up = pose.bob - (pose.thud > 0.4 ? 2 : 0), y = 3 - up;
    fourLegs(f, pose, [-7, 2, -5, 4], y + 4, WALK, RUN, ['aa', 'nn'], ['ee', 'nn'], 0);
    f.path(chain(-8, y + 1, 2, 1.3, () => -0.6 + 0.5 * wave(pose, 0.7)), 2, 'e');
    f.stamp(BODY, -8, y);
    const nod = move === 'idle' && now(pose, 6, 2.2) ? 2 : move === 'run' ? 2 : 0, hx = 4, hy = y - 6 - pose.stretch + nod;
    f.path([[2, y], [5, hy + 4]], 5, 'b');

    // a new branch every moment, until the whole thing is too heavy and starts again
    const age = pose.clock ? (pose.clock * 0.55) % 4 : 1.6, grown = 0.9 + Math.min(1, age / 2.6) * (0.3 + pose.glitch * 0.7), falling = age > 3.6 && pose.glitch > 0.1 ? Math.round((age - 3.6) * 30) : 0;
    const seed = pose.clock ? Math.floor((pose.clock * 0.55) / 4) : 0;
    const branch = (x: number, by: number, angle: number, long: number, left: number, id: number): void => {
      const reach = long * Math.min(1, grown), tx = x + Math.cos(angle) * reach, ty = by - Math.sin(angle) * reach;
      f.path([[x, by], [tx, ty]], left > 1 ? 2 : 1, left > 1 ? 'l' : 'w');
      if (left <= 0 || grown < 1 - left * 0.12) return;
      const wide = 0.45 + noise(seed, id) * 0.35;
      branch(tx, ty, angle + wide, long * 0.72, left - 1, id * 2);
      branch(tx, ty, angle - wide, long * 0.72, left - 1, id * 2 + 1);
    };
    const deep = age > 1.8 && pose.glitch > 0.1 ? 3 : 2, hung = -falling;
    branch(hx + 1 - falling, hy + 1 - hung, 2.2, 5, deep, 1);
    branch(hx + 5 + slip(pose, 280, 2), hy + 1, 1.2, 4.2, deep, 5);

    f.stamp(HEAD, hx, hy);
    f.path([[hx, hy + 2], [hx - 3, hy + 2 + (move === 'fall' ? -2 : 1)]], 2, 'c');
    for (const x of [hx + 1, hx + 5]) eye(f, x, hy + 1, 3, 3, moodOf(pose, 'half'), { look: [1, air ? pose.rise : 1], pupil: [1, 2], lid: 'c' });
    // the beard has seen things
    f.path([[hx + 4, hy + 8], [hx + 3 - Math.round(pose.drag / 2), hy + 10]], 2, 'e');
    out.add(sliding ? f.ontoWall() : f);
  },
  cheer: age => ({ up: age < 0.7 ? Math.round(Math.sin((age / 0.7) * Math.PI) * 5) : 0, facing: 1, stretch: 0 }),
  // the antlers stay for a moment, out of habit
  scatter: (x, y, a, b) => (y < -4 ? { wait: 0.26, vx: 0, vy: 0, fall: 50, stay: 0.4 } : { wait: b * 0.04, vx: (x - 1) * 2.4, vy: -6 - a * 8, fall: 110 }),
};
