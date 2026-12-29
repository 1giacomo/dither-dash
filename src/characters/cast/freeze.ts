import { noise } from '../../design/glitch';
import type { Creature } from '../creature';
import { Frame, INK, NIGHT, SHADE } from '../frame';
import { COAT } from './coat';
import { eye, mod, now, slip, wave, type Mood } from './kit';

/** A penguin that stopped responding, in the middle of a wave. Slides on regardless. */
const BIRD = [
  '...eeeeee...',
  '..eeeeeeee..',
  '.eeeeeeeeee.',
  '.eeeeeeeeee.',
  '.eeeeeeeeee.',
  '.eeeeeeeeee.',
  '.eeeebbbeee.',
  'e.eewwwweee.',
  'eeewwwwwweee',
  '.eewwwwwwe.e',
  '..ewwwwwwe..',
  '..eewwwwee..',
  '...bb..bb...',
];
const W = 16, H = 17;

export const freeze: Creature = {
  id: 'freeze', name: 'Freeze', ...COAT.ice, offset: 160.3, back: 1, onWall: 0,
  dance: { tempo: 1.3, steps: ['twist', 'windmill', 'step', 'limbo'] },
  legs: { walk: { stride: 20, stance: 10, lift: 1 }, run: { stride: 30, stance: 10, lift: 1 }, front: 7, stand: [0, 6] },
  build(f, pose) {
    const { move } = pose, air = move === 'jump' || move === 'fall', x = -5, y = 14 - H, b = new Frame();
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      if ((i === 0 || i === W - 1) && (j === 0 || j === H - 1)) continue;
      b.stamp([i === W - 1 || j === H - 1 ? 'c' : i > W - 4 && j > 8 ? 'b' : 'a'], x + i, y + j);
    }
    // what is in the ice is a picture of a moment ago, and it doesn't hold still in there
    const bird = new Frame(), beat = Math.floor(pose.clock * 6), dx = Math.round(Math.max(-1, Math.min(1, -pose.speed * 1.4 + 0.6 * wave(pose, 0.2)))), dy = Math.round(pose.rise * -1.4) + (pose.thud > 0.4 ? 1 : 0);
    bird.stamp(BIRD, x + 2 + dx, y + 2 + dy);
    const mood: Mood = move === 'hurt' ? 'dead' : move === 'win' ? 'happy' : pose.blink ? 'half' : 'open', look: [number, number] = [move === 'idle' && now(pose, 3.6, 1.6) ? -1 : 1, air ? pose.rise : 0];
    const seen = mood === 'open' || mood === 'half';
    for (const ex of [x + 4 + dx, x + 8 + dx]) {
      bird.stamp(['wwww', 'wwww', 'wwww', 'wwww'], ex, y + 4 + dy);
      eye(bird, ex, y + 4 + dy, seen ? 4 : 3, seen ? 4 : 3, mood, { look, pupil: [2, 2] });
    }
    if (pose.clock) for (let i = 0; i < 3; i++) if (noise(beat, 871 + i) < pose.glitch * 0.4) {
      const row = y + 9 + Math.floor(noise(beat, 874 + i) * 5);
      bird.slip(row, row + 1 + (i % 2), noise(beat, 877 + i) < 0.5 ? -2 : 2);
    }
    bird.each((px, py, v) => { if (px > x && px < x + W - 1 && py > y && py < y + H - 1) b.set(px, py, v); });
    // light on the corners
    b.stamp(['.ww', 'w..', 'w..'], x + 1, y + 1);
    b.stamp(['..w', '.w.', 'w..'], x + W - 5, y + H - 6);
    // cracks: from the landing, and from thinking about it
    const cracked = pose.thud > 0.2 || move === 'hurt' || (pose.glitch > 0.1 && now(pose, 4.9, 0.9));
    if (cracked) { b.line(x + 11, y, x + 9, y + 4, NIGHT); b.line(x + 9, y + 4, x + 12, y + 7, NIGHT); b.line(x + 9, y + 4, x + 6, y + 5, NIGHT); b.set(x + 5, y + 4, NIGHT); }
    // tips a little, back and forth
    const sway = move === 'run' || move === 'skid' ? -2 : move === 'walk' ? Math.round(Math.sin((pose.distance / 20) * Math.PI * 2)) : 0;
    b.lean(13, Math.min(0, sway) || (pose.lean > 2 ? 1 : 0));
    b.slip(y + 11, y + 13, slip(pose, 881, 3));
    f.add(b);
    if (move === 'slide') return;
    // thaws at the edges. It won't be enough
    if (pose.clock) for (let i = 0; i < 2; i++) {
      const u = mod(pose.clock * 0.5 + i * 0.5, 1), px = x - 2 - i * 2;
      if (!air) f.stamp([i ? 'aa' : 'aaa'], px, 13);
      if (u > 0.3 && Math.abs(pose.speed) < 0.1) f.stamp(['w', 'a'], x - 1 - i, Math.round(y + 3 + u * 9));
    }
    // scratches in the floor
    if (Math.abs(pose.speed) > 0.1 && !air) for (let i = 0; i < 5; i++) f.set(x - 3 - mod(i * 5 + pose.distance, 14), 13 - (i % 3), i % 2 ? INK : SHADE);
  },
  // spins on the spot, can't do anything else
  cheer: age => ({ up: 0, facing: age < 0.9 && Math.floor(age * 8) % 2 ? -1 : 1, stretch: 0 }),
  // out at last
  scatter: (x, y, a, b) => { const chip = ((x + 40) >> 2) * 3 + ((y + 40) >> 1); return { wait: 0, vx: (x - 2) * 5 + ((chip % 5) - 2) * 6, vy: -20 - (chip % 4) * 8 + a * 4, fall: 150 + b * 10 }; },
};
