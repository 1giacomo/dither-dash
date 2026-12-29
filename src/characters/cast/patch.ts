import { noise } from '../../design/glitch';
import type { Creature } from '../creature';
import { Frame, INK, SHADE } from '../frame';
import type { Gait } from '../pose';
import { COAT } from './coat';
import { eye, fourLegs, layer, moodOf, now, slip, wave } from './kit';

/** A rag elephant. Every time something broke it got a patch, and every patch broke something else. */
const HEAD = [
  '..aaaaaaa.',
  '.aaaaaaaaa',
  'aaaaaaaaaa',
  'aaaaaaaaaa',
  'aaaaaaaaaa',
  'aaaaaaaaaa',
  'aaaaaaaaaa',
  '.aaaaaaaaa',
  '..aaaaaaa.',
];
const EAR = [
  '..aaaa..',
  '.aaaaaa.',
  'aaaaaaaa',
  'aaaaaaaa',
  'aaaaaaaa',
  'aaaaaaaa',
  '.aaaaaa.',
  '.baaaab.',
  '..bbbb..',
];
const WALK: Gait = { stride: 16, stance: 9, lift: 1 }, RUN: Gait = { stride: 26, stance: 9, lift: 3 };

export const patch: Creature = {
  id: 'patch', name: 'Patch', ...COAT.plush, offset: 157.5, back: 4,
  dance: { tempo: 1.5, steps: ['squash', 'sway', 'stomp', 'spin'] },
  legs: { walk: WALK, run: RUN, front: 7, stand: [0, 6] },
  build(out, pose) {
    const { move } = pose, sliding = move === 'slide', f = new Frame(), air = move === 'jump' || move === 'fall', beat = Math.floor(pose.clock * 1.4), y = -pose.bob + (pose.thud > 0.4 ? 2 : 0);
    /** A square of whatever fabric was left. Tomorrow it's a different one. */
    const sew = (b: Frame, x: number, top: number, w: number, h: number, seed: number): void => {
      const cloth = pose.clock && pose.glitch > 0.1 ? Math.floor(noise(beat, 850 + seed) * 4) : seed % 4;
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        if (!b.get(x + i, top + j)) continue;
        const thread = cloth === 0 ? i % 2 : cloth === 1 ? j % 2 : cloth === 2 ? Number((i + j) % 3 === 0) : Number(i % 2 && j % 2);
        b.set(x + i, top + j, thread ? INK : SHADE);
      }
    };
    f.path([[-12, 3 + y], [-14, 6 + y + Math.round(wave(pose, 1.2))]], 1, 'e');
    fourLegs(f, pose, [-10, -1, -7, 2], 7 + y, WALK, RUN, ['aaaa', 'eeee'], ['aaa', 'eee'], 1);
    for (const [x, tone] of [[-9, 'c'], [0, 'c'], [-6, 'a'], [3, 'a']] as const) f.path([[x, 8 + y], [x, 11]], 4, tone);
    const body = new Frame();
    body.disc(-7, 4.5 + y, 5, 'a'); body.disc(-3, 4 + y, 5.4, 'a'); body.disc(1, 5 + y, 4.6, 'a');
    sew(body, -10, 2 + y, 5, 5, 1);
    layer(f, body, slip(pose, 861, 2));
    const hy = -7 + y - pose.stretch + (air ? Math.round(pose.rise) : 0), head = new Frame();
    // the trunk has been sewn on three times, and still does what it likes
    const swing = wave(pose, 0.6) * 0.8 + pose.drag * 0.3, up = move === 'win' || (move === 'idle' && pose.glitch > 0.1 && now(pose, 6.4, 1.6));
    const trunk: [number, number][] = up ? [[7, hy + 6], [9, hy + 8], [11, hy + 4], [11, hy - 1]] : [[7, hy + 6], [8, hy + 10], [8 - swing, hy + 14], [6 - swing * 1.5, hy + 17]];
    head.path(trunk, 3, 'a');
    head.stamp(HEAD, 0, hy);
    for (const [i, [x, ty]] of trunk.entries()) if (i) head.stamp([up ? 'ee' : 'eee'], Math.round(x) - 1, Math.round(ty));
    sew(head, 2, hy, 4, 2, 3);
    const mood = moodOf(pose, 'open'), look: [number, number] = [move === 'idle' && now(pose, 5.3, 1.4) ? -1 : 1, air ? pose.rise : 0];
    eye(head, 2, hy + 3, 3, 3, mood, { look, pupil: [2, 2] });
    // the other one is a button on a loose thread
    const loose = pose.glitch > 0.3 && now(pose, 3.4, 0.7) ? 3 : 0;
    if (loose) head.path([[7, hy + 3], [7, hy + 3 + loose]], 1, 'w');
    head.stamp(['eee', 'ene', 'eee'], 6, hy + 3 + loose);
    // a tusk, or a piece of white felt
    head.stamp(['ww', 'ww'], 4, hy + 8);
    layer(f, head, slip(pose, 863, 2));
    // the ears flap a little later than the rest
    const flap = Math.round(pose.rise * -3 + wave(pose, 0.5) * 0.8), ear = new Frame(), ex = -7 - slip(pose, 862, 4) - Math.round(Math.max(0, pose.speed) * 1.5);
    ear.stamp(EAR, ex, hy + 1 + flap);
    sew(ear, ex + 2, hy + 4 + flap, 4, 4, 2);
    layer(f, ear);
    out.add(sliding ? f.ontoWall() : f);
  },
  // comes apart at the seams
  scatter: (x, y, a, b) => { const part = ((x + 40) >> 2) + ((y + 40) >> 2) * 3; return { wait: (part % 4) * 0.04, vx: ((part % 5) - 2) * 11, vy: -16 - b * 6, fall: 36 + a * 10, stay: 0.15 }; },
};
