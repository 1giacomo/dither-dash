import { leg, type Creature } from '../creature';
import { Frame, SHADE } from '../frame';
import { COAT } from './coat';
import { eye, moodOf, now, slip } from './kit';

/** An alarm clock. Always exact, only never about now. Its hands are its moustache. */
export const tick: Creature = {
  id: 'tick', name: 'Tick', ...COAT.clock, offset: 102.6, back: 3, onWall: 3,
  dance: { tempo: 2.0, steps: ['robot', 'sway', 'twist', 'windmill'] },
  legs: { walk: { stride: 14, stance: 7, lift: 1 }, run: { stride: 26, stance: 8, lift: 3 }, front: 8, stand: [0, 7] },
  build(f, pose) {
    const { move } = pose, air = move === 'jump' || move === 'fall', sliding = move === 'slide';
    // goes off at the wrong time, every time
    const ringing = move === 'win' || (pose.clock > 0 && pose.glitch > 0.1 && (move === 'idle' ? now(pose, 4.6, 1.1) : pose.thud > 0.2)), shake = ringing && pose.clock ? (Math.floor(pose.clock * 22) % 2 ? 1 : -1) : 0;
    const cx = 4.5, cy = 4 - pose.bob - pose.stretch + (pose.thud > 0.4 ? 1 : 0), b = new Frame();
    leg(f, 2, 10, sliding ? { x: 8, lift: 0 } : pose.feet[0], ['eee', 'eee'], 1, SHADE);
    leg(f, 7, 10, sliding ? { x: 8, lift: 4 } : pose.feet[1], ['eee', 'eee'], 1, SHADE);
    // two bells and the hammer between them
    b.disc(-0.5, cy - 7 + (shake > 0 ? 1 : 0), 3, 'a', 'c'); b.disc(9.5, cy - 7 + (shake < 0 ? 1 : 0), 3, 'a', 'c');
    b.path([[4, cy - 7], [4 + shake * 2, cy - 10]], 2, 'e');
    b.disc(cx, cy, 7.3, 'a', 'c');
    b.disc(cx, cy, 5.7, 'w');
    for (const [x, y] of [[4, 5], [9, 1], [-1, 1]] as const) b.stamp(['e'], x, cy + y);
    const mood = moodOf(pose, ringing ? 'wide' : 'open'), look: [number, number] = [ringing ? 0 : 1, air ? pose.rise : 0];
    eye(b, 0, cy - 4, 4, 4, mood, { look, pupil: [2, 3] }); eye(b, 6, cy - 4, 4, 4, mood, { look, pupil: [2, 3] });
    // one hand runs, the other one has its doubts and goes back
    const long = pose.clock ? Math.floor(pose.clock * 4) / 4 : 0, jump = slip(pose, 600, 3);
    const hand = (angle: number, length: number, thick: number): void => b.path([[cx - 0.5, cy + 1.5], [cx - 0.5 + Math.cos(angle) * length, cy + 1.5 + Math.sin(angle) * length]], thick, 'n');
    hand(0.35 + 0.5 * Math.sin(long * 2.1) + jump, 4, 1);
    hand(Math.PI - 0.35 - 0.5 * Math.sin(long * (1 + pose.glitch * 3)), 4, 1);
    b.stamp(['nn'], 4, cy + 1);
    // time stands still, but only in the middle
    b.slip(cy + 3, cy + 5, slip(pose, 601, 4));
    b.lean(12, Math.min(2, pose.lean));
    f.add(b, shake);
    if (ringing) for (const [dx, dy] of [[-7, -5], [-8, -1], [-6, -9]] as const) f.stamp(['ww'], dx, cy + dy + (shake > 0 ? 1 : 0));
  },
  // runs down, second by second
  scatter: (x, y, a) => { const s = Math.floor(((Math.atan2(y - 4.5, x - 4.5) / Math.PI + 1) / 2) * 12); return { wait: s * 0.022, vx: (x - 4.5) * 3, vy: (y - 4.5) * 3, fall: 50 + a * 20 }; },
};
