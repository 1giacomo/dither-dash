import type { Creature } from '../creature';
import { Frame } from '../frame';
import { COAT } from './coat';
import { eye, moodOf, slip, wave } from './kit';

/** A flamingo with perfect posture. It tips over a little further every second, and has never noticed. */
const BODY = [
  '......aaaaa.',
  '...aaaaaaaaa',
  'c.aaaaaaaaaa',
  'eddaaaaaaaaa',
  '.eeddbaaaab.',
  '...eedcbb...',
];
const HEAD = ['.aaa....', 'aaaaa...', 'aaaaaaa.', 'aaaaalll', '.aaa.lnn', '......nn'];

export const tilt: Creature = {
  id: 'tilt', name: 'Tilt', ...COAT.flamingo, offset: 3.1, back: 6, onWall: 4,
  dance: { tempo: 1.5, steps: ['limbo', 'spin', 'sway', 'headstand'] },
  legs: { walk: { stride: 20, stance: 10, lift: 4 }, run: { stride: 34, stance: 10, lift: 6 }, front: 8, stand: [3, 3] },
  build(f, pose) {
    const { move } = pose, air = move === 'jump' || move === 'fall', sliding = move === 'slide', posing = move === 'idle' || move === 'win' || move === 'hurt';
    const t = pose.clock % 4, over = move === 'idle' ? -Math.round(pose.glitch * Math.min(7, t * t * 0.55)) : Math.round(pose.lean * 0.7);
    const up = pose.bob + pose.stretch - (pose.thud > 0.4 ? 3 : 0), hy = 6 - up;

    // knees that bend the wrong way
    const feet = sliding ? [{ x: 11, lift: 1 }, { x: 11, lift: 7 }] : air ? [{ x: -4, lift: move === 'jump' ? 0 : 3 }, { x: -2, lift: move === 'jump' ? -2 : 1 }] : pose.feet;
    for (const [i, foot] of feet.entries()) {
      const letter = i ? 'c' : 'e', hip = 2 + i * 2;
      if (posing && !i) { f.path([[hip, hy], [hip - 3, hy + 3], [hip + 1, hy + 4]], 1, letter); continue; }
      f.path([[hip, hy], [(hip + foot.x) / 2 - 2 - (foot.lift > 2 ? 1 : 0), (hy + 13 - foot.lift) / 2], [foot.x, 13 - foot.lift]], 1, letter);
      f.stamp([i ? 'aaa' : 'eee'], foot.x, 13 - foot.lift);
    }

    const b = new Frame();
    if (air || move === 'win') b.path([[2, 3 - up], [-3, 1 - up - Math.round((pose.rise || wave(pose, 2)) * 5)], [-8, 2 - up - Math.round((pose.rise || wave(pose, 2)) * 8)]], 3, 'd');
    b.stamp(BODY, -3, 1 - up);
    // the neck is delivered in pieces
    const bow = move === 'run' ? 3 : 0, neck: [number, number][] = [[7, 2], [9, 0], [8, -3], [5 + bow, -5], [4 + bow, -8], [6 + bow, -11]];
    for (let i = 1; i < neck.length; i++) {
      const off = slip(pose, 200 + i, 4), [x0, y0] = neck[i - 1]!, [x1, y1] = neck[i]!;
      b.path([[x0 + off, y0 - up], [x1 + off, y1 - up]], 2, 'a');
    }
    const hx = 5 + bow, top = -14 - up + (pose.thud > 0.4 ? 1 : 0);
    b.stamp(HEAD, hx, top);
    eye(b, hx + 1, top + 1, 3, 3, moodOf(pose, 'half'), { look: [1, pose.rise > 0 ? 1 : 0], pupil: [1, 2], lid: 'c' });
    b.lean(13, over);
    f.add(b);
  },
  // folds up from the top, still convinced
  scatter: (_x, y, a) => ({ wait: Math.max(0, 14 + y) * 0.006, vx: -20 - Math.max(0, 13 - y) * 1.6 + a * 6, vy: 0, fall: Math.max(0, 13 - y) * 16 }),
};
