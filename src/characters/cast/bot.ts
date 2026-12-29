import type { Creature } from '../creature';
import { Frame, INK, SHADE } from '../frame';
import type { Gait } from '../pose';
import { COAT } from './coat';
import { eye, fourLegs, layer, mod, moodOf, now, slip, wave } from './kit';

/** A sheep. Definitely a sheep. Has ticked the box and everything. */
const FACE = [
  '.eeeeeee.',
  'eeeeeeeee',
  'eeeeeeeee',
  'eeeeeeeee',
  'eeeeeeeee',
  'eeeeeeeee',
  '.eeeeeee.',
];
const FLUFF = [[-6, 6, 3.2], [-4, 3, 3.4], [0, 1.8, 3.6], [4, 4, 3.4], [-1, 6.5, 3.8], [3, 7, 3]] as const;
const WALK: Gait = { stride: 14, stance: 7, lift: 1 }, RUN: Gait = { stride: 26, stance: 8, lift: 3 };

export const bot: Creature = {
  id: 'bot', name: 'Bot', ...COAT.sheep, offset: 169.4, back: 3,
  dance: { tempo: 2.0, steps: ['robot', 'headbang', 'spin', 'robot'] },
  legs: { walk: WALK, run: RUN, front: 8, stand: [0, 6] },
  build(out, pose) {
    const { move } = pose, sliding = move === 'slide', f = new Frame(), air = move === 'jump' || move === 'fall', y = -pose.bob + (pose.thud > 0.4 ? 1 : 0);
    fourLegs(f, pose, [-6, 2, -4, 4], 9 + y, WALK, RUN, ['ee', 'nn'], ['ee', 'nn'], 0);
    // the chassis
    const b = new Frame();
    b.stamp(['.eeeeeeeeee.', 'eeeeeeeeeeee', 'ewenewenewee', 'eeeeeeeeeeee', '.eeeeeeeeee.'], -7, 4 + y);
    f.add(b);
    // the disguise is a size too small and doesn't always keep up
    const off = Math.round(-pose.speed * pose.glitch * 5) + slip(pose, 911, 4), up = air ? Math.round(pose.rise * -3) - 1 : pose.glitch > 0.1 && now(pose, 5.2, 0.9) ? -3 : pose.thud > 0.4 ? 1 : 0, wool = new Frame();
    for (const [i, [x, wy, r]] of FLUFF.entries()) wool.disc(x + off, wy + y + up - pose.stretch * 0.5 + 0.3 * wave(pose, 0.4, i * 0.2), r, 'a', i > 3 ? 'b' : 'a');
    for (const [x, wy] of [[-5, 3], [0, 1], [-2, 6], [3, 5]] as const) wool.stamp(['.ww', 'w..'], x + off, wy + y + up);
    layer(f, wool);
    const head = new Frame(), hx = 3 + (move === 'run' ? 1 : 0), hy = -3 + y - pose.stretch + (air ? Math.round(pose.rise) : 0), query = move === 'idle' && pose.glitch > 0.1 && now(pose, 6, 2.2, 1);
    head.stamp(['eee', '.ee'], hx - 3, hy + 2);
    head.stamp(FACE, hx, hy);
    head.disc(hx + 3 + off * 0.4, hy - 0.5 + Math.min(0, up), 2.6, 'a'); head.disc(hx + 1 + off * 0.4, hy + Math.min(0, up), 1.8, 'a');
    // no idea what that is, must be a horn
    head.path([[hx + 6, hy - 1], [hx + 6, hy - 5]], 1, 'e');
    head.stamp(Math.floor(pose.clock * 1.8) % 2 ? ['ww', 'ww'] : ['ee', 'ee'], hx + 6, hy - 7);
    const mood = moodOf(pose, 'open'), scan = Math.round(wave(pose, 0.7)), look: [number, number] = [query ? scan : 1, air ? pose.rise : 0];
    eye(head, hx + 1, hy + 2, 3, 3, mood, { look, pupil: [1, 3] }); eye(head, hx + 5, hy + 2, 3, 3, mood, { look, pupil: [1, 3] });
    head.stamp(Math.floor(pose.clock * 6) % 2 && query ? ['n.n.n'] : ['.n.n.'], hx + 2, hy + 6);
    layer(f, head);
    // I'm not a robot
    if (query || move === 'win') {
      const t = mod(pose.clock + 1, 6), sign = new Frame(), sy = -14 + y;
      sign.stamp(['wwwwwww', 'wnnnnnw', 'wnnnnnw', 'wnnnnnw', 'wnnnnnw', 'wnnnnnw', 'wwwwwww'], -12, sy);
      if (move === 'win' || t > 0.8) sign.stamp(['....a', '...a.', 'a.a..', '.a...'], -11, sy + 1);
      layer(f, sign);
    }
    if (move === 'hurt') for (const [dx, dy] of [[-2, -4], [0, -6], [2, -5]] as const) f.set(hx + dx, hy + dy, dx ? INK : SHADE);
    out.add(sliding ? f.ontoWall() : f);
  },
  cheer: age => ({ up: age < 0.8 ? Math.round(Math.abs(Math.sin((age / 0.4) * Math.PI)) * 4) : 0, facing: 1, stretch: 0 }),
  // the wool floats, the rest was heavier than it looked
  scatter: (x, y, a, b) => (y < 9 && x < 7 ? { wait: 0.05, vx: (x - 1) * 3, vy: -26 - a * 10, fall: 24, stay: 0.15 } : { wait: 0, vx: (a - 0.5) * 12, vy: 0, fall: 190 + b * 10 }),
};
