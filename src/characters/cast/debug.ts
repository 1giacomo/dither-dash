import type { Creature } from '../creature';
import { Frame } from '../frame';
import type { Gait } from '../pose';
import { COAT } from './coat';
import { chain, eye, fourLegs, mod, moodOf, now, slip, wave } from './kit';

/** An anteater. Finds every bug there is, except the ones on its back. */
const BODY = [
  '...aaaaaaa....',
  '.aaaaaaaaaaaa.',
  'aaaaaaaaaeeeea',
  'aaaaaaaaeeeeww',
  'aaaaaaaeeeeww.',
  'baaaaaaeeewa..',
  '.bbbbbbeebb...',
];
const WALK: Gait = { stride: 14, stance: 7, lift: 1 }, RUN: Gait = { stride: 26, stance: 9, lift: 3 };

export const debug: Creature = {
  id: 'debug', name: 'Debug', ...COAT.anteater, offset: 41.3, back: 6,
  dance: { tempo: 1.7, steps: ['step', 'headbang', 'limbo', 'wave'] },
  legs: { walk: WALK, run: RUN, front: 7, stand: [0, 6] },
  build(out, pose) {
    const { move } = pose, sliding = move === 'slide', f = new Frame(), y = 3 - pose.bob + (pose.thud > 0.4 ? 2 : 0), air = move === 'jump' || move === 'fall';
    // a tail like a broom
    const tail = chain(-8, y + 2, 6, 2, i => (move === 'run' ? 0.1 : 0.55) - pose.rise * 0.5 - i * 0.12 + 0.22 * wave(pose, 0.5 + Math.max(0, pose.speed), -i * 0.1));
    for (const [i, [x, ty]] of tail.entries()) f.disc(x, ty + 1, [2, 3, 3.6, 3.6, 3, 2, 1][i]!, i % 2 ? 'd' : 'b', 'e');
    fourLegs(f, pose, [-7, 1, -5, 3], y + 5, WALK, RUN, ['aaa', 'nnw'], ['eee', 'nnw'], 1);
    f.stamp(BODY, -9, y);
    // nose to the ground: something is here somewhere
    const sniff = move === 'idle' || move === 'walk' ? Math.round(wave(pose, 1.6)) : 0, proud = move === 'win' || air ? -6 : move === 'run' ? -3 : 0;
    const tipX = 14, tipY = y + 7 + proud + (sniff > 0 ? 1 : 0), hx = 4 + slip(pose, 350, 2);
    f.path([[3, y], [hx + 2, y + 1]], 5, 'a');
    f.path([[hx + 3, y + 1], [hx + 6, y + 3 + proud * 0.4]], 4, 'a');
    f.path([[hx + 6, y + 3 + proud * 0.4], [tipX - 1, tipY]], 2, 'a');
    f.stamp(['nn'], tipX - 1, tipY + 1);
    f.stamp(['.ee', 'eee'], hx - 1, y - 2);
    eye(f, hx + 2, y + 1, 3, 3, moodOf(pose, 'open'), { look: [move === 'idle' && now(pose, 4.6, 1.3) ? -1 : 1, move === 'idle' ? 1 : pose.rise], pupil: [2, 2] });
    if (move !== 'hurt' && now(pose, 1.4, 0.3)) f.path([[tipX, tipY + 2], [tipX, Math.min(13, tipY + 5)]], 1, 'w');

    // they stop whenever it looks round
    if (pose.clock) {
      const watched = move === 'idle' && now(pose, 4.6, 1.3), count = pose.glitch > 0.5 ? 3 : pose.glitch > 0.1 ? 2 : 0;
      const body = new Frame();
      body.add(f);
      for (let i = 0; i < count; i++) {
        const u = mod((watched ? pose.clock - (pose.clock % 4.6) : pose.clock) * 0.13 + i / 3, 1), x = Math.round(-17 + u * 20), step = Math.floor(pose.clock * 9 + i) % 2;
        let top = -12;
        while (top < 12 && !body.get(x, top) && !body.get(x + 1, top)) top++;
        const hop = move === 'fall' ? 3 + i : 0;
        f.stamp(['.ww', 'nwn'], x, top - 3 - hop);
        f.stamp([step && !watched ? 'n.n' : '.n.'], x, top - 1 - hop);
      }
    }
    out.add(sliding ? f.ontoWall() : f);
  },
  cheer: age => ({ up: age < 0.6 ? Math.round(Math.sin((age / 0.6) * Math.PI) * 5) : 0, facing: 1, stretch: 0 }),
  // eaten away from behind, by you know who
  scatter: (x, y, a, b) => ({ wait: Math.max(0, x + 20) * 0.007 + b * 0.05, vx: (a - 0.5) * 22, vy: (b - 0.5) * 14 - y * 0.3, fall: 10 }),
};
