import type { Creature } from '../creature';
import { Frame } from '../frame';
import { footAt, type Gait } from '../pose';
import { hollow } from './bones';
import { COAT } from './coat';
import { chain, moodOf, now, slip, wave } from './kit';

/** What is left of a rabbit. Every bone hops on its own, and they meet again on the ground. */
const HOP: Gait = { stride: 20, stance: 9, lift: 3 }, LEAP: Gait = { stride: 40, stance: 11, lift: 6 };
const SKULL = [
  '..aaaaaa..',
  '.aaaaaaaa.',
  'aaaaaaaaaa',
  'aaaaaaaaaa',
  'aaaaaaaaaa',
  'aaaaaaaaaa',
  '.aaannaaa.',
  '...waaw...',
];
const RIBS = ['..aaaaa..', '....a....', '.aaaaaaa.', '....a....', '..aaaaa..'];

export const bare: Creature = {
  id: 'bare', name: 'Bare', ...COAT.boneRabbit, offset: 121.3, back: 0, onWall: 1,
  dance: { tempo: 2.6, steps: ['headbang', 'hop', 'shuffle', 'cheer'] },
  legs: { walk: HOP, run: LEAP, front: 6, stand: [0, 6] },
  build(f, pose) {
    const { move } = pose, hopping = move === 'walk' || move === 'run', gait = move === 'run' ? LEAP : HOP, air = move === 'jump' || move === 'fall';
    const foot = hopping ? footAt(pose.distance, gait, 4) : { x: 0, lift: 0 }, lift = foot.lift, flying = lift > 0 || air;
    // the head hears about every hop a moment later
    const late = hopping ? footAt(pose.distance - Math.round(2 + pose.glitch * 5), gait, 4).lift : 0;
    const loose = air ? Math.round(Math.max(0, pose.rise) * (1 + pose.glitch * 4)) : move === 'idle' && now(pose, 5, 1.3, 3) ? 2 + Math.round(pose.glitch * 2) : 0;
    if (flying) {
      // walking, it leaves its toes on the ground
      const toe = move === 'walk' ? 13 : 13 - Math.max(0, lift - 1);
      f.path([[2, 11 - lift], [air ? -3 : foot.x - 4, toe]], 1, 'a');
      f.stamp(['aa', 'aa'], (air ? -4 : foot.x - 5), toe - 1);
      f.path([[6, 11 - lift], [air ? 5 : foot.x + 3, 13 - Math.max(0, lift - 1) + (air ? 1 : 0)]], 1, 'a');
      f.stamp(['aa', 'aa'], (air ? 5 : foot.x + 3), 12 - Math.max(0, lift - 1) + (air ? 1 : 0));
    } else {
      f.stamp(['.aa.', 'a.aa'], foot.x - 1, 12);
      f.stamp(['.aa.', 'a.aa'], foot.x + 5, 12);
    }
    const dip = pose.thud > 0.4 || (hopping && !flying) ? 1 : 0, y = 7 - lift + dip;
    // the tail is the only thing it kept
    f.disc(-2.5 + slip(pose, 701, 3), y + 3, 2, 'c', 'e');
    f.stamp(RIBS, slip(pose, 702, 2), y);
    const sy = y - 9 + lift - late - loose - pose.stretch, b = new Frame(), sx = slip(pose, 703, 3);
    const back = Math.max(0, pose.speed) * 1.1 + (move === 'jump' ? 0.5 : 0) - (move === 'fall' ? 0.25 : 0);
    for (const [i, x] of [1, 6].entries()) {
      const off = slip(pose, 704 + i, 4), ear = chain(x + off, sy - 1, 6, 1.6, k => Math.PI / 2 + (i ? 0.16 : -0.1) - back * (0.6 + k * 0.12) + 0.05 * k * wave(pose, 0.7, i * 0.3));
      b.path(ear, 2, 'a');
      // hollow, like the rest
      b.path(ear.slice(2, 5).map(([ex, ey]) => [ex + 1, ey] as const), 1, 'e');
    }
    b.stamp(SKULL, sx, sy);
    const mood = moodOf(pose, 'open'), look: [number, number] = [loose && !air ? -1 : 1, air ? pose.rise : 0];
    hollow(b, sx + 1, sy + 1, 3, 4, mood, look); hollow(b, sx + 6, sy + 1, 3, 4, mood, look);
    f.add(b);
  },
  cheer: age => ({ up: age < 0.9 ? Math.round(Math.abs(Math.sin((age / 0.3) * Math.PI)) * 5) : 0, facing: 1, stretch: 0 }),
  // just falls down, from the feet up
  scatter: (x, y, a) => ({ wait: Math.max(0, 13 - y) * 0.01, vx: (x - 4) * 1.5, vy: 0, fall: 130 + a * 20, stay: 0.2 }),
};
