import { bayer } from '../../design/dither';
import { noise } from '../../design/glitch';
import { leg, type Creature } from '../creature';
import { CLEAR, Frame, MAIN, SHADE } from '../frame';
import type { Gait } from '../pose';
import { COAT } from './coat';
import { chain, eye, now, slip, step, wave, type Mood } from './kit';

/** A cat that could not care less. Parts of it did not bother to load. */
const HEAD = [
  'aa.....aa.',
  'aea...aea.',
  'aaaaaaaaa.',
  'aaaaaaaaaa',
  'aaaaaaaaaa',
  'aaaaaaaaaa',
  'aaaaaaaaaa',
  '.aaaalnla.',
  '..aaalll..',
];
const LOAF = [
  '...aaaaaaaa....',
  '.aaaaaaaaaaaa..',
  'aaaaaaaaaaaaaa.',
  'aaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaaa',
  'baaaaaaaaaaaaaa',
  'cbbaaaaaaaaaabb',
  '.dccbbbbbbbccd.',
];
const BODY = ['.aaaaaaaaaaa', 'aaaaaaaaaaaa', 'aaaaaaaaaaaa', 'baaaaaaaaaaa', 'cbbbaaaaabbb'];
const PAW = ['aa', 'aa'], FAR = ['ee', 'ee'];
const WALK: Gait = { stride: 16, stance: 8, lift: 1 }, RUN: Gait = { stride: 32, stance: 9, lift: 3 };

export const nil: Creature = {
  id: 'null', name: 'Null', ...COAT.greycat, offset: 1.7, back: 3,
  dance: { tempo: 1.4, steps: ['limbo', 'sway', 'negative'] },
  legs: { walk: WALK, run: RUN, front: 7, stand: [0, 6] },
  build(f, pose) {
    const lying = pose.move === 'idle' || pose.move === 'win' || pose.move === 'hurt', breath = pose.stretch;
    const mood: Mood = pose.move === 'hurt' ? 'half' : pose.move === 'win' ? 'happy' : pose.blink || (lying && now(pose, 6, 3.4)) ? 'shut' : 'half';
    const face = (x: number, y: number) => {
      f.stamp(HEAD, x, y);
      const ear = slip(pose, 5, 3);
      if (ear) { f.stamp(['xx', 'xxx'], x, y); f.stamp(['aa', 'aea'], x + ear, y - 1); }
      const look: [number, number] = [pose.move === 'slide' ? -1 : 1, 0];
      eye(f, x + 1, y + 3, 3, 3, mood, { look, pupil: [1, 3], lid: 'c' });
      eye(f, x + 6, y + 3, 3, 3, mood, { look, pupil: [1, 3], lid: 'c' });
    };
    if (pose.move === 'slide') {
      // hangs by its claws, as long as cats get
      f.path(chain(3, 15, 6, 1.5, i => 0.6 + i * 0.25 + 0.2 * wave(pose, 1, -i * 0.1)), 1, 'a');
      f.path([[5, 7], [9, -2]], 2, 'c');
      f.path([[4, 7], [4, 14]], 5, 'a');
      f.path([[8, 9], [8, 14]], 1, 'c');
      f.path([[4, 15], [3, 18]], 2, 'c');
      f.path([[7, 15], [8, 18]], 2, 'a');
      f.path([[6, 9], [8, 2]], 2, 'a');
      face(-3, 1);
    } else if (lying) {
      const flick = now(pose, 2.3, 0.35) ? 2 : 0;
      f.path(chain(-4, 12, 5, 1.4, i => (i > 1 ? flick * 0.45 : 0)), 2, 'b');
      f.stamp(LOAF, -5, 6 - 0);
      if (breath) f.stamp([LOAF[0]!], -5, 5);
      face(1, pose.move === 'win' ? -1 : 1 - (now(pose, 6, 3.4) ? 0 : 1));
    } else {
      const air = pose.move === 'jump' ? 1 : pose.move === 'fall' ? -1 : 0, b = new Frame();
      const feet = [step(pose, -3, 0.5, WALK, pose.move === 'run' ? RUN : WALK), step(pose, 5, 0, WALK, RUN), step(pose, -2, 0, WALK, RUN), step(pose, 6, 0.5, WALK, RUN)];
      if (pose.move === 'run') { feet[0] = step(pose, -4, 0.1, WALK, RUN); feet[2] = step(pose, -2, 0, WALK, RUN); feet[1] = step(pose, 5, 0.6, WALK, RUN); feet[3] = step(pose, 7, 0.5, WALK, RUN); }
      if (air) { feet[0]!.x -= 2 * air; feet[2]!.x -= 2 * air; feet[1]!.x += 2; feet[3]!.x += 2; }
      if (pose.move === 'skid') for (const foot of feet) foot.x -= 2;
      // tail first, straight up and proud
      b.path(chain(-4, 6, 8, 1.4, i => (pose.move === 'run' ? 0.5 : 1.45 + pose.rise * 0.3) + (i > 4 ? -0.5 * (i - 4) : 0) + 0.1 * wave(pose, 0.6, -i * 0.1)), 2, 'a');
      leg(b, -2, 9, feet[0]!, FAR, 0, SHADE);
      leg(b, 5, 9, feet[1]!, FAR, 0, SHADE);
      leg(b, -1, 9, feet[2]!, PAW, 0, MAIN);
      leg(b, 7, 9, feet[3]!, PAW, 0, MAIN);
      b.stamp(BODY, -4, 5 - pose.bob);
      if (air) b.pitch(air * 3);
      f.add(b);
      face(3, -2 - pose.bob - air * 2);
    }
    // a block that failed to load
    const holes = pose.glitch * (now(pose, 1.9, 0.5) ? 1.3 : 0.45);
    if (pose.clock && pose.glitch > 0.05) {
      const beat = Math.floor(pose.clock * 2.1), hx = -4 + Math.floor(noise(beat, 1) * 7), hy = 6 + Math.floor(noise(beat, 2) * 4);
      for (let y = hy; y < hy + 4; y++) for (let x = hx; x < hx + 5; x++) if (bayer(x & 7, y & 7) < holes && f.get(x, y)) f.set(x, y, (x + y) % 2 ? CLEAR : SHADE);
    }
    if (pose.thud) f.slip(4, 8, Math.round(pose.thud * pose.glitch * 6));
  },
  // does not jump for anyone
  cheer: () => ({ up: 0, facing: 1, stretch: 0 }),
  // cats are a liquid
  scatter: (x, y, a, b) => ({ wait: Math.max(0, (13 - y) * 0.012), vx: (x - 4.5) * (1.4 + b) , vy: 0, fall: Math.max(0, 13 - y) * (4 + a * 9) }),
};
