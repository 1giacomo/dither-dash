import { noise } from '../../design/glitch';
import { leg, type Creature } from '../creature';
import { Frame, INK, MAIN, SHADE } from '../frame';
import { COAT } from './coat';
import { eye, moodOf, now, slip, wave } from './kit';

/** A mole with very strong glasses. Certain of everything, sees none of it. */
const BODY = [
  '....aaaaa...',
  '..aaaaaaaaa.',
  '.aaaaaaaaaaa',
  'aaaaaaaaaaaa',
  'aaaaaaaaaaaa',
  'aaaaaaaaaaaa',
  'aaaaaaaaaaaa',
  'aaaaaaaaaaaa',
  'baaaaaaaaaab',
  'cbaaaaaaaabc',
  '.dcbbbbbbcd.',
];
const HAND = ['w.w.', 'wwww', '.lww'];
/** Leads the way. Somebody has to. */
const SNOUT = ['...lww....', '..lwwwwwnn', '.lwwwwwwnn', '..llwwl...'];

export const root: Creature = {
  id: 'root', name: 'Root', ...COAT.mole, offset: 19.4, back: 3, onWall: 3,
  dance: { tempo: 1.9, steps: ['squash', 'spin', 'step', 'twist'] },
  legs: { walk: { stride: 12, stance: 6, lift: 1 }, run: { stride: 22, stance: 8, lift: 2 }, front: 6, stand: [1, 6] },
  build(f, pose) {
    const { move } = pose, air = move === 'jump' || move === 'fall', sliding = move === 'slide', going = move === 'walk' || move === 'run';
    leg(f, 2, 11, pose.feet[0], ['www'], 1, SHADE);
    leg(f, 6, 11, pose.feet[1], ['www'], 1, MAIN);
    // has access to the ground, and forgets that it is standing on it
    const t = pose.clock % 6, sink = move === 'idle' && pose.clock ? Math.round(pose.glitch * (t < 3.4 ? 0 : t < 4 ? (t - 3.4) * 12 : t < 5 ? 7 : t < 5.1 ? 3 : 0)) : 0;
    const b = new Frame(), y = 1 - pose.bob - pose.stretch + sink + (pose.thud > 0.4 ? 2 : 0);
    b.stamp(BODY, -2, y);
    if (pose.stretch > 0) b.stamp([BODY[8]!], -2, y + 11);
    // shovels, not hands
    const dig = going ? Math.round(wave({ ...pose, clock: pose.distance / 30 }, 1) * 2) : sink ? Math.round(wave(pose, 5)) : 0;
    b.stamp(HAND, -6 - (air ? 1 : 0), y + 6 + dig - (air ? 4 : 0));
    

    // what the glasses show is not always what is behind them
    const mood = moodOf(pose, 'open');
    for (const [i, x] of [1, 7].entries()) {
      const jump = slip(pose, 260 + i, 3), gx = x + (i ? jump : 0), gy = y + 2;
      b.disc(gx, gy, 3.4, 'n');
      b.disc(gx, gy, 2.4, 'w');
      const big = pose.clock && noise(Math.floor(pose.clock * 1.7), 270 + i) < pose.glitch * 0.6 ? 3 : 2;
      if (mood === 'open' || mood === 'wide') {
        const lx = gx - 1 + (move === 'idle' && now(pose, 3.4, 1.1, i * 0.5) ? -1 : big > 2 ? 0 : 1), ly = gy - 1 + (move === 'fall' ? 1 : 0);
        b.stamp(big > 2 ? ['nnn', 'nwn', 'nnn'] : ['nn', 'nn'], lx, ly);
      } else eye(b, gx - 1, gy - 1, 3, 3, mood);
    }
    b.stamp(['n'], 4, y + 2);
    // sniffs its way forward
    const sniff = move === 'idle' && now(pose, 1.3, 0.3) ? -1 : 0;
    b.stamp(SNOUT, 3, y + 6 + sniff);
    b.stamp(HAND, sliding ? 8 : 0 + (going ? dig : 0), sliding ? y - 1 : y + 9 - (air ? 1 : 0) - (sink ? dig : 0));
    b.lean(12, Math.min(2, pose.lean));
    f.add(b);
    // the heap it came out of
    if (sink) for (let x = -5; x < 13; x++) for (let k = 0; k < 2 + Math.round(noise(x, 3) * 2); k++) f.set(x, 13 - k, (x + k) % 3 ? SHADE : k ? INK : MAIN);
  },
  // back underground
  scatter: (x, y, a) => ({ wait: Math.max(0, 13 - y) * 0.012, vx: (x - 4.5) * 1.5, vy: 0, fall: 90 + a * 60 }),
};
