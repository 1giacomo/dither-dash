import type { Creature } from '../creature';
import { Frame, INK } from '../frame';
import { COAT } from './coat';
import { chain, eye, moodOf, now, slip, wave } from './kit';

/** A balloon on a very short string. Knows where it is, give or take a rounding error. */
export const float: Creature = {
  id: 'float', name: 'Float', ...COAT.balloon, offset: 105.7, back: 2, onWall: 3,
  dance: { tempo: 1.3, steps: ['float', 'squash', 'sway', 'spin'] },
  legs: { walk: { stride: 14, stance: 7, lift: 1 }, run: { stride: 24, stance: 8, lift: 2 }, front: 6, stand: [1, 6] },
  build(f, pose) {
    const { move } = pose, air = move === 'jump' || move === 'fall', b = new Frame();
    // 0.1 + 0.2 = 0.30000000000000004, and that adds up
    const error = pose.clock ? Math.round(wave(pose, 0.23) * pose.glitch * 1.6) + slip(pose, 610, 3) : 0;
    const cx = 5 - Math.round(pose.speed) + Math.max(-1, Math.min(0, error)), cy = 2 - pose.stretch - (pose.clock ? Math.round(wave(pose, 0.4) * 0.9 + 0.5) : 0) + (pose.thud > 0.4 ? 3 : 0) + (move === 'jump' ? 1 : 0);
    const flat = pose.thud > 0.4 ? 1 : 0;
    for (let row = -8; row <= 7; row++) {
      // wide at the top, pointed at the bottom
      const u = row < 0 ? row / 7.4 : row / 7.8, half = (6.7 + flat) * Math.sqrt(Math.max(0, 1 - u * u)) * (row > 2 ? 1 - (row - 2) * 0.045 : 1);
      if (half < 0.8) continue;
      for (let x = Math.round(cx - half); x <= Math.round(cx + half); x++) b.stamp([row > 5 ? 'd' : row > 2 ? 'b' : x > cx + half - 2 ? 'b' : 'a'], x, cy + row);
    }
    b.stamp(['.ww', 'ww.', 'w..', 'w..'], cx - 5, cy - 5);
    b.stamp(['.e.', 'eee'], cx - 1, cy + 7);
    const mood = moodOf(pose, 'open'), look: [number, number] = [move === 'idle' && now(pose, 5, 1.7) ? -1 : 1, move === 'idle' && now(pose, 3.1, 0.9) ? 1 : air ? pose.rise : 0];
    eye(b, cx - 3, cy - 2, 4, 4, mood, { look, pupil: [2, 2] }); eye(b, cx + 2, cy - 2, 4, 4, mood, { look, pupil: [2, 2] });
    b.stamp(move === 'win' ? ['n..n', '.nn.'] : air ? ['.nn', '.nn'] : ['nnn'], cx, cy + 3);
    // the string holds a pebble, not the other way round
    const px = move === 'slide' ? 6 : 3 - Math.round(pose.speed * 5), py = air ? 13 + Math.round(pose.rise * -1.5) : 11;
    const string = chain(cx + 0.5, cy + 9, 4, 1, i => -1.5 + 0.8 * wave(pose, 0.7, -i * 0.2));
    f.path([...string.slice(0, 3), [px + 2, Math.min(13, py)]], 1, 'w');
    if (!air) f.stamp(['.eee.', 'eeeee', 'eeeee'], px, py); else f.stamp(['.eee.', 'eeeee', '.eee.'], px, Math.min(15, py));
    f.add(b);
    // where it should be, to fifteen decimal places
    if (pose.glitch > 0.3 && pose.clock) f.ghost(b, -3 - Math.abs(error), -1, 0.35);
    if (move === 'fall') f.set(cx, cy - 9, INK);
  },
  // lets go of everything
  scatter: (x, y, a, b) => (y > 10 ? { wait: 0.2, vx: 0, vy: 0, fall: 60 } : { wait: 0, vx: (x - 4) * 7 + (a - 0.5) * 16, vy: (y - 2) * 7, fall: 20 + b * 20 }),
};
