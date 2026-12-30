import type { Creature } from '../creature';
import { Frame, SHADE } from '../frame';
import { COAT } from './coat';
import { eye, moodOf, now, slip, wave } from './kit';

/** A seal with a ball. The two of them are never quite at the same moment. */
const HEAD = [
  '..aaaa...',
  '.aaaaaa..',
  'aaaaaaaa.',
  'aaaaaaaan',
  'aaaaallll',
  'aaaaallll',
  '.aaaaall.',
];

export const sync: Creature = {
  id: 'sync', name: 'Sync', ...COAT.seal, offset: 64.7, back: 3, onWall: 3,
  dance: { tempo: 1.7, steps: ['sway', 'wave', 'cheer', 'float'] },
  legs: { walk: { stride: 14, stance: 7, lift: 1 }, run: { stride: 24, stance: 8, lift: 2 }, front: 7, stand: [0, 6] },
  build(f, pose) {
    const { move } = pose, air = move === 'jump' || move === 'fall', sliding = move === 'slide', going = move === 'walk' || move === 'run', b = new Frame();
    // waddles by throwing its belly forward
    const push = going ? Math.round(wave({ ...pose, clock: pose.distance / (move === 'run' ? 24 : 14) + 0.001 }, 1) * 1.5) : 0, y = 2 - pose.stretch - Math.max(0, push) + (pose.thud > 0.4 ? 2 : 0);
    const low = air ? Math.round(pose.rise * -3) : 0;
    b.path([[-8 - push, 11 + low], [-3, 9 - Math.max(0, push)], [1, 7]], 5, 'a');
    b.path([[-9 - push, 12 + low], [-2, 12]], 2, 'c');
    b.path([[0, 7], [3, y + 3], [3, y - 1]], 7, 'a');
    b.path([[5, 9], [6, y + 5]], 4, 'l');
    // two flippers at the back, one in front
    for (const [i, dy] of [-2, 1].entries()) b.path([[-8 - push, 11 + low], [-12 - push, 11 + low + dy + Math.round(wave(pose, move === 'win' ? 4 : 0.8, i * 0.3))]], 2, i ? 'e' : 'd');
    for (let x = -12; x < 9; x++) if (!air && !sliding && b.get(x, 12)) b.set(x, 13, SHADE);
    const flip = move === 'win' || (move === 'idle' && now(pose, 4.2, 1)) ? Math.round(wave(pose, 4) * 2) - 2 : 0;
    b.path([[3, y + 7], [air ? -1 : 5 + push, air ? 9 : 11 + flip], [air ? -4 : 8 + push, (air ? 10 : 12) + flip]], 2, 'e');

    const hx = 2, hy = y - 7 + (move === 'run' ? 1 : 0);
    b.stamp(HEAD, hx, hy);
    for (const x of [hx + 1, hx + 5]) eye(b, x, hy + 1, 3, 3, moodOf(pose, 'open'), { look: [now(pose, 3.1, 0.9) && move === 'idle' ? 0 : 1, -1], pupil: [2, 2] });
    b.stamp(['n.n'], hx + 5, hy + 6);
    f.add(b);

    // the ball is still where it was, or already where it will be
    const ahead = pose.clock ? wave(pose, 0.31) * pose.glitch * 3 : 0, spin = Math.floor(pose.clock * 5 + pose.distance / 6) % 4;
    const bounce = pose.clock ? Math.round(Math.abs(wave(pose, 0.9)) * (move === 'idle' ? 2 : 1)) : 0;
    const by = Math.max(-13, hy - 5 - bounce) + pose.rise * pose.glitch * -5 + (pose.thud > 0 ? -pose.thud * 4 : 0);
    const ball = new Frame(), cy = Math.max(-13, by);
    // never so early that its front gets cut off: beside the box there is less room than above it
    const bx = Math.min(cy < -4.3 ? 11 : 8, hx + 6 + ahead - Math.max(0, pose.speed) * pose.glitch * 9 + slip(pose, 430, 5));
    ball.disc(bx, cy, 3.2, 'w');
    ball.stamp(spin === 0 ? ['ee.', 'ee.', '...'] : spin === 1 ? ['.ee', '.ee', '...'] : spin === 2 ? ['...', '.ee', '.ee'] : ['...', 'ee.', 'ee.'], Math.round(bx) - 1, Math.round(cy) - 1);
    ball.outline(99);
    f.add(ball);
  },
  // the ball has not heard yet
  scatter: (x, y, a, b) => (y < -8 ? { wait: 0.24, vx: 0, vy: 0, fall: 190, stay: 0.4 } : { wait: b * 0.05, vx: (x + 1) * 3, vy: -6 - a * 8, fall: 70 }),
};
