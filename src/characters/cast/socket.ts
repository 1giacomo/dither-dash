import type { Creature } from '../creature';
import { Frame } from '../frame';
import { COAT } from './coat';
import { eye, mod, moodOf, now, slip, wave } from './kit';

/** A left sock. Has been looking for a connection since the last wash. */
export const socket: Creature = {
  id: 'socket', name: 'Socket', ...COAT.sock, offset: 84.4, back: 2, onWall: 2,
  dance: { tempo: 1.8, steps: ['wave', 'limbo', 'hop', 'chorus'] },
  legs: { walk: { stride: 14, stance: 7, lift: 1 }, run: { stride: 24, stance: 8, lift: 2 }, front: 7, stand: [0, 6] },
  build(f, pose) {
    const { move } = pose, air = move === 'jump' || move === 'fall', sliding = move === 'slide', going = move === 'walk' || move === 'run', b = new Frame();
    // like a caterpillar: toe forward, heel after it
    const stride = move === 'run' ? 24 : 14, u = going ? mod(pose.distance, stride) / stride : 0, pull = going ? Math.round((1 - Math.cos(u * Math.PI * 2)) * (move === 'run' ? 2.5 : 1.6)) : 0;
    const low = air ? Math.round(pose.rise * -2) : 0, heel = -1 + pull, up = pull > 1 && !air ? 1 : 0, y = -5 - pose.stretch - pull + (pose.thud > 0.4 ? 3 : 0);
    const sway = Math.round(wave(pose, 0.35) * 0.8 - pose.drag * 0.7), neck = heel + 1 + sway;
    // foot
    if (air || sliding) b.path([[1, 9], [5, 10 + low], [8, 10 + low * 2]], 5, 'a');
    else { b.path([[heel, 9], [4 + (pull >> 1), 9 - up], [7, 9]], 5, 'a'); b.path([[heel, 13], [heel + 3, 13]], 1, 'c'); }
    // leg of the sock, floppy at the top
    b.path([[heel, 9], [heel, 4], [neck - Math.round(pose.speed), y + 3]], 7, 'a');
    // heel and toe were knitted from something else
    b.path([[heel - 1, 10], [heel, 11]], 3, 'e');
    if (!air && !sliding) b.path([[9, 9], [9, 11]], 3, 'e'); else b.path([[9, 10 + low * 2], [9, 12 + low * 2]], 3, 'e');
    for (let x = -14; x < 14; x++) for (let k = 14; k < 20; k++) b.set(x, k, 0);
    // stripes that don't line up any more
    for (let i = 0; i < 2; i++) {
      const row = y + 9 + i * 3, off = pose.glitch > 0.1 ? slip(pose, 540 + i, 4) : 0;
      for (let x = -14; x < 14; x++) if (b.get(x, row) && row < 9) b.stamp(['w'], x, row);
      if (off) b.slip(row, row + 1, off);
    }
    // the cuff
    const cx = neck - Math.round(pose.speed) - 1, open = move === 'win' || air ? 1 : 0;
    b.stamp(['wwwwwwwww', 'wlwlwlwlw', 'wlwlwlwlw'], cx - open, y);
    b.stamp(['nnnnnnn'], cx + 1 - open, y);
    const mood = moodOf(pose, 'open'), searching = move === 'idle' && now(pose, 4.4, 2.2) ? (now(pose, 4.4, 1.1) ? -1 : 1) : 1;
    for (const x of [cx + 1, cx + 5]) eye(b, x, y + 4, 3, 4, mood, { look: [searching, air ? pose.rise : 0], pupil: [2, 2] });
    f.add(b);
    // a loose thread, longer every time you look
    const thread = 3 + Math.round((pose.clock % 6) * pose.glitch);
    f.path(Array.from({ length: thread }, (_, i) => [cx - 1 - i * 1.5, y + 2 + i * 0.9 + 1.4 * wave(pose, 0.9, -i * 0.13)] as const), 1, 'b');
  },
  // unravels from the top
  scatter: (x, y, a) => ({ wait: Math.max(0, y + 8) * 0.012, vx: -20 - a * 30, vy: (a - 0.5) * 30 + x * 0.1, fall: 30 }),
};
