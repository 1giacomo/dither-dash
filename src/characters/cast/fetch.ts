import type { Creature } from '../creature';
import { Frame } from '../frame';
import type { Gait } from '../pose';
import { beads, hollow, legBones, ribs } from './bones';
import { COAT } from './coat';
import { chain, layer, mod, moodOf, slip, wave } from './kit';

/** A dog's dream: made of bones. Brings back a bone every time, and never wonders whose it is. */
const SKULL = [
  '..aaaaa.....',
  '.aaaaaaaa...',
  'aaaaaaaaaa..',
  'aaaaaaaaaaaa',
  'aaaaaaaaaaan',
  '.aaaaaaaaaaa',
];
const JAW = ['...w.w.w.w..', '..aaaaaaaa..'];
const BONE = ['a....a', 'aaaaaa', 'a....a'];
const WALK: Gait = { stride: 14, stance: 7, lift: 1 }, RUN: Gait = { stride: 28, stance: 9, lift: 3 };

export const fetch: Creature = {
  id: 'fetch', name: 'Fetch', ...COAT.boneDog, offset: 130.2, back: 2,
  dance: { tempo: 2.5, steps: ['groove', 'twist', 'hop', 'moonwalk'] },
  legs: { walk: WALK, run: RUN, front: 7, stand: [0, 6] },
  build(out, pose) {
    const { move } = pose, sliding = move === 'slide', f = new Frame(), air = move === 'jump' || move === 'fall', happy = move === 'win';
    const y = 5 - pose.bob + (pose.thud > 0.4 ? 1 : 0), wag = wave(pose, happy ? 5 : 2.8) * (move === 'hurt' ? 0 : 1);
    beads(f, chain(-7, y - 1, 5, 2, i => 1 + pose.rise * 0.4 + i * 0.12 + 0.5 * wag).slice(1), ['aa']);
    legBones(f, pose, [-5, 3, -3, 5], y + 1, WALK, RUN);
    // the hips are so happy that they come loose
    ribs(f, -6, 5, x => y - pose.stretch + (x < -2 ? Math.round(wag * pose.glitch) : 0), i => [2, 3, 4, 4, 3][i] ?? 2);
    if (air) f.pitch(Math.round(pose.rise * -2));
    // throws it, gets it, throws it
    const t = mod(pose.clock, 5), play = move === 'idle' && pose.glitch > 0.1 && t > 3, u = play ? (t - 3) / 2 : 0;
    const hx = 1 + slip(pose, 731, 3), hy = y - 9 - pose.stretch + (play ? (u < 0.15 || u > 0.9 ? 1 : -1) : 0) + (air ? Math.round(pose.rise * 2) : 0), b = new Frame(), open = play && u < 0.95 ? 2 : happy ? 1 : 0;
    b.stamp(JAW, hx, hy + 6 + open);
    b.stamp(SKULL, hx, hy);
    const mood = moodOf(pose, 'open', 'open'), look: [number, number] = [play ? 0 : 1, play ? -1 : air ? pose.rise : 0];
    hollow(b, hx + 1, hy + 2, 3, 3, mood, look); hollow(b, hx + 6, hy + 2, 3, 3, mood, look);
    // its ears and its collar are still there
    b.path(chain(hx + 1, hy, 4, 1.4, i => (pose.rise > 0.2 ? 1.6 : -1.2 + Math.abs(pose.drag) * 0.4) + i * 0.05), 2, 'e');
    f.stamp(['eeeee', '.eee.'], hx + 1, hy + 8);
    layer(f, b);
    const bone = new Frame();
    if (play) bone.stamp(Math.floor(pose.clock * 9) % 2 ? BONE : ['aa.aa', '.aaa.', '..a..', '.aaa.', 'aa.aa'], hx + 2 - Math.round(Math.sin(u * Math.PI) * 5), hy + 6 - Math.round(Math.sin(u * Math.PI) * 17));
    else if (move !== 'hurt') bone.stamp(BONE, hx + 5, hy + 6);
    layer(f, bone);
    out.add(sliding ? f.ontoWall() : f);
  },
  cheer: age => ({ up: age < 0.9 ? Math.round(Math.abs(Math.sin((age / 0.225) * Math.PI)) * 3) : 0, facing: age < 0.9 && Math.floor(age * 7) % 2 ? -1 : 1, stretch: 0 }),
  // every bone for itself
  scatter: (x, y, a, b) => { const part = ((x + 30) >> 2) * 5 + ((y + 30) >> 2) * 3; return { wait: 0, vx: ((part % 7) - 3) * 14, vy: -26 - (part % 4) * 9, fall: 150 + (a + b) * 4 }; },
};
