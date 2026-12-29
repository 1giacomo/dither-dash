import type { Creature } from '../creature';
import { Frame } from '../frame';
import { footAt } from '../pose';
import { COAT } from './coat';
import { eye, moodOf, now, slip, wave } from './kit';

/** A furry spider that only wants to be hugged. The number of its legs is an estimate. */
export const crawl: Creature = {
  id: 'crawl', name: 'Crawl', ...COAT.spider, offset: 44.5, back: 3,
  dance: { tempo: 2.0, steps: ['step', 'cheer', 'wave', 'twist'] },
  legs: { walk: { stride: 12, stance: 6, lift: 2 }, run: { stride: 20, stance: 7, lift: 3 }, front: 6, stand: [0, 6] },
  build(out, pose) {
    const { move } = pose, f = new Frame(), sliding = move === 'slide', air = move === 'jump' || move === 'fall', going = move === 'walk' || move === 'run';
    const cy = 6 - pose.bob - pose.stretch + (pose.thud > 0.4 ? 3 : 0) + (move === 'run' ? 1 : 0), cx = 5;
    // counted again every second
    const legs = pose.clock ? 6 + Math.round(wave({ ...pose, clock: Math.floor(pose.clock * 1.3) + 0.5 }, 0.381) * pose.glitch * 2.4) : 6;
    const gait = move === 'run' ? { stride: 20, stance: 7, lift: 4 } : { stride: 12, stance: 6, lift: 2 };
    const hug = (move === 'idle' && now(pose, 5, 1.6)) || move === 'win';
    for (let i = 0; i < legs; i++) {
      const u = i / Math.max(1, legs - 1), out = (u - 0.5) * 2, home = Math.round(-1 + out * 13), foot = going ? footAt(pose.distance + (i % 2) * (gait.stride / 2) + i, gait, home + 3) : { x: home, lift: 0 };
      const letter = i % 2 ? 'e' : 'b', hip: [number, number] = [2 + out * 3, cy], lift = air ? (move === 'jump' ? -2 : 5) : foot.lift;
      // two arms wide open. Nobody ever comes
      if (hug && i >= legs - 2) { const far = legs - 1 - i; f.path([hip, [8 + far, cy - 6], [13 - far * 4, cy - 12 + Math.round(wave(pose, 2, far * 0.4))]], 1, far ? 'e' : 'b'); continue; }
      const high = cy - 3 - Math.abs(out) * 5 + (air ? pose.rise * -3 : 0) - (pose.thud > 0.4 ? 3 : 0);
      f.path([hip, [hip[0] + (foot.x - hip[0]) * 0.62, high], [foot.x, 13 - lift]], 1, letter);
    }
    const b = new Frame();
    b.disc(-3 - pose.drag * 0.6, cy - 1 + Math.round(wave(pose, 1.2) * 0.6), 4.4, 'c', 'e');
    b.stamp(['l.l', '.l.', 'l.l'], -5 - Math.round(pose.drag * 0.6), cy - 3);
    b.disc(cx, cy, 5.2, 'a', 'b');
    // fur
    for (const [x, y] of [[-3, -5], [0, -6], [3, -5], [-5, 3], [4, 4]] as const) b.stamp(['a'], cx + x, cy + y);
    const mood = moodOf(pose, 'open'), look: [number, number] = [move === 'idle' && now(pose, 3.7, 1.2) ? -1 : 1, air ? pose.rise : hug ? -1 : 0];
    for (const x of [cx - 4, cx + 1]) eye(b, x, cy - 1, 4, 4, mood, { look, pupil: [2, 2] });
    // the small ones blink whenever they like
    for (const [i, x] of [cx - 4, cx - 1, cx + 1, cx + 3].entries()) if (!now(pose, 1.9 + i * 0.4, 0.25)) b.stamp([i % 3 ? 'wn' : 'nw'], x + slip(pose, 360 + i, 2), cy - 4 + (i % 3 ? 0 : 1));
    b.stamp(mood === 'happy' ? ['n..n', '.nn.'] : ['.nn.'], cx - 2, cy + 3);
    f.add(b);
    out.add(sliding ? f.ontoWall() : f);
  },
  cheer: age => ({ up: age < 0.8 ? Math.round(Math.abs(Math.sin(age * 11.8)) * 4) : 0, facing: 1, stretch: 0 }),
  // the legs walk off on their own
  scatter: (x, y, a, b) => (Math.hypot(x - 1, y - 4) > 8 ? { wait: 0, vx: x < 1 ? -34 - a * 6 : 34 + a * 6, vy: 0, fall: 0, stay: 0.2 } : { wait: 0.06, vx: (x - 2) * 1.5, vy: -4 - b * 6, fall: 100 }),
};
