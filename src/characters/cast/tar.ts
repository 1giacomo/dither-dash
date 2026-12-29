import { type Creature } from '../creature';
import { Frame } from '../frame';
import type { Gait } from '../pose';
import { beads, hollow, ribs } from './bones';
import { COAT } from './coat';
import { chain, moodOf, now, slip, step, wave } from './kit';

/** A dinosaur from the museum. Well archived, but put together wrong more than once. */
const SKULL = [
  '...aaaaaaa...',
  '.aaaaaaaaaaa.',
  'aaaaaaaaaaaaa',
  'aaaaaaaaaaana',
  'aaaaaaaaaaaaa',
  'aaaaaaaaaaaaa',
  '.aa.w.w.w.w..',
];
const JAW = ['.aa...w.w.w..', '..aaaaaaaaa..'];
const WALK: Gait = { stride: 18, stance: 9, lift: 2 }, RUN: Gait = { stride: 32, stance: 10, lift: 4 };

export const tar: Creature = {
  id: 'tar', name: 'Tar', ...COAT.fossil, offset: 133.8, back: 5, onWall: 5,
  dance: { tempo: 1.4, steps: ['stomp', 'limbo', 'groove', 'robot'] },
  legs: { walk: WALK, run: RUN, front: 7, stand: [0, 5] },
  build(f, pose) {
    const { move } = pose, air = move === 'jump' || move === 'fall', y = 2 - pose.bob - pose.stretch + (pose.thud > 0.4 ? 2 : 0);
    // legs: thigh, shin, foot
    for (const [i, hip] of [4, 0].entries()) {
      const foot = move === 'slide' ? { x: 8, lift: i * 4 } : step(pose, hip, i ? 0 : 0.5, WALK, RUN);
      if (air) { foot.x += i ? -2 : 3; foot.lift = i ? 0 : 2; }
      const top = 13 - foot.lift, tone = i ? 'a' : 'e', knee = Math.round((hip + foot.x) / 2) + 2;
      f.path([[hip, y + 4], [knee, Math.round((y + 4 + top) / 2)]], 2, tone);
      f.path([[knee, Math.round((y + 4 + top) / 2)], [foot.x + 1, top - 1]], 1, tone);
      f.stamp([tone.repeat(4)], foot.x, top);
    }
    const wrong = pose.glitch > 0.1 && (move === 'idle' ? now(pose, 6.3, 1.7, 2.6) : now(pose, 4.1, 0.7)) && !air && move !== 'hurt' && move !== 'win';
    const tail = chain(-4, y + 2, 6, 2.6, i => -0.15 + pose.rise * 0.6 + i * 0.09 + 0.16 * wave(pose, 0.5, -i * 0.12));
    ribs(f, -4, 6, x => y + 1 - (x > 2 ? 1 : 0), i => [2, 4, 5, 5][i] ?? 3);
    if (!wrong) { beads(f, tail.slice(1, 4), ['aa', 'aa']); beads(f, tail.slice(4), ['aa']); }
    // arms, for what it's worth
    const reach = Math.round(wave(pose, 2) * 0.6);
    f.path([[7, y + 3], [9, y + 5 + reach]], 1, 'a');
    f.stamp(['aa'], 9, y + 5 + reach);
    const mood = moodOf(pose, 'open', 'open'), look: [number, number] = [1, air ? pose.rise : 0], bite = move === 'win' || air || now(pose, 3.7, 0.4) ? 2 : 0;
    const head = (x: number, hy: number): void => {
      const b = new Frame();
      b.stamp(JAW, x, hy + 6 + bite);
      b.stamp(SKULL, x, hy);
      hollow(b, x + 2, hy + 2, 4, 4, mood, look);
      b.stamp(['nn', 'nn'], x + 8, hy + 2);
      f.add(b);
    };
    if (wrong) {
      // the end of the tail goes … here?
      beads(f, chain(6, y - 1, 5, 2.4, i => Math.PI / 2 + 0.3 - i * 0.12 + 0.1 * wave(pose, 0.7, i * 0.1)), ['aa', 'aa']);
      head(-17, y - 4);
    } else head(1 + slip(pose, 741, 3), y - 9);
  },
  cheer: age => ({ up: age > 0.2 && age < 0.5 ? 4 : 0, facing: 1, stretch: 0 }),
  // the wires give way one after the other
  scatter: (x, y, a) => ({ wait: Math.max(0, 14 - x) * 0.012, vx: (a - 0.5) * 8, vy: 0, fall: 150 + y, stay: 0.15 }),
};
