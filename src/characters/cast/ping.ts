import { noise } from '../../design/glitch';
import type { Creature } from '../creature';
import { Frame } from '../frame';
import { COAT } from './coat';
import { eye, mod, moodOf, now, slip, wave } from './kit';

/** A kangaroo that tells jokes. The laugh from the pouch arrives a second later. */
const HEAD = [
  '.aa..aa...',
  '.ae..ae...',
  '.aea.aea..',
  '.aaaaaaa..',
  'aaaaaaaaa.',
  'aaaaaaaaaa',
  'aaaaaaallw',
  '.aaaaalln.',
];
const BODY = [
  '...aaaaa..',
  '..aaaaaaa.',
  '.aaaaaaaaa',
  '.aaaalllla',
  'aaaallllll',
  'aaaallllll',
  'aaaaalllla',
  '.aaaaaaaa.',
];
const JOEY = ['e...e', 'ee.ee', 'wwwww', 'wwwww', '.www.'];

export const ping: Creature = {
  id: 'ping', name: 'Ping', ...COAT.kangaroo, offset: 61.1, back: 2, onWall: 3,
  dance: { tempo: 2.5, steps: ['hop', 'headbang', 'chorus', 'twist'] },
  legs: { walk: { stride: 16, stance: 10, lift: 2 }, run: { stride: 40, stance: 10, lift: 5 }, front: 6, stand: [0, 3] },
  build(f, pose) {
    const { move } = pose, air = move === 'jump' || move === 'fall', sliding = move === 'slide', going = move === 'walk' || move === 'run';
    // both feet at once: a hop for every stride
    const stride = move === 'run' ? 36 : 18, u = going ? mod(pose.distance, stride) / stride : 0, hop = going ? Math.round(Math.sin(Math.max(0, (u - 0.25) / 0.75) * Math.PI) * (move === 'run' ? 7 : 3)) : 0;
    const crouch = (going && u < 0.25) || pose.thud > 0.4 ? 2 : 0, y = 4 - hop + crouch - (air ? 1 : 0), b = new Frame();
    const wag = Math.round(wave(pose, 0.5));
    // the tail is the third leg
    f.path([[-1, y + 6], [-6, air ? y + 8 + Math.round(pose.rise * -4) : Math.max(y + 7, 12 - (hop ? 1 : 0))], [-11, air ? y + 8 - Math.round(pose.rise * 7) : 12 - (move === 'run' ? hop : 0) - Math.max(0, wag)]], 2, 'b');
    if (!air && move !== 'run') f.stamp(['aaa'], -9, 13);
    for (const i of [0, 1]) {
      const letter = i ? 'a' : 'e', hx = 1 + i * 2, low = sliding ? 9 + i * 3 : air ? y + 9 : 13 - Math.max(0, hop - 1), fx = sliding ? 9 : air || hop > 1 ? hx - 3 - (u > 0.6 ? -4 : 0) : hx + 1;
      f.path([[hx, y + 6], [hx - 2, y + 8], [fx - 1, low - 1]], 2, letter);
      f.stamp([letter.repeat(6)], fx - 2, low);
    }
    b.stamp(BODY, -2, y);
    // boxes, against nobody in particular
    const jab = move === 'idle' && now(pose, 3.3, 0.8) ? Math.floor(pose.clock * 9) % 2 : 0;
    b.path([[6, y + 2], [8 + jab, y + 3 - jab]], 2, 'c');
    b.stamp(['ee', 'ee'], 9 + jab * 2, y + 2 - jab);

    // the little one. It has not always been put back where it belongs
    const beat = Math.floor(pose.clock * 0.9), lost = pose.clock && noise(beat, 420) < pose.glitch * 0.55 ? 1 + Math.floor(noise(beat, 421) * 3) : 0;
    const later = { ...pose, clock: pose.clock ? pose.clock + 40 - 0.5 : 0 }, blink = now(later, 4.1, 0.15);
    const laughs = move === 'win' || (move === 'idle' && now(pose, 3.3, 0.9, -1.3)), bounce = laughs && Math.floor(pose.clock * 10) % 2 ? 1 : 0;
    const [jx, jy] = lost === 1 ? [0, y - 15 - pose.stretch] : lost === 2 ? [-10, 7 - hop] : lost === 3 ? [-5, y - 2] : [2, y + 2 + Math.round(pose.rise * -2)];
    if (lost) b.stamp(['.nnnn.', 'nnnnnn'], 2, y + 5);
    const joey = new Frame();
    joey.stamp(JOEY, jx, jy - bounce);
    for (const x of [jx, jx + 3]) eye(joey, x, jy + 2 - bounce, 2, 2, laughs ? 'shut' : blink ? 'shut' : 'open', { look: [1, 0], pupil: [1, 1] });
    joey.outline(99);
    if (!lost) { b.add(joey); b.stamp(['aaaaaaa', '.aaaaa.'], 1, y + 6); }

    const hx = 1 + (move === 'run' ? 2 : 0), hy = y - 7 - pose.stretch + (move === 'run' ? 2 : 0);
    b.stamp(HEAD, hx, hy);
    b.slip(hy, hy + 2, slip(pose, 422, 3));
    for (const x of [hx + 1, hx + 5]) eye(b, x, hy + 3, 3, 3, moodOf(pose, 'open'), { look: [move === 'idle' && now(pose, 5.7, 1) ? -1 : 1, air ? pose.rise : 0], pupil: [1, 2] });
    f.add(b);
    if (lost) f.add(joey);
  },
  // the pouch gets away first
  scatter: (x, y, a, b) => ({ wait: y > 5 && x > 0 ? 0 : 0.1, vx: 8 + x * 1.5 + a * 10, vy: -30 - b * 16, fall: 120 }),
};
