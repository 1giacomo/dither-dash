import { bayer } from '../../design/dither';
import type { Creature } from '../creature';
import { Frame, INK, MAIN, SHADE } from '../frame';
import type { Gait } from '../pose';
import { COAT } from './coat';
import { chain, eye, now, slip, step, wave, type Mood } from './kit';

/** A chameleon, certain that nobody can see it. */
const HEAD = [
  '..aa......',
  '.baaaa....',
  'bbaaaaaa..',
  'baaaaaaaaa',
  'baaaaaaaaa',
  'caaaaannnn',
  '.cbaaaaaa.',
];
const CURL = ['..aaaa....', '.aabbaa...', 'aa....aa..', 'ab.aa..b..', 'ab.ab..b..', 'aa..aabb..', '.aa.......', '..aaaaaaaa', '...bbbbbbb'];
const WALK: Gait = { stride: 14, stance: 8, lift: 2 }, RUN: Gait = { stride: 26, stance: 9, lift: 3 };

export const alpha: Creature = {
  id: 'alpha', name: 'Alpha', ...COAT.chameleon, offset: 19.9, back: 5,
  dance: { tempo: 1.5, steps: ['sway', 'negative', 'wave', 'moonwalk'] },
  legs: { walk: WALK, run: RUN, front: 7, stand: [0, 6] },
  build(out, pose) {
    const f = new Frame(), { move } = pose, air = move === 'jump' || move === 'fall', going = move === 'walk' || move === 'run';
    // one step forward, half a step back, in case somebody noticed
    const rock = move === 'idle' || move === 'walk' ? Math.round(wave(pose, 0.8) * 0.9) : 0, down = pose.thud > 0.4 ? 1 : 0;
    const y = 5 - pose.bob + down;
    const paws = [[-2, 0, 'ee'], [6, 0.5, 'ee'], [0, 0.5, 'aa'], [8, 0, 'aa']] as const;
    for (const [i, [hip, shift, sole]] of paws.entries()) {
      const foot = air ? { x: hip + (i % 2 ? 2 : -2), lift: 1 } : step(pose, hip, shift, WALK, RUN);
      f.line(hip + 1 + rock, y + 4, foot.x + 1, 12 - foot.lift, i < 2 ? SHADE : MAIN);
      f.stamp([sole + sole[0]], foot.x, 13 - foot.lift);
    }
    // the tail is a spiral, and unrolls when things get serious
    const loose = air || move === 'run';
    if (loose) f.path(chain(-3 + rock, y + 2, 11, 1.5, i => 0.5 + pose.rise * 0.6 - i * 0.3 * (0.55 + i * 0.045)), 2, 'b');
    else f.stamp(CURL, -13 + rock, y - 3 + Math.round(wave(pose, 0.4) * 0.8));
    const b = new Frame();
    b.disc(0, y + 1.5, 3.8, 'a', 'c');
    b.disc(4, y + 1, 4.2, 'a', 'c');
    for (let i = 0; i < 4; i++) b.stamp(['b'], -2 + i * 2, y - 3 - (i === 1 || i === 2 ? 1 : 0));
    // stripes it thinks are the wall behind it
    for (let i = 0; i < 3; i++) b.path([[-2 + i * 3, y - 1], [-1 + i * 3, y + 3]], 1, 'd');
    b.stamp(HEAD, 5, y - 5);
    f.add(b, rock, 0);

    // fading away, all of it except what gives it away: the outline, the eye and the tail
    const seen = move === 'win' || move === 'hurt', gone = seen ? 0 : pose.glitch * (going || air ? 0.35 + 0.3 * wave(pose, 1.3) : 0.52 + 0.4 * wave(pose, 0.22));
    if (gone > 0.05) {
      const holes: [number, number][] = [];
      f.each((x, row) => {
        const inside = f.get(x - 1, row) && f.get(x + 1, row) && f.get(x, row - 1) && f.get(x, row + 1);
        if (inside && x > -4 && row < 12 && bayer((x + pose.distance) & 7, row & 7) < gone) holes.push([x, row]);
      });
      for (const [x, row] of holes) f.set(x, row, 0);
    }
    // the eye turns on its own, and is much too big to hide
    const dart = pose.clock ? Math.floor(pose.clock * 1.6) % 4 : 0;
    const look: [number, number] = going || !pose.clock ? [1, 0] : ([[1, 0], [-1, -1], [1, -1], [-1, 1]] as const)[dart] as [number, number];
    const mood: Mood = move === 'hurt' ? 'dead' : move === 'win' ? 'happy' : pose.blink ? 'shut' : air || pose.move === 'slide' ? 'wide' : 'open';
    const ex = 8 + rock + slip(pose, 110, 2), ey = y - 5;
    f.disc(ex + 1.5, ey + 1.5, 3, 'a', 'b');
    eye(f, ex, ey, 4, 4, mood, { look, pupil: [2, 2] });
    if (now(pose, 5.2, 0.3) && move === 'idle') f.set(16, y, INK);
    if (air) f.pitch(-pose.rise * 3);
    out.add(move === 'slide' ? f.ontoWall() : f);
  },
  cheer: age => ({ up: age < 0.9 ? Math.round(Math.abs(Math.sin((age / 0.3) * Math.PI)) * 4) : 0, facing: 1, stretch: 0 }),
  // for once it really disappears, from the tail to the nose
  scatter: (x, _y, a) => ({ wait: Math.max(0, x + 8) * 0.016 + a * 0.1, vx: 0, vy: 0, fall: 0 }),
};
