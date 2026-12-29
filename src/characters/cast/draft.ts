import { noise } from '../../design/glitch';
import { leg, type Creature } from '../creature';
import { Frame, SHADE } from '../frame';
import { COAT } from './coat';
import { eye, moodOf, now, slip, wave } from './kit';

/** A sheet of paper, version 47. Folds itself into a plane when it jumps, and into a ball when it doubts. */
const SHEET = [
  'aaaaaaaae..',
  'aaaaaaaaee.',
  'aaaaaaaaeee',
  'aaaaaaaaaaa',
  'aaaaaaaaaaa',
  'aaaaaaaaaaa',
  'aaaaaaaaaaa',
  'aaaaaaaaaaa',
  'aaaaaaaaaaa',
  'aaaaaaaaaaa',
  'aaaaaaaaaaa',
  'aaaaaaaaaab',
  'aaaaaaaaaab',
];
const PLANE = [
  'aaa..................',
  '.aaaaaa..............',
  '..aaaaaaaaa..........',
  '...aaaaaaaaaaaa......',
  '....aaaaaaaaaaaaaaa..',
  '.....bbbbbbbbbbbbbbbb',
  '......eeeeeeeeeeee...',
  '.......aaaaeee.......',
  '........aaee.........',
];
const BALL = [
  '...aaaea...',
  '.aaeaaaaea.',
  'aaaaeaaeaaa',
  'aeaaaaaaaea',
  'aaaaaaaaaaa',
  'aaaaaaaaaea',
  'aeaaaaaaaab',
  'aaaeaaeaabb',
  '.aeaaaaaeb.',
  '...bebbb...',
];

export const draft: Creature = {
  id: 'draft', name: 'Draft', ...COAT.paper, offset: 117.5, back: 1, onWall: 1,
  dance: { tempo: 1.8, steps: ['spin', 'wave', 'float', 'twist'] },
  legs: { walk: { stride: 14, stance: 7, lift: 2 }, run: { stride: 26, stance: 8, lift: 4 }, front: 7, stand: [0, 6] },
  build(f, pose) {
    const { move } = pose, air = move === 'jump' || move === 'fall', sliding = move === 'slide', b = new Frame(), mood = moodOf(pose, 'open', 'open');
    if (air) {
      // nose up, nose down
      b.stamp(PLANE, -10, 3);
      b.pitch(Math.round(pose.rise * -4));
      const ey = 5 + Math.round(pose.rise * 0.4);
      eye(b, 0, ey, 3, 3, mood, { look: [1, pose.rise], pupil: [2, 2] }); eye(b, 4, ey, 3, 3, mood, { look: [1, pose.rise], pupil: [2, 2] });
      b.slip(3, 6, slip(pose, 650, 4));
      f.add(b);
      f.path([[0, 11], [-1 - pose.drag, 13]], 1, 'e'); f.path([[4, 11], [3 - pose.drag, 13]], 1, 'e');
      return;
    }
    leg(f, 1, 11, sliding ? { x: 7, lift: 0 } : pose.feet[0], ['eee'], 1, SHADE);
    leg(f, 7, 11, sliding ? { x: 7, lift: 4 } : pose.feet[1], ['eee'], 1, SHADE);
    // no. All wrong. Start again
    const doubt = pose.glitch > 0.1 && ((move === 'idle' && now(pose, 6.4, 1.2)) || pose.thud > 0.5), y = -2 - pose.bob;
    if (doubt) {
      b.stamp(BALL, -1, 2);
      eye(b, 1, 5, 3, 3, mood === 'open' ? 'wide' : mood); eye(b, 6, 5, 3, 3, mood === 'open' ? 'wide' : mood);
    } else {
      b.stamp(SHEET, -1, y);
      b.stretch(y + 8, pose.stretch);
      const top = y - pose.stretch;
      // writes, deletes, writes
      const page = Math.floor(pose.clock / 4), written = pose.clock ? Math.round(18 * (1 - Math.abs(1 - (pose.clock % 4) / 2))) : 14;
      let left = move === 'hurt' ? 0 : written;
      for (const [row, from] of [[1, 0], [9, 0], [11, 0]] as const) for (let x = from; x < 8 && left > 0; x++, left--) if (noise(x + row * 9, page) > 0.22) b.stamp(['e'], x, (row > 3 ? y : top) + row);
      const look: [number, number] = [now(pose, 4, 2) ? 1 : -0.2, now(pose, 4, 2) ? 1 : 0];
      eye(b, 0, top + 3, 4, 4, mood, { look, pupil: [2, 2] }); eye(b, 5, top + 3, 4, 4, mood, { look, pupil: [2, 2] });
      b.stamp(move === 'win' ? ['nnn', '.n.'] : ['.nn'], 3, top + 7);
      // paper is thin: it bends in the wind of walking
      for (let row = -6; row < 12; row++) b.slip(row, row, Math.min(0, Math.round(-0.5 + 0.8 * wave(pose, 0.5 + Math.abs(pose.speed), row * 0.08) - pose.speed * (11 - row) * 0.12)));
      b.slip(top + 5, top + 7, slip(pose, 651, 4));
    }
    f.add(b);
  },
  // torn up
  scatter: (x, y, a, b) => ({ wait: (((x + 40) >> 2) + ((y + 40) >> 2)) % 3 * 0.05, vx: (((x + 40) >> 2) - 11) * 9 + (a - 0.5) * 8, vy: -24 - (((y + 40) >> 2) % 3) * 8, fall: 26 + b * 10 }),
};
