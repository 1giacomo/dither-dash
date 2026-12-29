import { noise } from '../../design/glitch';
import type { Creature } from '../creature';
import { Frame } from '../frame';
import type { Gait } from '../pose';
import { beads, hollow, legBones, ribs } from './bones';
import { COAT } from './coat';
import { chain, moodOf, now, slip, wave } from './kit';

/** A giraffe down to the bones. Its neck is a very long list, and one entry is always missing. */
const SKULL = [
  '..a..a....',
  '..a..a....',
  '.aaaaaa...',
  'aaaaaaaa..',
  'aaaaaaaaa.',
  '.aaaaaaaaa',
  '....aaaaan',
  '.....a.a.a',
];
const WALK: Gait = { stride: 18, stance: 9, lift: 2 }, RUN: Gait = { stride: 32, stance: 10, lift: 4 };

export const trace: Creature = {
  id: 'trace', name: 'Trace', ...COAT.boneGiraffe, offset: 124.6, back: -2,
  dance: { tempo: 1.7, steps: ['limbo', 'wave', 'robot', 'headbang'] },
  legs: { walk: WALK, run: RUN, front: 8, stand: [0, 6] },
  build(out, pose) {
    const { move } = pose, sliding = move === 'slide', f = new Frame(), air = move === 'jump' || move === 'fall', y = 4 - pose.bob + (pose.thud > 0.4 ? 2 : 0);
    legBones(f, pose, [-5, 3, -3, 5], y + 1, WALK, RUN);
    beads(f, chain(-7, y, 4, 2, i => -0.7 + 0.5 * wave(pose, 0.8, -i * 0.1)).slice(1), ['a']);
    ribs(f, -6, 5, () => y, i => [2, 3, 4, 4, 3][i] ?? 2);
    // the neck, bone by bone. Nobody notices that one of them isn't there
    const count = 4 + (pose.stretch > 0 ? 1 : 0) - (pose.thud > 0.4 ? 1 : 0), beat = Math.floor(pose.clock * 1.3), gone = pose.glitch > 0.1 && pose.clock ? Math.floor(noise(beat, 711) * 8) : -1;
    const off = (move === 'run' ? 3 : 0) + (pose.clock ? pose.glitch * (wave(pose, 0.23) * 4 - 2 - pose.speed * 3) : 0);
    const place = (i: number): [number, number] => [Math.round(3 + ((i + 1) / count) * off + 0.6 * wave(pose, 0.6, -i * 0.12)) + slip(pose, 712 + i, 3), y - 3 - i * 3];
    for (let i = 0; i < count; i++) if (i !== gone) f.stamp(['aaa', '.a.'], ...place(i));
    // cold up there
    const [kx, ky] = place(1);
    f.stamp(['eeeee', 'eeeee', 'eeeee'], kx - 1, ky - 1);
    f.path(chain(kx - 1, ky, 5, 1.6, i => -0.9 + pose.rise * 0.9 + Math.abs(pose.speed) * 0.9 + 0.35 * wave(pose, 1.1, -i * 0.14)), 2, 'e');
    const [nx, ny] = place(count - 1), b = new Frame(), looking = move === 'idle' && now(pose, 5.6, 1.5), hx = nx - 3, hy = ny - 8 + (looking ? 1 : 0);
    b.stamp(SKULL, hx, hy);
    const mood = moodOf(pose, 'open'), look: [number, number] = [looking ? -1 : 1, air ? pose.rise : 0];
    hollow(b, hx + 1, hy + 3, 3, 3, mood, look); hollow(b, hx + 5, hy + 3, 3, 3, mood, look);
    f.add(b);
    out.add(sliding ? f.ontoWall() : f);
  },
  cheer: age => ({ up: age < 0.6 ? Math.round(Math.sin((age / 0.6) * Math.PI) * 6) : 0, facing: 1, stretch: 0 }),
  // the list is read out once more, from the top
  scatter: (x, y, a) => ({ wait: Math.max(0, y + 14) * 0.011, vx: -16 - a * 14, vy: -10, fall: 120 + x }),
};
