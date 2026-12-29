import { leg, type Creature } from '../creature';
import { Frame, SHADE } from '../frame';
import { COAT } from './coat';
import { eye, moodOf, now, slip, wave } from './kit';

/** An egg that isn't finished yet and went out anyway. Whoever is in there has not decided what to be. */
const LID = [
  '....aaaa....',
  '..aaaaaaaa..',
  '.aaaeeaaaaa.',
  '.aaaeaaaaaa.',
  'aaaaaaaaeaaa',
  'aaaaaaaaaaaa',
  'aa.aaa.aaa.a',
  '....a...a...',
];
const BASE = [
  '............',
  'aa..aa..aa.a',
  'aaaaaaaaaaaa',
  'aaaaaaaaeeaa',
  'aaeaaaaaaeaa',
  'aaaaaaaaaaab',
  '.baaaaaaabb.',
  '...ccccccc..',
];
const DARK = Array.from({ length: 6 }, () => 'nnnnnnnnnn');

export const beta: Creature = {
  id: 'beta', name: 'Beta', ...COAT.egg, offset: 12.6, back: 2, onWall: 2,
  dance: { tempo: 1.9, steps: ['squash', 'twist', 'hop', 'headstand'] },
  legs: { walk: { stride: 14, stance: 7, lift: 2 }, run: { stride: 26, stance: 8, lift: 4 }, front: 7, stand: [1, 6] },
  build(f, pose) {
    const { move } = pose, air = move === 'jump' || move === 'fall', sliding = move === 'slide';
    leg(f, 3, 10, sliding ? { x: 8, lift: 1 } : pose.feet[0], ['e.e'], 1, SHADE);
    leg(f, 6, 10, sliding ? { x: 8, lift: 5 } : pose.feet[1], ['e.e'], 1, SHADE);
    const b = new Frame(), y = 4 - pose.bob + (pose.thud > 0.4 ? 1 : 0);
    // it opens up to look around, gets scared by the view, and shuts again
    const t = pose.clock % 5, peek = move === 'idle' && pose.clock ? (t < 1.6 ? 0 : t < 1.75 ? 1 : t < 4.6 ? 4 : 6) : 4;
    const open = move === 'hurt' ? 5 : Math.round(Math.max(0, (t > 4.75 && move === 'idle' ? 0 : peek) + pose.rise * 4 + pose.thud * 4 + pose.stretch * 0.5) + (move === 'win' ? 3 + wave(pose, 2) * 2 : 0));
    if (open > 0) {
      b.stamp(DARK.slice(0, Math.min(6, open + 2)), 0, y - Math.min(5, open) + 1);
      const mood = moodOf(pose, 'open'), top = y - Math.min(4, open) + 1;
      for (const x of [1, 6]) {
        // in the dark, closed eyes are light
        if (mood === 'shut' || mood === 'happy' || mood === 'dead') b.stamp(mood === 'happy' ? ['.w.', 'w.w'] : mood === 'dead' ? ['w.w', '.w.', 'w.w'] : ['www'], x, top + (mood === 'shut' ? 1 : 0));
        else eye(b, x, top, 3, 3, mood, { look: [move === 'idle' && t < 3 ? -1 : 1, 0], pupil: [1, 2] });
      }
    }
    b.stamp(BASE, -1, y);
    // the unfinished part: a wing
    b.path([[-1, y + 3], [-4, y + 4 - Math.round((air ? 3 : 1) * wave(pose, air ? 6 : 0.8))]], 2, 'c');
    // the lid follows when it gets round to it
    const late = Math.round(pose.speed * pose.glitch * 4) + slip(pose, 240, 4);
    b.stamp(LID, -1 - late, y - 7 - open);
    if (!open) b.stamp(['.nn', 'n..n', '....nn', '......n.nn'], 0, y - 1);
    b.slip(y + 2, y + 3, now(pose, 2.7, 0.3) ? slip(pose, 241, 4) : 0);
    b.lean(12, Math.min(2, pose.lean));
    f.add(b);
  },
  cheer: age => ({ up: age < 0.8 ? Math.round(Math.abs(Math.sin((age / 0.8) * Math.PI * 2)) * 7) : 0, facing: 1, stretch: 0 }),
  // the lid flies, the rest just cracks
  scatter: (x, y, a, b) => (y < 1 ? { wait: 0, vx: 12 + a * 10, vy: -40, fall: 90 } : { wait: 0.1 + b * 0.06, vx: (x - 4.5) * 5, vy: -4, fall: 60 }),
};
