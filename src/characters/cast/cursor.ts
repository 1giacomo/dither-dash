import { leg, type Creature } from '../creature';
import { Frame, SHADE } from '../frame';
import { COAT } from './coat';
import { eye, layer, mod, moodOf, now, slip, wave } from './kit';

/** A mouse pointer on foot. Points at everything, clicks on nothing. */
const ARROW = [
  'aa..........',
  'aaa.........',
  'aaaa........',
  'aaaaa.......',
  'aaaaaa......',
  'aaaaaaa.....',
  'aaaaaaaa....',
  'aaaaaaaaa...',
  'aaaaaaaaaa..',
  'aaaaaaaaaaa.',
  'aaaaaaaaaaaa',
  'aaaaaaaaaaaa',
  'aaaaaaaaaaab',
  'aaabaaabccc.',
  'aab..aaab...',
];
const HOURGLASS = [
  'eeeeeeeeeee',
  '.awwwwwwwa.',
  '.aeeeeeeea.',
  '.aaeeeeeaa.',
  '..aaeeeaa..',
  '...aaeaa...',
  '....aea....',
  '...aaeaa...',
  '..aawewaa..',
  '.aawwewwaa.',
  '.awweeewwa.',
  '.aweeeeewa.',
  'eeeeeeeeeee',
];

export const cursor: Creature = {
  id: 'cursor', name: 'Cursor', ...COAT.pointer, offset: 99.4, back: 1, onWall: 1,
  dance: { tempo: 2.5, steps: ['moonwalk', 'chorus', 'spin', 'hop'] },
  legs: { walk: { stride: 14, stance: 7, lift: 2 }, run: { stride: 28, stance: 9, lift: 4 }, front: 6, stand: [0, 5] },
  build(f, pose) {
    const { move } = pose, air = move === 'jump' || move === 'fall', sliding = move === 'slide', b = new Frame();
    leg(f, 1, 10, sliding ? { x: 7, lift: 0 } : pose.feet[0], ['eee'], 1, SHADE);
    leg(f, 6, 10, sliding ? { x: 7, lift: 4 } : pose.feet[1], ['eee'], 1, SHADE);
    // please wait
    const waiting = move === 'idle' && pose.glitch > 0.1 && now(pose, 6, 1.5, 1), y = -4 - pose.bob + (pose.thud > 0.4 ? 2 : 0);
    const mood = moodOf(pose, waiting ? 'half' : 'open'), look: [number, number] = [move === 'idle' && now(pose, 3.4, 0.8) ? -1 : 1, air ? pose.rise : 0];
    if (waiting) {
      // turned over every half second: nothing ever gets through
      b.stamp(mod(pose.clock, 1) < 0.5 ? [...HOURGLASS].reverse() : HOURGLASS, -1, -1);
      eye(b, 1, 2, 3, 3, mood, { look, pupil: [2, 2], lid: 'c' }); eye(b, 5, 2, 3, 3, mood, { look, pupil: [2, 2], lid: 'c' });
    } else {
      b.stamp(ARROW, -1, y);
      b.stretch(y + 5, pose.stretch);
      // clicks at nothing
      const press = move === 'idle' && now(pose, 3.4, 0.16, 1.2) ? 1 : 0, ey = y + 8 + press;
      eye(b, 0, ey, 3, 4, mood, { look, pupil: [2, 2] }); eye(b, 5, ey, 3, 4, mood, { look, pupil: [2, 2] });
      b.stamp([move === 'win' ? 'nnn' : '.n.'], 2, ey + 4);
      if (press) for (const [dx, dy] of [[-4, -2], [-5, 2], [2, -4]] as const) f.stamp(['ww', 'ww'], dx, y + dy);
      b.slip(y + 3, y + 5, slip(pose, 590, 4));
      b.lean(12, Math.min(2, pose.lean));
    }
    // trails: an old setting nobody has ever switched off
    if (pose.clock && !waiting && move !== 'hurt') {
      const late = Math.abs(pose.speed) > 0.1 ? 6 : 3 + Math.round(wave(pose, 0.4)), trail = new Frame();
      trail.stamp(ARROW.slice(0, -1).map(row => row.replace(/[abc]/g, 'e')), -1, y);
      for (let i = Math.round(pose.glitch * 3); i > 0; i--) layer(f, trail, -late * i, air ? Math.round(pose.rise * -3 * i) : 0);
    }
    layer(f, b);
  },
  // leaves copies of itself all over the place
  scatter: (x, y, a) => ({ wait: Math.floor(a * 4) * 0.08, vx: -30 + Math.floor(a * 4) * 16, vy: -Math.floor(a * 4) * 9 + (x + y) * 0.1, fall: 0, stay: 0.2 }),
};
