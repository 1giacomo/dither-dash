import { leg, type Creature } from '../creature';
import { Frame, INK, MAIN, NIGHT, SHADE } from '../frame';
import { COAT } from './coat';
import { eye, moodOf, now, slip, wave, type Mood } from './kit';

/** A small thundercloud. Everything is stored in it, and it can't hold it back. */
export const cloud: Creature = {
  id: 'cloud', name: 'Cloud', ...COAT.cloud, offset: 47.9, back: 3, onWall: 3,
  dance: { tempo: 1.4, steps: ['float', 'squash', 'stomp', 'wave'] },
  legs: { walk: { stride: 14, stance: 7, lift: 2 }, run: { stride: 26, stance: 8, lift: 4 }, front: 7, stand: [1, 6] },
  build(f, pose) {
    const { move } = pose, air = move === 'jump' || move === 'fall', sliding = move === 'slide', win = move === 'win';
    const y = 1 - pose.bob - pose.stretch + (pose.thud > 0.4 ? 3 : 0), flash = pose.glitch > 0.1 && !win && now(pose, 3.4, 0.24);
    // rain, always a little to one side of where it is
    if (pose.clock && !win) {
      const drops = Math.round(pose.glitch * (move === 'fall' ? 12 : 8));
      for (let i = 0; i < drops; i++) {
        const u = (pose.clock * 1.7 + i / drops) % 1, x = Math.round(-9 + ((i * 7) % 10) * 0.9 - pose.drag * u * 2), dy = y + 5 + u * (air ? 14 : 13 - y - 5);
        if (i === 1 || i === 4) f.stamp(['w', 'e'], x, dy); else { f.set(x, Math.round(dy), SHADE); f.set(x, Math.round(dy) - 1, i % 2 ? MAIN : SHADE); }
      }
    }
    leg(f, 2, y + 4, sliding ? { x: 8, lift: 1 } : pose.feet[0], ['eee'], 1, SHADE);
    leg(f, 6, y + 4, sliding ? { x: 8, lift: 5 } : pose.feet[1], ['eee'], 1, SHADE);
    if (flash) f.path([[-1, y + 5], [-4, y + 8], [-1, y + 9], [-5, 13]], 2, 'w');

    const b = new Frame(), late = pose.speed * pose.glitch * 3;
    // four puffs that travel together, more or less
    for (const [i, [x, dy, r]] of ([[-4, 1, 4.4], [9, 1, 4], [0, -4, 4.8], [6, -5, 5], [3, 0, 5.6]] as const).entries()) {
      const breath = 0.5 * wave(pose, 0.5, i * 0.21), off = i < 2 || i === 2 ? late * (i ? 0.4 : 1) : 0;
      b.disc(x - Math.max(0, off) + (i < 4 ? slip(pose, 380 + i, 3) : 0), y + dy, r + breath, 'a', 'b');
    }
    for (let x = -12; x < 16; x++) for (let k = 5; k < 9; k++) b.set(x, y + k, 0);
    for (let x = -12; x < 16; x++) for (const k of [3, 4]) if (b.get(x, y + k) && (k > 3 || x % 2)) b.set(x, y + k, SHADE);
    b.stamp(['..www', '.w...'], 4, y - 9); b.stamp(['.ww', 'w..'], -3, y - 7);
    const mood: Mood = moodOf(pose, now(pose, 5, 1.3) ? 'half' : 'angry', 'open');
    for (const [i, x] of [0, 6].entries()) eye(b, x, y - 2, 4, 4, mood, { look: [1, air ? pose.rise : 0], pupil: [2, 2], nose: i ? -1 : 1, lid: 'c' });
    b.stamp(win ? ['n..n', '.nn.'] : ['.nn.', 'n..n'], 3, y + 2);
    // for a moment you see the picture behind the picture
    if (flash) b.each((x, yy, v) => b.set(x, yy, v === MAIN ? INK : v === SHADE ? MAIN : v === INK ? NIGHT : v === NIGHT ? INK : v));
    f.add(b);
  },
  cheer: age => ({ up: Math.round(7 * Math.sin(Math.min(1, age / 0.88) * Math.PI)), facing: 1, stretch: 0 }),
  // rains itself out
  scatter: (_x, y, a, b) => ({ wait: a * 0.3, vx: 0, vy: 0, fall: 130 + b * 60 - y }),
};
