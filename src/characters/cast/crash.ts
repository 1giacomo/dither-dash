import { leg, type Creature } from '../creature';
import { Frame, MAIN, SHADE } from '../frame';
import type { Gait } from '../pose';
import { COAT } from './coat';
import { chain, eye, now, slip, step, wave, type Mood } from './kit';

/** A goat that has never gone around anything. The knocks have left it slightly misaligned. */
const BODY = ['.aaaaaaaaaa', 'aaaaaaaaaaa', 'aaaaaaaaaaa', 'baaaaaaaaab', 'cbbabbbabbc', '.c.cb.c.c..'];
const HEAD = [
  '..aaaaa....',
  '.aaaaaaa...',
  'aaaaaaaaa..',
  'aaaaaaaaaa.',
  '.aaaaaaaaaa',
  '.aaaaallllw',
  '..aaalllln.',
  '...aalll...',
];
const HOOF = ['aa', 'ee'], FAR = ['ee', 'ee'];
const WALK: Gait = { stride: 16, stance: 8, lift: 1 }, RUN: Gait = { stride: 28, stance: 9, lift: 3 };

export const crash: Creature = {
  id: 'crash', name: 'Crash', ...COAT.goat, offset: 9.1, back: 6,
  dance: { tempo: 2.5, steps: ['headbang', 'stomp', 'headbang', 'spin'] },
  legs: { walk: WALK, run: RUN, front: 6, stand: [0, 6] },
  build(out, pose) {
    const f = new Frame(), charging = pose.move === 'run', air = pose.move === 'jump' ? 1 : pose.move === 'fall' ? -1 : 0;
    const hips: [number, number, readonly string[], number][] = [[-3, 0.5, FAR, SHADE], [4, 0, FAR, SHADE], [-1, 0, HOOF, MAIN], [6, 0.5, HOOF, MAIN]];
    for (const [hip, shift, hoof, tone] of hips) {
      const foot = step(pose, hip, shift, WALK, RUN);
      if (pose.move === 'skid') foot.x -= 2;
      leg(f, hip, 9, foot, hoof, 0, tone);
      if (foot.lift === 0) f.path([[hip + 1, 9], [foot.x + 1, 11]], 1, tone === MAIN ? 'a' : 'e');
    }
    const b = new Frame(), wag = Math.round(wave(pose, 3));
    b.path([[-5, 4], [-7, 2 + (pose.move === 'idle' ? wag : 0)]], 2, 'l');
    b.stamp(BODY, -5, 4 - pose.stretch);

    // head: up and judging, or down and coming for you
    const hx = 4 + (charging ? 3 : 0), hy = (charging ? 1 : -4) - pose.stretch, chew = pose.move === 'idle' && Math.floor(pose.clock * 3) % 2 ? 1 : 0;
    b.path([[3, 4], [hx + 2, hy + 5]], 4, 'a');
    // horns sweep back over the shoulders
    const curl = (i: number) => (charging ? 1.9 : 1.55) - i * 0.3;
    const horn = chain(hx + 3, hy, 9, 1.45, curl);
    b.path(chain(hx + 5, hy, 8, 1.45, curl), 2, 'e');
    b.path(horn, 2, 'w');
    for (let i = 2; i < horn.length; i += 2) b.set(Math.round(horn[i]![0]), Math.round(horn[i]![1]), SHADE);
    b.path(chain(hx + 1, hy + 3, 3, 1.1, () => -0.5 + (pose.speed ? 0.6 : 0)), 1, 'c'); // ear
    b.stamp(HEAD, hx, hy);
    if (chew) b.stamp(['...aalll'], hx, hy + 8);
    // beard
    b.path([[hx + 5, hy + 8 + chew], [hx + 5 - Math.round(pose.speed * 2), hy + 10 + chew]], 2, 'w');
    const mood: Mood = pose.move === 'hurt' ? 'dead' : pose.move === 'win' ? 'happy' : pose.blink ? 'shut' : charging ? 'angry' : 'half';
    eye(b, hx + 4, hy + 1, 4, 4, mood, { pupil: [3, 1], look: [now(pose, 4, 1.2) ? -1 : 1, 0.5], lid: 'c', nose: 1 });
    if (air) b.pitch(air);
    f.add(b, 0, -pose.bob);

    // old damage: a slice that never went back, and more when it hits the ground
    const bent = Math.round(pose.glitch * 2.6), knock = Math.round(pose.thud * pose.glitch * 8);
    f.slip(6, 8, -bent - knock);
    f.slip(1, 3, slip(pose, 8, 4) + knock);
    out.add(pose.move === 'slide' ? f.ontoWall() : f);
  },
  cheer: age => ({ up: age < 0.96 ? Math.round(Math.abs(Math.sin((age / 0.32) * Math.PI)) * 7) : 0, facing: age < 0.32 || age > 0.64 ? 1 : -1, stretch: 0 }),
  // breaks into slabs, like a wall
  scatter: (_x, y) => {
    const slab = Math.floor((y + 8) / 3);
    return { wait: 0, vx: (slab % 2 ? 1 : -1) * (8 + slab * 2), vy: -4 - (6 - slab) * 2, fall: 60 };
  },
};
