import { COLOR } from '../../design/palette';
import { leg, type Creature } from '../creature';
import { Frame, MAIN, NIGHT, SHADE } from '../frame';
import type { Gait, Pose } from '../pose';
import { chain, eye, now, slip, step, wave, type Mood } from './kit';

/** A very small tiger that practises its roar. The roar scares off its own stripes: they are scan lines, and loose. */
const HEAD = [
  '.aaa.....aaa.',
  'aeeaa...aaeea',
  'aeeaaaaaaaeea',
  '.aaaaaaaaaaa.',
  'aaaaaaaaaaaaa',
  'aaaaaaaaaaaaa',
  'aaaaaaaaaaaaa',
  'aaaaaaaaaaaaa',
  'aaaaawwwwaaaa',
  'waaawwwwwwaaw',
  '.wwwwwwwwwww.',
  '...wwwwwww...',
];
const BODY = [
  '..aaaaaaaa..',
  '.aaaaaaaaaa.',
  'aaaaaaaaaaaa',
  'aaaaaaaaaaaa',
  'baaaaaaaaaww',
  'cbaaaaaaawww',
  '.cbbbbbwwww.',
];
const PAW = ['aaa', 'aaa'], FAR = ['eee', 'eee'];
const WALK: Gait = { stride: 12, stance: 6, lift: 2 }, RUN: Gait = { stride: 28, stance: 8, lift: 3 };
/** Where the stripes belong: x, y, length. The first five are on the head. */
const STRIPES: readonly (readonly [number, number, number])[] = [
  [1, -4, 5], [2, -2, 3], [-3, 0, 2], [8, 0, 2], [-3, 2, 3],
  [-6, 6, 4], [-7, 8, 5], [-6, 10, 3], [0, 7, 3],
];
/** Where they lie when they are off. */
const HEAP: readonly (readonly [number, number])[] = [[-15, 13], [-9, 13], [-20, 13], [-12, 11], [-17, 11]];
const mod = (a: number, n: number): number => ((a % n) + n) % n;

/** One round of standing still: proud, then the roar, then without stripes. Seconds. */
const ROUND = 5.4, ROAR = 2.4, GONE = 2.9, BACK = 4.5;

/** Where stripe `i` is right now, seen from where it belongs. */
function strayed(pose: Pose, i: number): [number, number] {
  const g = pose.glitch, k = (i * 5) % 9, [x, y] = STRIPES[i]!;
  if (!pose.clock || !g) return [0, 0];
  switch (pose.move) {
    case 'walk':
    case 'run': {
      // hangs in the air where it was, then catches up in one go
      const reach = Math.round(g * (pose.move === 'run' ? 15 : 6)) + (k % 3);
      return [-Math.max(0, mod(pose.distance + k * 3, reach + 5) - 4), 0];
    }
    case 'skid': return [-Math.round(g * (5 + k)), 0];
    case 'jump':
    case 'fall': return [pose.leap ? -Math.round(g * (3 + k)) : 0, -Math.round(pose.rise * g * (6 + k))];
    case 'slide': return [0, -mod(Math.floor(pose.clock * 40) + k * 3, Math.round(g * 14) + 2)];
    case 'win': return [Math.round(wave(pose, 1.3, i * 0.13) * g * 4), 0];
    case 'idle': {
      const t = pose.clock % ROUND - i * 0.03;
      if (pose.thud) return [0, -Math.round(pose.thud * g * (6 + k))];
      if (t < GONE || t > BACK) return [slip(pose, 40 + i, 3), 0];
      // off they go, into a heap behind it, until it is brave again
      const fall = Math.max(0, Math.min(1, (t - GONE) / 0.35, (BACK - t) / 0.12)), [toX, toY] = HEAP[i % HEAP.length]!;
      return [Math.round((toX - x) * fall), Math.round((toY - y) * fall * fall)];
    }
    default: return [0, 0];
  }
}

export const raw: Creature = {
  id: 'raw', name: 'Raw', color: COLOR.lilac, shade: COLOR.lilacShade, offset: 21.2, back: 0,
  legs: { walk: WALK, run: RUN, front: 6, stand: [0, 5] },
  build(f, pose) {
    const { move } = pose, air = move === 'jump' || move === 'fall', sliding = move === 'slide', t = pose.clock % ROUND;
    const idle = move === 'idle' && pose.clock > 0 && !pose.thud, inhale = idle && t > ROAR - 0.5 && t < ROAR;
    const roar = (idle && t > ROAR && t < GONE + 0.15) || (move === 'win' && (!pose.clock || now(pose, 0.9, 0.55))), bare = idle && t > GONE + 0.1 && t < BACK;
    const up = pose.bob + (roar || inhale ? 1 : 0), down = pose.thud > 0.4 ? 2 : 0;

    // the tail stands up like a flag, unless there is nothing to be proud of
    const proud = bare ? -0.1 : sliding ? 1.3 : move === 'run' ? 0.35 : 1.1 + pose.rise * 0.9;
    const tail = chain(-6, 8 - up + down, 6, 1.7, i => proud + (i > 3 ? 0.5 : 0) + 0.28 * wave(pose, move === 'run' || roar ? 2 : 0.6, -i * 0.12));
    for (const [i, [x, y]] of tail.entries()) f.stamp(['aa', i === 5 ? 'aa' : 'ba'], Math.round(x), Math.round(y));

    // four stubby legs
    const hips = [-6, 2, -4, 5], paws = hips.map((hip, i) => step(pose, hip, [0.5, 0, 0, 0.5][i]!, WALK, RUN));
    if (move === 'run') { paws[0] = step(pose, -6, 0.1, WALK, RUN); paws[1] = step(pose, 1, 0.6, WALK, RUN); paws[3] = step(pose, 3, 0.5, WALK, RUN); }
    if (air) for (const [i, paw] of paws.entries()) { paw.x += i % 2 ? 1 : -2; paw.lift = i % 2 ? 2 : 0; }
    if (move === 'skid') for (const paw of paws) paw.x -= 2;
    for (const i of sliding ? [0, 2] : [0, 1, 2, 3]) leg(f, hips[i]! + 1, 10, paws[i]!, i < 2 ? FAR : PAW, 1, i < 2 ? SHADE : MAIN);

    const b = new Frame(), hy = -6 - up + down + (bare || move === 'run' ? 1 : 0) + (sliding ? 1 : 0);
    b.stamp(BODY, -7, 5 - up + down);
    b.stamp(HEAD, -3, hy);
    const body = new Frame();
    body.add(f);
    body.add(b);

    // the stripes: dark on the fur, light in the air, and a pale print where one is missing
    const lost = new Frame();
    for (const [i, [x, y, long]] of STRIPES.entries()) {
      const [dx, dy] = strayed(pose, i), home = y - up + down + (i < 5 ? hy + 6 + up - down : 0);
      for (let k = 0; k < long; k++) {
        if ((dx || dy) && !bare && body.get(x + k, home)) b.set(x + k, home, SHADE);
        const px = x + k + dx, py = home + dy;
        if (body.get(px, py) && !bare) b.set(px, py, NIGHT); else lost.set(px, py, MAIN);
      }
    }
    if (!bare) for (const [i, [x, y]] of tail.entries()) if (i % 2) f.stamp(['nn'], Math.round(x), Math.round(y));

    // the face
    const mood: Mood = move === 'hurt' ? 'dead' : move === 'win' ? 'happy' : roar || inhale || pose.blink ? 'shut' : sliding ? 'wide' : 'open';
    const look: [number, number] = bare ? [t % 0.8 < 0.4 ? -1 : 1, 1] : [1, move === 'jump' ? -1 : move === 'fall' || sliding ? 1 : 0];
    for (const x of [-1, 5]) eye(b, x, hy + 4, 3, 4, mood, { look, pupil: [2, 3] });
    if (bare) { b.stamp(['ee'], -2, hy + 8); b.stamp(['ee'], 7, hy + 8); }
    b.stamp(['nn'], 3, hy + 8);
    if (roar) b.stamp(['nnnnnn', 'nwnnwn', 'neeeen', '.nnnn.'], 1, hy + 8);
    else b.stamp(bare || sliding ? ['.nn.', 'n..n'] : ['n..n', '.nn.'], 2, hy + 9);
    f.add(b);
    if (sliding) {
      // hangs from the wall by its claws
      for (const y of [5, 9]) f.stamp(['.nnnnn', 'naaaaw', 'naaaaw', '.nnnnn'], 4, y);
    }
    lost.each((x, y, v) => { if (!f.get(x, y)) f.set(x, y, v); });
  },
  // the tiger drops out from behind its stripes. They need a moment to notice
  scatter: (x, y, a, b) => ((y + 60) % 4 === 0
    ? { wait: 0.24 + ((y + 60) % 5) * 0.03, vx: y % 8 ? 26 : -26, vy: 0, fall: 0, stay: 0.55 }
    : { wait: 0.02 + a * 0.05, vx: (x - 1) * 1.2, vy: 0, fall: 420 + b * 160 }),
};
