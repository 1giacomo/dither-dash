import { leg, type Creature } from '../creature';
import { Frame, SHADE } from '../frame';
import { COAT } from './coat';
import { eye, mod, moodOf, slip, wave } from './kit';

/** A treasure chest that remembers everything. Ask for something, and you get what you wanted last week. */
const LID = [
  '..aaaaaaaaaa..',
  '.abaaaabaaaab.',
  'aabaaaabaaaaba',
  'aabaaaabaaaaba',
  'aabaaaabaaaaba',
  'eeeeeeeeeeeeee',
];
const BOX = [
  'eeeeeewweeeeee',
  'aabaaawwaaabab',
  'aabaaaawaaabab',
  'aabaaaabaaabab',
  'aabaaaabaaabbb',
  'eeeeeeeeeeeeee',
];
/** What it finds: a key, a coin, a bone, somebody's sock. */
const FINDS = [['www..', 'w.www', 'www.w'], ['.ww.', 'wllw', '.ww.'], ['w...w', 'wwwww', 'w...w'], ['ww..', 'ww..', 'wwww']];

export const cache: Creature = {
  id: 'cache', name: 'Cache', ...COAT.chest, offset: 111.9, back: 3, onWall: 4,
  dance: { tempo: 1.6, steps: ['cheer', 'stomp', 'step', 'squash'] },
  legs: { walk: { stride: 14, stance: 7, lift: 1 }, run: { stride: 26, stance: 8, lift: 3 }, front: 9, stand: [0, 8] },
  build(f, pose) {
    const { move } = pose, air = move === 'jump' || move === 'fall', sliding = move === 'slide', y = 6 - pose.bob;
    leg(f, 1, y + 5, sliding ? { x: 9, lift: 0 } : pose.feet[0], ['eee'], 1, SHADE);
    leg(f, 9, y + 5, sliding ? { x: 9, lift: 4 } : pose.feet[1], ['eee'], 1, SHADE);
    // open: 0 to 6 rows
    const t = mod(pose.clock, 4), search = move === 'idle' && pose.clock > 0 && pose.glitch > 0.1 && t > 2;
    const open = move === 'win' ? 5 : move === 'fall' ? 6 : move === 'jump' ? 2 : move === 'run' ? (mod(pose.distance, 26) < 13 ? 3 : 1) : search ? Math.round(Math.sin(((t - 2) / 2) * Math.PI) * 6) : 1 + pose.stretch + (pose.thud > 0.5 ? 3 : 0);
    const b = new Frame();
    if (open > 1) {
      b.stamp(Array.from({ length: open }, () => 'nnnnnnnnnnnn'), -2, y - open);
      // teeth, but friendly ones
      b.stamp(open > 3 ? ['w.w.w.w.w.w', 'w.w.w.w.w.w'] : ['w.w.w.w.w.w'], -1, y - open);
      b.stamp(['.w.w.w.w.w.'], -1, y - 1);
    }
    b.stamp(BOX, -3, y);
    const tip = Math.round(pose.drag * 0.7) + slip(pose, 631, 3), ly = y - 6 - open + 1;
    b.stamp(LID, -3 - tip, ly);
    const mood = moodOf(pose, search ? 'wide' : 'open', 'open'), look: [number, number] = [search ? wave(pose, 0.8) : 1, search ? 1 : air ? pose.rise : 0];
    eye(b, 0 - tip, ly + 1, 3, 4, mood, { look, pupil: [2, 2] }); eye(b, 6 - tip, ly + 1, 3, 4, mood, { look, pupil: [2, 2] });
    b.slip(y + 1, y + 2, slip(pose, 632, 3));
    // here you are. No? Then this one
    if (search || (move === 'fall' && pose.clock)) {
      const u = search ? (t - 2) / 2 : 0.5, find = FINDS[Math.floor(pose.clock / 4) % FINDS.length]!, item = new Frame();
      item.stamp(find, Math.round(-4 - u * 7), Math.round(y - 4 - Math.sin(u * Math.PI) * 14));
      if (u > 0.12 && u < 0.92) f.add(item);
    }
    f.add(b);
  },
  // everything out, and the lid last
  scatter: (x, y, a, b) => (y < 5 ? { wait: 0.12, vx: -14, vy: -40, fall: 100 } : { wait: 0, vx: (x - 4) * 3 + (a - 0.5) * 20, vy: -30 - b * 30, fall: 130 }),
};
