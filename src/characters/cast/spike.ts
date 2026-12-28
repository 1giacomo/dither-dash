import { COLOR } from '../../design/palette';
import { leg, type Creature } from '../creature';
import { Frame, MAIN, SHADE } from '../frame';
import { eye, now, slip, wave, type Mood } from './kit';

/** A pufferfish that takes everything personally. Its size is a wrong number half of the time. */
export const spike: Creature = {
  id: 'spike', name: 'Spike', color: COLOR.blue, shade: COLOR.blueShade, offset: 17.3, back: 4, onWall: 3,
  legs: { walk: { stride: 12, stance: 6, lift: 1 }, run: { stride: 24, stance: 8, lift: 2 }, front: 6, stand: [1, 6] },
  build(f, pose) {
    const { move } = pose, air = move === 'jump' || move === 'fall', sliding = move === 'slide';
    // offended: by the ground, by the air, by nothing at all
    const huff = move === 'idle' && now(pose, 4.6, 1.1);
    const full = air || move === 'win' ? 1 : sliding || huff || pose.thud > 0.3 ? 0.6 : move === 'skid' ? 0.4 : 0;
    const wrong = move === 'hurt' ? 0 : slip(pose, 33, 2), r = Math.max(4.4, Math.min(8.6, 5.6 + full * 2.6 + (full ? wrong * 0.8 : 0) + pose.stretch * 0.4));
    const cx = sliding ? 9.5 - r : 4.5, cy = (air ? 6 : 11 - r) - pose.bob, b = new Frame();

    leg(f, 3, Math.round(cy + r) - 2, air ? { x: 0, lift: -Math.round(r - 7) } : pose.feet[0], ['eee'], 1, SHADE);
    leg(f, 6, Math.round(cy + r) - 2, air ? { x: 7, lift: -Math.round(r - 7) } : pose.feet[1], ['aaa'], 1, MAIN);
    // tail and fins, much too small to be of any use
    const flap = Math.round(wave(pose, full > 0.5 ? 6 : 2) * 1.4);
    b.path([[cx - r + 1, cy], [cx - r - 2, cy - 2 + flap]], 2, 'c');
    b.path([[cx - r + 1, cy], [cx - r - 2, cy + 2 + flap]], 2, 'c');

    // the spikes pop out, and with enough glitch they pop off
    const away = Math.round(pose.glitch * full * 2.2);
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2 + 0.3, dx = Math.cos(a), dy = Math.sin(a);
      if (dy > 0.75) continue;
      const from = r + (full ? away + Math.abs(slip(pose, 100 + i, 3)) : 0.3), to = from + (full ? 2 : 0.6);
      b.path([[cx + dx * from, cy + dy * from], [cx + dx * to, cy + dy * to]], 1, i % 2 ? 'w' : 'a');
    }
    b.disc(cx, cy, r, 'a', 'b');
    b.disc(cx, cy + r * 0.62, r * 0.55, full ? 'l' : 'w');
    for (const [sx, sy] of [[-0.5, -0.65], [0, -0.8], [-0.75, -0.1]] as const) b.stamp(['ee'], Math.round(cx + sx * r), Math.round(cy + sy * r));

    const mood: Mood = move === 'hurt' ? 'dead' : move === 'win' ? 'happy' : pose.blink ? 'shut' : full ? 'wide' : 'half';
    const wide = full > 0.5 ? 4 : 3, ex = Math.round(cx - (full > 0.5 ? 3 : 2)), ey = Math.round(cy - r * 0.42);
    eye(b, ex, ey, wide, wide, mood, { look: [1, 0], pupil: [1, 2], lid: 'e' });
    eye(b, ex + wide + 1, ey, wide, wide, mood, { look: [1, 0], pupil: [1, 2], lid: 'e' });
    // a mouth made for complaining
    b.stamp(full ? ['.n.', 'nxn', '.n.'].map(row => row.replace('x', 'w')) : ['nnn'], ex + wide - 1, ey + wide + (full ? 0 : 1));
    b.lean(12, Math.min(2, pose.lean));
    f.add(b);
  },
  cheer: age => ({ up: Math.round(Math.min(5, age * 14) * (age < 0.75 ? 1 : Math.max(0, 1 - (age - 0.75) * 7))), facing: 1, stretch: 0 }),
  // lets go of all its air at once
  scatter: (x, y, a, b) => ({ wait: Math.max(0, 14 - x) * 0.006, vx: 46 + a * 14, vy: Math.sin(x * 0.5) * 16 - 20 + (y - 6) * 0.6 - b * 4, fall: 0 }),
};
