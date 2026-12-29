import type { Creature } from '../creature';
import { Frame, INK, MAIN, SHADE } from '../frame';
import { COAT } from './coat';
import { eye, mod, moodOf, now, slip } from './kit';

/** A brick. Has not responded since the last update. Gets around anyway, nobody has seen how. */
const WALL = [
  'aaaawaaaaawaaa',
  'aaabwaaaabwaab',
  'wwwwwwwwwwwwww',
  'aaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaa',
  'aaaaaaaaaaaaab',
  'aaaaaaaaaaaaab',
  'baaaaaaaaaaabb',
  'aaaaaaaaaaaabb',
  'wwwwwwwwwwwwww',
  'aaaaawaaaawaaa',
  'bbbbewbbbewbee',
];

export const brick: Creature = {
  id: 'brick', name: 'Brick', ...COAT.brick, offset: 114.3, back: 3, onWall: 4,
  dance: { tempo: 1.2, steps: ['robot', 'windmill', 'stomp', 'headstand'] },
  legs: { walk: { stride: 16, stance: 8, lift: 1 }, run: { stride: 24, stance: 8, lift: 2 }, front: 7, stand: [0, 6] },
  build(f, pose) {
    const { move } = pose, air = move === 'jump' || move === 'fall', going = move === 'walk' || move === 'run', b = new Frame(), y = 2;
    b.stamp(WALL, -3, y);
    // the only thing that answers are the eyes, and they take their time
    const mood = moodOf(pose, 'half', 'half'), look: [number, number] = [now(pose, 7, 3) ? -1 : 1, air ? Math.round(pose.rise) : 0];
    eye(b, -1, y + 3, 4, 4, mood, { look, pupil: [2, 2], lid: 'e' }); eye(b, 6, y + 3, 4, 4, mood, { look, pupil: [2, 2], lid: 'e' });
    b.stamp(move === 'win' ? ['n....', '.nnnn'] : ['nnnnnn'], 2, y + 7 + (move === 'win' ? 0 : 1));
    // not responding: goes pale, and so does the title
    const dead = pose.glitch > 0.1 && move === 'idle' && now(pose, 5.5, 2);
    if (dead) b.each((x, yy, v) => { if ((x + yy) % 2 && (v === MAIN || v === SHADE)) b.set(x, yy, INK); });
    if (dead) for (let i = 0; i < 1 + (Math.floor(pose.clock * 3) % 3); i++) f.stamp(['ww', 'ww'], -1 + i * 4, y - 5);
    // a layer that has not been told yet that it moves
    const late = going ? Math.round(pose.speed * pose.glitch * 5) : 0;
    b.slip(y, y + 2, -late + slip(pose, 641, 5));
    b.slip(y + 9, y + 11, air ? 0 : -Math.round(late / 2));
    if (pose.thud > 0.4) b.stretch(y + 4, -1);
    // tips over its edge from time to time: that must be it
    const tilt = move === 'run' ? (mod(pose.distance, 24) < 6 ? 2 : 0) : 0;
    b.lean(13, tilt - (move === 'skid' ? 2 : 0));
    f.add(b);
    if (going && pose.clock) for (let i = 0; i < 4; i++) f.set(-6 - ((i * 5 + pose.distance) % 9), 13 - (i % 2), SHADE);
    if (!going && !air && move !== 'slide') for (let x = -3; x < 11; x++) f.set(x, 13, SHADE);
  },
  // did it do that on purpose?
  cheer: age => ({ up: age > 0.3 && age < 0.5 ? 2 : 0, facing: 1, stretch: 0 }),
  // brick by brick
  scatter: (x, y) => { const row = (y - 3) >> 2, col = (x + 30 + (row & 1) * 3) / 7 | 0; return { wait: ((row * 3 + col * 5) % 6) * 0.05, vx: ((col % 3) - 1) * 14, vy: 0, fall: 170 }; },
};
