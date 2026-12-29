import { noise } from '../../design/glitch';
import { leg, type Creature } from '../creature';
import { Frame, INK, MAIN, NIGHT, SHADE } from '../frame';
import { COAT } from './coat';
import { eye, now, slip, wave, type Mood } from './kit';

/** A curious fish on its first trip ashore, in its own bowl. The water has other plans. */
const FISH = [
  '....aaa..',
  'a..aaaaa.',
  'aaaaaaaaa',
  'aaaaaaaaa',
  'a..aaaaa.',
  '....aaa..',
];

export const leak: Creature = {
  id: 'leak', name: 'Leak', ...COAT.goldfish, offset: 25.8, back: 3,
  dance: { tempo: 1.6, steps: ['wave', 'step', 'sway', 'hop'] },
  legs: { walk: { stride: 16, stance: 8, lift: 2 }, run: { stride: 30, stance: 9, lift: 4 }, front: 7, stand: [1, 6] },
  build(f, pose) {
    const { move } = pose, air = move === 'jump' || move === 'fall', sliding = move === 'slide', r = 6.6;
    const cx = (sliding ? 2 : 4.5) + Math.min(2, pose.lean), cy = 1 - pose.bob - pose.stretch + (pose.thud > 0.4 ? 1 : 0);
    leg(f, 2, 7, sliding ? { x: 7, lift: 1 } : pose.feet[0], ['aaa'], 1, MAIN);
    leg(f, 7, 7, sliding ? { x: 7, lift: 5 } : pose.feet[1], ['aaa'], 1, MAIN);

    const lip = Math.ceil(cy - r + 2) - 2;
    // the surface leans the wrong way, and with enough glitch it forgets which way is down
    const b = new Frame();
    const tip = -pose.speed * 0.45 + (pose.clock ? wave(pose, 0.6) * (0.08 + pose.glitch * 0.18) : 0) + (now(pose, 4.4, 0.35) ? pose.glitch * 1.2 : 0);
    const level = cy - 3.6 + pose.rise * 3 + pose.thud * 2;
    for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      const d = Math.hypot(x - cx, y - cy);
      if (d > r + 0.2 || y < lip + 2) continue;
      const surface = level + tip * (x - cx);
      b.set(x, y, d > r - 0.9 ? INK : y < surface ? NIGHT : y < surface + 1 ? INK : SHADE);
    }
    // the rim
    for (let x = Math.round(cx - 6); x <= Math.round(cx + 5); x++) b.set(x, lip, INK);
    for (let x = Math.round(cx - 5); x <= Math.round(cx + 4); x++) b.set(x, lip + 1, x < cx - 4 || x > cx + 3 ? INK : NIGHT);

    // the passenger: looks out in front, then out of the back window
    const turned = move === 'idle' && now(pose, 5.4, 2.2), fish = new Frame();
    const swimX = Math.round(cx - 4 + (move === 'idle' ? wave(pose, 0.35) * 0.9 : pose.speed)) + slip(pose, 160, 3), swimY = Math.round(cy - 1 - pose.rise * 1.5 + wave(pose, 0.8) * 0.7);
    fish.stamp(FISH, swimX, swimY);
    if (pose.clock && Math.floor(pose.clock * 6) % 2) fish.stamp(['x', '.', '.', '.', '.', 'x'], swimX, swimY);
    const mood: Mood = move === 'hurt' ? 'dead' : move === 'win' ? 'happy' : pose.blink ? 'shut' : air || sliding ? 'wide' : 'open';
    eye(fish, swimX + 5, swimY + 1, 3, 3, mood, { look: [1, air ? pose.rise : 0], pupil: [2, 2] });
    fish.stamp(['nn'], swimX + 6, swimY + 4);
    fish.each((x, y, value) => {
      const at = turned ? 2 * swimX + 8 - x : x;
      if (Math.hypot(at - cx, y - cy) < r - 0.6) b.set(at, y, value);
    });
    f.add(b);

    // it gets out one pixel at a time
    if (pose.clock) {
      const drops = Math.round(pose.glitch * 6);
      for (let i = 0; i < drops; i++) {
        const t = (pose.clock * 1.3 + i / drops) % 1, side = noise(Math.floor(pose.clock * 1.3 + i / drops), i) < 0.5 ? -1 : 1;
        const x = Math.round(cx + side * (r - 1 + t * 2) - pose.drag * t * 1.5), y = Math.round(cy + 3 + t * t * (11 - cy));
        f.set(x, y, i % 3 ? SHADE : INK);
      }
      if (move === 'idle') for (let i = 0; i < Math.round(pose.glitch * 5); i++) { f.set(-2 - i, 13, i % 2 ? INK : SHADE); if (i < 3) f.set(10 + i, 13, SHADE); }
    }
  },
  cheer: age => ({ up: age < 0.8 ? Math.round(Math.sin((age / 0.8) * Math.PI) * 6) : 0, facing: 1, stretch: 0 }),
  // glass first, then water, and the fish has to think about it
  scatter: (x, y, a, b) => {
    const d = Math.hypot(x - 4.5, y - 1);
    return d > 5.5 ? { wait: 0, vx: (x - 4.5) * 5, vy: (y - 1) * 4 - 12, fall: 70 }
      : d < 3.6 ? { wait: 0.22, vx: 4, vy: -26, fall: 90, stay: 0.2 } : { wait: 0.04, vx: (x - 4.5) * 2 + (a - 0.5) * 8, vy: b * 6, fall: 90 };
  },
};
