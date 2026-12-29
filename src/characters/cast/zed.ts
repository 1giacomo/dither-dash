import { leg, type Creature } from '../creature';
import { Frame, SHADE } from '../frame';
import { COAT } from './coat';
import { eye, layer, moodOf, now, wave } from './kit';

/** A hamster that was stopped but never went away. Brains don't fit in its cheeks. It has tried. */
export const zed: Creature = {
  id: 'zed', name: 'Zed', ...COAT.undead, offset: 163.6, back: 2, onWall: 2,
  dance: { tempo: 1.1, steps: ['stomp', 'sway', 'robot', 'limbo'] },
  legs: { walk: { stride: 14, stance: 9, lift: 1 }, run: { stride: 22, stance: 9, lift: 3 }, front: 7, stand: [0, 6] },
  build(f, pose) {
    const { move } = pose, air = move === 'jump' || move === 'fall', sliding = move === 'slide', cx = 3.5, cy = 5.5 - pose.bob - pose.stretch + (pose.thud > 0.4 ? 1 : 0);
    const [back, front] = sliding ? [{ x: 8, lift: 0 }, { x: 8, lift: 4 }] : pose.feet;
    // one foot is dragged along
    leg(f, 2, 11, { x: back.x - (move === 'walk' || move === 'run' ? 2 : 0), lift: air || sliding ? back.lift : 0 }, ['eeee'], 1, SHADE);
    leg(f, 7, 11, front, ['aaa'], 1, SHADE);
    const b = new Frame(), groan = wave(pose, 0.35);
    b.disc(-2, cy - 5.5, 2.3, 'a', 'b'); b.disc(-2, cy - 5, 1, 'e');
    // half an ear is enough
    b.disc(8.5, cy - 5.5, 2, 'a'); b.stamp(['xxx', '.xx'], 9, Math.round(cy - 8));
    b.disc(cx, cy, 7, 'a', 'b');
    // what it is about: open at the top
    const top = Math.round(cy - 7);
    b.stamp(['.wwwww.', 'wewewew', 'nnnnnnn'], 0, top - (now(pose, 2.7, 0.3) ? 1 : 0));
    // cheeks, one of them full of something
    b.disc(-1, cy + 3, 2.4, 'l'); b.disc(8, cy + 3, 2, 'l');
    const mood = moodOf(pose, 'wide', 'wide'), ey = Math.round(cy) - 4, drop = pose.glitch > 0.1 && (now(pose, 4.3, 1.2) || pose.thud > 0.4) ? 4 : 0;
    eye(b, -2, ey, 5, 5, mood, { look: [groan, -0.6] });
    // the right eye is on loan
    if (drop) { b.stamp(['nnn', 'nnn', 'nnn'], 6, ey + 1); b.path([[7, ey + 2], [7, ey + 1 + drop]], 1, 'w'); }
    eye(b, 6, ey + 1 + drop, 3, 3, mood, { look: [1, 1] });
    b.stamp(move === 'win' ? ['nnnnn', 'nwnwn', '.nnn.'] : ['nnnnn', '.w.w.'], 2, Math.round(cy) + 2);
    b.stamp(['e.e.e', '.eee.', 'e.e.e'], 1, Math.round(cy) + 5);
    layer(f, b, Math.round(groan * (move === 'idle' ? pose.glitch : 0)));
    // arms out front, as is the custom. One of them prefers to walk by itself
    const lost = pose.glitch > 0.1 && move !== 'win' && move !== 'hurt' && (now(pose, 6.2, 2.4, 3) || air), reach = Math.round(wave(pose, 0.7) * 0.8);
    for (const [i, x] of [5, -4].entries()) {
      if (i && lost) continue;
      const arm = new Frame(), ay = cy + 5 + (i ? -reach : reach);
      arm.path([[x, ay], [x + 4, ay]], 2, i ? 'b' : 'a'); arm.stamp(['e', 'e'], x + 5, Math.round(ay - 0.5));
      layer(f, arm);
    }
    if (lost) {
      const crawl = Math.floor(pose.clock * 4) % 2, ax = -13 - (Math.floor(pose.clock * 4) % 3), ay = air ? 8 + Math.round(pose.rise * -4) : 11;
      f.stamp(crawl ? ['..aaaa..', '.aaaaae.', 'aa.a.a.e'] : ['........', 'aaaaaaee', 'a.a.a.ee'], ax, ay);
    }
  },
  // too much effort
  cheer: age => ({ up: age > 0.5 && age < 0.65 ? 1 : 0, facing: 1, stretch: 0 }),
  // sinks into the ground. It'll be back
  scatter: (_x, y, a, b) => ({ wait: Math.max(0, 13 - y) * 0.006, vx: (a - 0.5) * 6, vy: 26, fall: 20 + b * 20 }),
};
