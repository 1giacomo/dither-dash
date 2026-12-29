import { leg, type Creature } from '../creature';
import { MAIN, SHADE } from '../frame';
import type { Gait } from '../pose';
import { COAT } from './coat';
import { chain, eye, now, slip, step, wave, type Mood } from './kit';

/** A very long, very happy dog. The back half has a slow connection. */
const FRONT = ['..aaaaaa', '.aaaaaaa', 'aaaaaaaa', 'aaaaaaaw', 'aaaaaaww', '.aaaaawl'];
const REAR = ['..aaaaa', '.aaaaaa', 'aaaaaaa', 'aaaaaaa', 'baaaaaa', '.bbaaab'];
const HEAD = [
  '..aaaaa......',
  '.aaaaaaa.....',
  'aaaaaaaaa....',
  'aaaaaaaaaa.nn',
  'aaaaaaaaaaaan',
  'aaaaaaaaaaaaa',
  '.aaaaallllll.',
  '...aallll....',
];
const PAW = ['aaa'], FAR = ['eee'];
const WALK: Gait = { stride: 12, stance: 6, lift: 1 }, RUN: Gait = { stride: 24, stance: 8, lift: 2 };

export const lag: Creature = {
  id: 'lag', name: 'Lag', ...COAT.dachshund, offset: 11.8, back: 8,
  dance: { tempo: 2.4, steps: ['moonwalk', 'groove', 'chorus', 'hop'] },
  legs: { walk: WALK, run: RUN, front: 6, stand: [0, 6] },
  build(f, pose) {
    const { move } = pose, happy = move === 'win', still = move === 'idle' || happy;
    const behind = Math.round(pose.glitch * 8 * Math.max(0, pose.speed)) + Math.abs(slip(pose, 2, 3));
    // up front it already jumped, back there it has not heard about it yet
    const sag = Math.round(-pose.rise * (2 + pose.glitch * 6)) + (pose.thud ? -Math.round(pose.thud * (2 + pose.glitch * 7)) : 0);
    const wag = still ? Math.round(wave(pose, happy ? 6 : 3.4)) : 0;

    if (move === 'slide') {
      // front paws on the wall, the rest hangs somewhere below
      const long = 5 + Math.round(pose.glitch * 5), swing = Math.round(wave(pose, 0.8) * 1.5);
      f.path(chain(3 + swing, 13 + long, 5, 1.3, i => 0.9 + i * 0.15 + 0.3 * wave(pose, 3)), 1, 'a');
      f.path([[3, 6], [3 + Math.round(swing / 2), 7 + long], [2 + swing, 11 + long]], 5, 'a');
      f.stamp(['cc', 'ee'], 1 + swing, 16 + long);
      f.stamp(['aa', 'aa'], 6 + swing, 16 + long);
      f.path([[6, 8], [8, 6]], 2, 'c');
      f.path([[6, 6], [8, 3]], 2, 'a');
      dogHead(-4, -4, 0);
      return;
    }
    const rx = -8 - behind + wag, ry = 5 + Math.min(4, Math.max(-6, sag)), grounded = move !== 'jump' && move !== 'fall';
    const fx = 3, fy = 5 - pose.bob;
    f.path(chain(rx + 1, ry + 1, 5, 1.5, i => (move === 'run' ? 0.3 : 1.1) + pose.rise * 0.5 + i * 0.12 + (still ? 0.6 : 0.2) * wave(pose, happy ? 6 : 3.4, -i * 0.08)), 2, 'a');
    // legs: the back pair lives in the past
    const paws: [number, number, readonly string[], number, number][] = [[rx + 1, 0.5, FAR, SHADE, ry], [fx + 1, 0, FAR, SHADE, fy], [rx + 3, 0, PAW, MAIN, ry], [fx + 4, 0.5, PAW, MAIN, fy]];
    for (const [hip, shift, paw, tone, y] of paws) {
      const foot = step(pose, hip, shift, WALK, RUN);
      if (!grounded) { f.path([[hip + 1, y + 5], [hip + (y === fy ? 3 : -1), y + 8]], 2, tone === MAIN ? 'a' : 'e'); continue; }
      if (y !== fy && sag < 0) foot.lift = Math.min(6, -sag);
      leg(f, hip + 1, Math.min(11, y + 5), foot, paw, 1, tone);
      if (!foot.lift) f.path([[hip + 2, 11], [foot.x + 2, 12]], 1, tone === MAIN ? 'a' : 'e');
    }
    // the middle is stretched thin while it waits
    const gap = fx - (rx + 7);
    for (let x = rx + 5; x < fx + 3; x++) {
      const t = Math.min(1, Math.max(0, (x - rx - 5) / (gap + 5))), y = Math.round(ry + (fy - ry) * t), thin = gap > 5 && t > 0.2 && t < 0.8 ? 1 : 0;
      f.stamp([thin ? 'c' : 'a', 'a', 'a', 'a', thin ? 'c' : 'b'], x, y + thin);
    }
    f.stamp(REAR, rx, ry);
    f.stamp(FRONT, fx, fy);
    dogHead(5, fy - 8 + (still ? 0 : 1) + (still && pose.clock && Math.floor(pose.clock * 5) % 2 ? 1 : 0), pose.drag);

    function dogHead(x: number, y: number, drag: number): void {
      f.stamp(HEAD, x, y);
      const mood: Mood = move === 'hurt' ? 'dead' : happy ? 'happy' : pose.blink ? 'shut' : 'open';
      eye(f, x + 5, y + 1, 3, 3, mood, { look: [1, move === 'jump' ? -1 : 1], pupil: [2, 2] });
      // floppy ear
      const lift = pose.rise > 0.2 || move === 'slide' ? 1.9 : -1.3 + Math.abs(drag) * 0.45;
      f.path(chain(x + 2, y + 1, 4, 1.4, i => lift + i * 0.05), 3, 'e');
      // tongue
      if (move !== 'hurt' && !now(pose, 5, 1)) f.path([[x + 8, y + 7], [x + 8 - Math.round(Math.max(0, drag)), y + 9 + (Math.floor(pose.clock * 5) % 2)]], 2, 'w');
    }
  },
  // chases its own tail
  cheer: age => ({ up: age < 0.9 ? Math.round(Math.abs(Math.sin((age / 0.225) * Math.PI)) * 3) : 0, facing: age < 0.9 && Math.floor(age * 7) % 2 ? -1 : 1, stretch: 0 }),
  // the front goes first, the back half finds out later
  scatter: (x, _y, a, b) => ({ wait: x < 2 ? 0.22 : 0, vx: (a - 0.4) * 26, vy: -8 - b * 16, fall: 70, stay: x < 2 ? 0.25 : 0 }),
};
