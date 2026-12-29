import { noise } from '../../design/glitch';
import { leg, type Creature } from '../creature';
import { Frame, MAIN, SHADE } from '../frame';
import type { Gait } from '../pose';
import { COAT } from './coat';
import { chain, eye, now, wave, type Mood } from './kit';

/** An ostrich that expects the worst. Its neck gets the message in pieces. */
const FLUFF = ['...aaaaaa..', '.aaaaaaaaa.', 'aaaaaaaaaaa', 'aaaaaaaaaaa', 'baaaaaaaaab', '.cbbaaaabb.', '...cbbbc...'];
const HEAD = ['..aaaa...', '.aaaaaa..', '.aaaaaaww', '.aaaaawww', '..aaaa...'];
const TOE = ['aaa'], FAR = ['eee'];
const WALK: Gait = { stride: 22, stance: 11, lift: 3 }, RUN: Gait = { stride: 40, stance: 12, lift: 5 };

export const jitter: Creature = {
  id: 'jitter', name: 'Jitter', ...COAT.ostrich, offset: 13.6, back: 2,
  dance: { tempo: 2.9, steps: ['headbang', 'moonwalk', 'twist', 'hop'] },
  legs: { walk: WALK, run: RUN, front: 7, stand: [1, 5] },
  build(f, pose) {
    const { move } = pose, air = move === 'jump' || move === 'fall', scared = air || move === 'slide' || move === 'hurt';
    const shiver = pose.clock && move !== 'win' ? Math.floor(pose.clock * 16) % 2 : 0;
    // nobody can see it if it cannot see them: the head goes into its own feathers
    const hiding = move === 'idle' && now(pose, 6, 1.7, 0.7);
    const [back, front] = pose.feet;
    if (scared && move !== 'hurt') {
      // running on nothing
      const run = pose.clock * 22;
      back.x = 3 + Math.round(Math.cos(run) * 4); back.lift = Math.max(0, Math.round(Math.sin(run) * 3));
      front.x = 3 - Math.round(Math.cos(run) * 4); front.lift = Math.max(0, Math.round(-Math.sin(run) * 3));
    }
    const lift = move === 'win' ? 0 : pose.bob;
    leg(f, 3, 7, back, FAR, 0, SHADE);
    leg(f, 5, 7, front, TOE, 0, MAIN);

    const b = new Frame(), top = 2 + (hiding ? -1 : 0) + (pose.thud > 0.4 ? 1 : 0);
    // tail feathers and useless wings
    for (const [i, a] of [0.2, 0.7, 1.2].entries()) b.path(chain(-2, top + 2, 3, 1.3, () => a + pose.rise * 0.6 + 0.15 * wave(pose, 2, i * 0.2)), 2, i % 2 ? 'l' : 'w');
    b.stamp(FLUFF, -3, top);
    const flap = scared || move === 'run' || move === 'win' ? Math.round(wave(pose, 7) * 2) : 0;
    b.path([[3, top + 3], [-1, top + 3 - flap]], 2, 'c');
    b.path([[2, top + 4], [-2, top + 5 - flap]], 1, 'w');

    // the neck: each piece is told a little later than the one below
    const n = 7, neck: [number, number][] = [];
    const ahead = move === 'run' ? 4 : move === 'walk' ? 2 + (pose.bob ? 1 : 0) : move === 'slide' ? -5 : 1, tall = (move === 'run' ? 6 : 9) + Math.round(pose.rise * 2);
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const beat = Math.floor(pose.clock * 9 - i * 0.6), off = pose.clock ? Math.round((noise(beat, 3) - 0.5) * 5 * pose.glitch * (i > 0 && i < n ? 1 : 0.4)) : 0;
      neck.push(hiding
        ? [6 + Math.sin(t * Math.PI) * 2 - t * t * 8, top + 1 - Math.sin(t * Math.PI) * 6]
        : [5 + ahead * t * t + off, top + 1 - tall * t]);
    }
    if (hiding) b.path(neck, 2, 'b');
    else for (const [i, [x, y]] of neck.entries()) b.stamp(i % 2 ? ['ab', 'ab'] : ['aa', 'ab'], Math.round(x), Math.round(y));
    const [hx, hy] = neck[n]!;
    if (!hiding) {
      const x = Math.round(hx) - 2, y = Math.round(hy) - 3, back2 = move === 'idle' && now(pose, 1.9, 0.6);
      const head = new Frame();
      head.stamp(HEAD, x, y);
      const mood: Mood = move === 'hurt' ? 'dead' : move === 'win' ? 'happy' : pose.blink ? 'shut' : 'wide';
      eye(head, x + 2, y, 4, 4, mood, { look: [shiver ? 1 : 0.2, scared ? 1 : 0] });
      if (scared) head.stamp(['ww', 'nn', 'ww'], x + 7, y + 2);
      head.stamp(['a.a', '.a.'], x + 2, y - 2);
      // looks behind itself, all the time
      if (back2) head.each((px, py, v) => b.set(2 * x + 6 - px, py, v)); else b.add(head);
    }
    f.add(b, shiver && (move === 'idle' || scared) ? 1 : 0, -lift);
  },
  cheer: age => ({ up: Math.round(Math.abs(Math.sin(age * 14)) * (age < 0.88 ? 4 : 0)), facing: Math.floor(age * 5) % 2 && age < 0.88 ? -1 : 1, stretch: 0 }),
  // goes off like a confetti cannon
  scatter: (_x, _y, a, b) => ({ wait: 0, vx: (a - 0.5) * 60, vy: -30 * b - 4, fall: 50 }),
};
