import { noise } from '../../design/glitch';
import { leg, type Creature } from '../creature';
import { Frame, INK, MAIN, SHADE } from '../frame';
import { COAT } from './coat';
import { eye, moodOf, now, slip, wave } from './kit';

/** A hamster that keeps everything. It all fits, if you press hard enough. */
const BODY = [
  '.ee......ee..',
  'eaae....eaae.',
  'eaaaaaaaaaae.',
  '.aaaaaaaaaaa.',
  'aaaaaaaaaaaaa',
  'aaaaaaaaaaaaa',
  'aaaaaaaaaaaaa',
  'aaaaaaaaaaaaa',
  'aaaaalllllaaa',
  'aaaalwwwwwlaa',
  'baaalwwwwwlab',
  'cbaaalwwwlabc',
  '.dcbbbbbbbbd.',
];

export const zip: Creature = {
  id: 'zip', name: 'Zip', ...COAT.hamster, offset: 35.6, back: 3, onWall: 3,
  dance: { tempo: 2.6, steps: ['squash', 'hop', 'windmill', 'groove'] },
  legs: { walk: { stride: 10, stance: 5, lift: 1 }, run: { stride: 18, stance: 6, lift: 2 }, front: 6, stand: [1, 5] },
  build(f, pose) {
    const { move } = pose, air = move === 'jump' || move === 'fall', sliding = move === 'slide', still = move === 'idle';
    leg(f, 2, 12, sliding ? { x: 8, lift: 0 } : pose.feet[0], ['www'], 1, SHADE);
    leg(f, 5, 12, sliding ? { x: 8, lift: 4 } : pose.feet[1], ['www'], 1, MAIN);
    // stuffs itself for four seconds, then it doesn't close any more
    const t = pose.clock % 5, stuffed = still ? Math.min(1, t / 3.6) : 0.55, burst = still && t > 4.1 && t < 4.8 && pose.glitch > 0.1;
    const b = new Frame(), y = -pose.bob, cheek = burst ? 1.4 : 1.8 + stuffed * (1 + pose.glitch * 1.6);
    b.stamp(BODY, -2, y);
    const chew = still && !burst && pose.clock && Math.floor(pose.clock * 7) % 2 ? 1 : 0, top = y + 3;
    const mood = burst ? 'wide' : moodOf(pose, 'open');
    for (const x of [-0.4, 8.2]) b.disc(x + (x < 0 ? -stuffed : 0), top + 4 + chew * 0.5, cheek, 'w', 'l');
    for (const x of [0, 6]) eye(b, x, top, 3, 3, mood, { look: [still && now(pose, 2.6, 0.9) ? -1 : 1, air ? pose.rise : 0], pupil: [2, 2] });
    b.stamp(['nn'], 4, top + 2);
    b.stamp(burst ? ['.nn.', 'nwwn', 'nnnn'] : chew ? ['nwwn'] : ['.nn.', '.ww.'], 3, top + 3 + chew);
    // little hands, always holding something
    b.stamp(['dw..wd'], 2, y + 9 + chew);
    if (still && !burst) b.stamp(['nn', 'ww'], 4, y + 8 + chew);

    // saves space: rows are left out, first a few, then half of it
    const pressed = pose.clock ? (now(pose, 2.3, 0.26) ? 5 : now(pose, 2.3, 0.4) ? 2 : 0) : 0, squeeze = burst ? 0 : Math.round(pressed * pose.glitch * 1.2) + (pose.thud > 0.4 ? 3 : 0) - (still ? 0 : pose.stretch);
    b.stretch(y + 8, -squeeze);
    b.slip(y + 5, y + 7, pressed > 2 ? slip(pose, 320, 5) : 0);
    b.lean(12, Math.min(2, pose.lean));
    f.add(b);
    // everything it ever kept
    if (burst || (move === 'run' && pose.glitch > 0.1)) for (let i = 0; i < 9; i++) {
      const u = burst ? (t - 4.1) / 0.7 : (pose.clock * 1.6 + i / 9) % 1, a = burst ? 0.4 + i * 0.3 : 0, n = noise(i, 330);
      const x = burst ? 4 + Math.cos(a) * u * (10 + n * 4) : -3 - u * 12, py = burst ? y + 6 - Math.sin(a) * u * 14 + u * u * 14 : 8 + n * 4 - Math.sin(u * 3) * 3;
      f.set(Math.round(x), Math.round(Math.min(13, py)), i % 3 ? INK : MAIN); f.set(Math.round(x) + 1, Math.round(Math.min(13, py)), i % 3 ? INK : MAIN);
    }
    if (still) f.path([[-3, y + 11], [-4 - Math.round(wave(pose, 2) * 0.6), y + 10]], 2, 'c');
  },
  // unpacks everything at once
  scatter: (x, y, a, b) => ({ wait: 0, vx: (x - 4.5) * 7 + (a - 0.5) * 30, vy: (y - 10) * 4 - b * 20, fall: 130 }),
};
