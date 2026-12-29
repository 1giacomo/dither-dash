import { noise } from '../../design/glitch';
import { leg, type Creature } from '../creature';
import { Frame, SHADE } from '../frame';
import { COAT } from './coat';
import { eye, moodOf, now, slip, wave } from './kit';

/** A floppy disk. Everybody knows its face from the save button. Nobody knows what it used to be. */
const DISK = [
  'aaaaaaaaaaaa.',
  'aaaaaaaaaaaaa',
  'aaaaaaaaaaaaa',
  'aaaaaaaaaaaaa',
  'aaaaaaaaaaaaa',
  'aaaaaaaaaaaab',
  'aaaaaaaaaaaab',
  'aaaaaaaaaaaab',
  'aawwwwwwwwwab',
  'aawwwwwwwwwab',
  'aawwwwwwwwwab',
  'aaweeewewwwbb',
];

export const floppy: Creature = {
  id: 'floppy', name: 'Floppy', ...COAT.disk, offset: 90.7, back: 2, onWall: 2,
  dance: { tempo: 1.7, steps: ['shuffle', 'sway', 'robot', 'windmill'] },
  legs: { walk: { stride: 14, stance: 7, lift: 2 }, run: { stride: 26, stance: 8, lift: 4 }, front: 8, stand: [0, 7] },
  build(f, pose) {
    const { move } = pose, air = move === 'jump' || move === 'fall', sliding = move === 'slide', y = -pose.bob + (pose.thud > 0.4 ? 1 : 0);
    leg(f, 1, 11, sliding ? { x: 8, lift: 0 } : pose.feet[0], ['eee'], 1, SHADE);
    leg(f, 8, 11, sliding ? { x: 8, lift: 4 } : pose.feet[1], ['eee'], 1, SHADE);
    const b = new Frame();
    b.stamp(DISK, -2, y);
    // the shutter goes back and forth: it is reading, and doesn't like what it says
    const busy = move === 'idle' ? now(pose, 4, 1.8) : false, slide = busy ? Math.round(Math.abs(wave(pose, 1.7)) * 3) : move === 'win' || air ? 3 : 0;
    b.stamp(['llllll', 'lnnlll'], 1 + slide - (slide > 2 ? 1 : 0), y);
    if (slide) b.stamp(['n'.repeat(slide), 'e'.repeat(slide)], 1, y);
    // bad sectors: blocks that come from somewhere else on the disk
    if (pose.clock && move !== 'hurt') {
      const beat = Math.floor(pose.clock * 5), was = new Frame();
      was.add(b);
      for (let i = 0; i < Math.round(pose.glitch * 4); i++) {
        if (noise(beat, 560 + i) > 0.5) continue;
        const to = [-2 + Math.floor(noise(beat, 563 + i) * 10), y + Math.floor(noise(beat, 566 + i) * 10)] as const, from = [-2 + Math.floor(noise(beat, 569 + i) * 10), y + Math.floor(noise(beat, 572 + i) * 9)] as const;
        for (let j = 0; j < 2; j++) for (let k = 0; k < 4; k++) if (was.get(to[0] + k, to[1] + j)) b.set(to[0] + k, to[1] + j, was.get(from[0] + k, from[1] + j));
      }
    }
    const mood = moodOf(pose, busy ? 'half' : 'open'), look: [number, number] = [busy ? Math.sign(wave(pose, 1.7)) : 1, air ? pose.rise : 0];
    eye(b, -1, y + 3, 4, 4, mood, { look, pupil: [2, 2], lid: 'c' }); eye(b, 6, y + 3, 4, 4, mood, { look, pupil: [2, 2], lid: 'c' });
    b.stamp(move === 'win' ? ['n..n', '.nn.'] : air ? ['.nn.', '.nn.'] : ['nnn'], 3, y + 9);
    b.slip(y + 6, y + 7, slip(pose, 575, 4));
    b.stretch(y + 8, pose.stretch);
    b.lean(12, Math.min(2, pose.lean));
    f.add(b);
  },
  // sector by sector
  scatter: (x, y) => ({ wait: (((x + 40) >> 2) * 7 + ((y + 40) >> 2) * 3) % 5 * 0.06, vx: (((y + 40) >> 2) % 2 ? 1 : -1) * 26, vy: 0, fall: 60 }),
};
