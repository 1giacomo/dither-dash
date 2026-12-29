import { leg, type Creature } from '../creature';
import { Frame, MAIN, NIGHT, SHADE } from '../frame';
import { COAT } from './coat';
import { chain, eye, mod, moodOf, now, slip, wave } from './kit';

/** The mummy of a duck. Comes undone at every corner. Don't look inside: there's nobody. */
const BODY = [
  'a.........aaa.',
  'aa......aaaaaa',
  'aaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaa',
  '.aaaaaaaaaaaaa',
  '..aaaaaaaaaaa.',
  '....aaaaaaa...',
];
const HEAD = [
  '..aaaaaa..',
  '.aaaaaaaa.',
  'aaaaaaaaaa',
  'aaaaaaaaaa',
  'aaaaaaaaaa',
  'aaaaaaaaaa',
  '.aaaaaaaa.',
  '..aaaaaa..',
];

export const wrap: Creature = {
  id: 'wrap', name: 'Wrap', ...COAT.linen, offset: 166.1, back: 1, onWall: 3,
  dance: { tempo: 1.8, steps: ['limbo', 'spin', 'step', 'wave'] },
  legs: { walk: { stride: 12, stance: 6, lift: 2 }, run: { stride: 22, stance: 8, lift: 4 }, front: 7, stand: [0, 5] },
  build(f, pose) {
    const { move } = pose, air = move === 'jump' || move === 'fall', sliding = move === 'slide', y = 5 - pose.bob + (pose.thud > 0.4 ? 1 : 0), waddle = move === 'walk' || move === 'run' ? Math.round(Math.sin(pose.distance * 0.52)) : 0;
    leg(f, 1, 11, sliding ? { x: 9, lift: 0 } : pose.feet[0], ['eee'], 0, SHADE);
    leg(f, 5, 11, sliding ? { x: 9, lift: 4 } : pose.feet[1], ['eeee'], 0, SHADE);
    const b = new Frame(), hy = y - 9 - pose.stretch, hx = -1 + waddle + slip(pose, 901, 2);
    b.stamp(BODY, -6, y);
    b.path([[4, y + 2], [hx + 2, hy + 6]], 5, 'a');
    b.stamp(HEAD, hx, hy);
    // round and round. Always at a slant, somebody was in a hurry
    b.each((x, row, v) => { if (v === MAIN && mod(row + Math.floor((x + 40) / 5), 3) === 0) b.set(x, row, SHADE); });
    // the more it moves, the more is missing
    const loose = move === 'hurt' ? 1 : pose.clock ? pose.glitch * (0.35 + Math.abs(pose.speed) * 0.5 + 0.35 * Math.max(0, wave(pose, 0.17))) : 0;
    const from = y + 2 + Math.floor(mod(pose.clock * 0.7, 3));
    if (loose > 0.3) for (let row = from; row < from + 2; row++) for (let x = -3; x < -3 + Math.round(loose * 14); x++) if (b.get(x, row)) b.set(x, row, NIGHT);
    // the bill sticks out, linen or not
    b.stamp(move === 'win' || air ? ['cceee.', 'eeeeee', 'nnnn..', 'eeee..'] : ['cceee.', 'eeeeee', 'nnnn..'], hx + 8, hy + 4);
    // two eyes in the dark
    const mood = moodOf(pose, 'open'), look: [number, number] = [move === 'idle' && now(pose, 4.6, 1.5) ? -1 : 1, air ? pose.rise : 0];
    b.stamp(['nnnnnnnnn', 'nnnnnnnnn', 'nnnnnnnnn', 'nnnnnnnnn'].slice(0, mood === 'shut' || mood === 'happy' ? 3 : 4), hx, hy + 2);
    if (mood === 'happy') b.stamp(['.w...w.', 'w.w.w.w'], hx + 1, hy + 2);
    else if (mood === 'shut') b.stamp(['www.www'], hx + 1, hy + 3);
    else { eye(b, hx + 1, hy + 2, 3, 4, mood, { look, pupil: [2, 2] }); eye(b, hx + 5, hy + 2, 3, 4, mood, { look, pupil: [2, 2] }); }
    // loose ends
    const blown = (x: number, row: number, count: number, seed: number): void => f.path(chain(x, row, count, 1.6, i => -0.35 + pose.rise * 1 + Math.abs(pose.speed) * 0.35 + 0.45 * wave(pose, 0.9 + Math.abs(pose.speed), seed - i * 0.13)), 2, 'a');
    blown(hx, hy + 5, 4 + Math.round(loose * 6), 0.4);
    blown(-6, y + 3, 3 + Math.round(loose * 9), 0);
    f.add(b);
  },
  // unwinds, from the top
  scatter: (_x, y, a) => ({ wait: Math.max(0, y + 6) * 0.018, vx: (mod(Math.floor(y / 2), 2) ? 1 : -1) * (34 + a * 6), vy: -6, fall: 40, stay: 0.1 }),
};
