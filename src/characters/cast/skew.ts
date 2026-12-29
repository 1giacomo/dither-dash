import type { Creature } from '../creature';
import { Frame, SHADE } from '../frame';
import type { Gait } from '../pose';
import { COAT } from './coat';
import { chain, eye, fourLegs, mod, moodOf, now, slip, wave } from './kit';

/** A giraffe whose thoughts are elsewhere. So is its head. */
const BODY = [
  '.......aaaa',
  '..aaaaaaaaa',
  'aaeeaaeeaaa',
  'aaeeaaeeaaa',
  'aaaaaaaaeea',
  'baaeeaaaeeb',
  '.bbeebbbbb.',
];
const HEAD = [
  '..n..n....',
  '..e..e....',
  'e.aaaaa...',
  'eaaaaaaa..',
  '.aaaaaaaa.',
  '.aaaaaaaaa',
  '..aaaallll',
  '....llllnl',
];
const WALK: Gait = { stride: 18, stance: 9, lift: 2 }, RUN: Gait = { stride: 32, stance: 10, lift: 4 };

export const skew: Creature = {
  id: 'skew', name: 'Skew', ...COAT.giraffe, offset: 26.3, back: -2,
  dance: { tempo: 1.6, steps: ['wave', 'shuffle', 'limbo', 'sway'] },
  legs: { walk: WALK, run: RUN, front: 8, stand: [0, 6] },
  build(out, pose) {
    const { move } = pose, sliding = move === 'slide', f = new Frame(), air = move === 'jump' || move === 'fall';
    const y = 3 - pose.bob + (pose.thud > 0.4 ? 2 : 0);
    fourLegs(f, pose, [-5, 2, -3, 5], y + 5, WALK, RUN, ['aa', 'nn'], ['ee', 'nn'], 0);
    f.path(chain(-6, y + 2, 4, 1.4, i => -1 + 0.4 * wave(pose, 0.8, -i * 0.1)), 1, 'a');
    f.stamp(BODY, -6, y);
    // the neck leans off in steps, like a picture that was saved with the wrong width
    const top = -9 - pose.stretch + (move === 'run' ? 3 : 0) + (pose.thud > 0.4 ? 3 : 0);
    const off = (move === 'run' ? 2 : 0) + (pose.clock ? Math.round(pose.glitch * (wave(pose, 0.23) * 5 - 3 - pose.speed * 3)) : 0);
    for (let row = y + 1; row >= top; row--) {
      const t = (y + 1 - row) / (y + 1 - top), stepped = Math.floor(t * 4) / 4, x = Math.round(2 + stepped * off) + slip(pose, 290 + Math.floor(t * 4), 3);
      f.stamp([mod(row, 5) < 2 ? 'aeea' : mod(row, 5) === 3 ? 'eaae' : 'aaaa'], x, row);
      f.set(x - 1, row, SHADE);
    }
    const hx = 1 + off, hy = top - 6 + (move === 'idle' && now(pose, 5.6, 1.5) ? 1 : 0);
    f.stamp(HEAD, hx, hy);
    for (const x of [hx + 2, hx + 6]) eye(f, x, hy + 3, 3, 3, moodOf(pose, 'half'), { look: [move === 'idle' && now(pose, 5.6, 1.5) ? -1 : 1, air ? pose.rise : -1], pupil: [1, 2], lid: 'c' });
    out.add(sliding ? f.ontoWall() : f);
  },
  cheer: age => ({ up: age < 0.6 ? Math.round(Math.sin((age / 0.6) * Math.PI) * 6) : 0, facing: 1, stretch: 0 }),
  // slides apart, step by step
  scatter: (_x, y, a) => ({ wait: Math.max(0, y + 15) * 0.008, vx: (Math.floor((y + 20) / 4) % 2 ? 1 : -1) * (26 + a * 4), vy: 0, fall: y > 6 ? 0 : 30 }),
};
