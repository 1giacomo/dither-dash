import type { Creature } from '../creature';
import { Frame } from '../frame';
import type { Gait } from '../pose';
import { beads, hollow, legBones, ribs } from './bones';
import { COAT } from './coat';
import { chain, mod, moodOf, now, slip, wave } from './kit';

/** A cat on its ninth attempt. Falls apart, thinks about it, gets up as if nothing had happened. */
const SKULL = [
  'a.......a.',
  'aa.....aa.',
  'aaaaaaaaaa',
  'aaaaaaaaaa',
  'aaaaaaaaaa',
  'aaaaaaaaaa',
  'aaaaannaaa',
  '.aaaaaaaa.',
  '..w.a.a.w.',
];
const HEAP = [
  '......aa....a...',
  '.aa.aaaa..aaaa..',
  'aaaaa..aaaa..aaa',
  '.a..aaaa..aaaa.a',
];
const WALK: Gait = { stride: 16, stance: 8, lift: 1 }, RUN: Gait = { stride: 32, stance: 9, lift: 3 };

export const retry: Creature = {
  id: 'retry', name: 'Retry', ...COAT.boneCat, offset: 127.4, back: 3,
  dance: { tempo: 1.5, steps: ['sway', 'moonwalk', 'float', 'squash'] },
  legs: { walk: WALK, run: RUN, front: 7, stand: [0, 6] },
  build(out, pose) {
    const { move } = pose, sliding = move === 'slide', f = new Frame(), air = move === 'jump' || move === 'fall';
    const mood = moodOf(pose, 'open', 'open'), t = mod(pose.clock + 2, 7), down = move === 'hurt' || (move === 'idle' && pose.glitch > 0.1 && pose.clock > 0 && t > 5.2);
    const face = (x: number, y: number, tilted = 0): void => {
      const b = new Frame();
      b.stamp(SKULL, x, y);
      const ear = slip(pose, 721, 3);
      if (ear) { b.stamp(['xx', 'xx'], x, y); b.stamp(['a.', 'aa'], x + ear, y - 1); }
      const look: [number, number] = [move === 'idle' && now(pose, 4.4, 1.2) ? -1 : 1, air ? pose.rise : 0];
      hollow(b, x + 1, y + 3, 3, 3, mood, look); hollow(b, x + 6, y + 3, 3, 3, mood, look);
      if (tilted) b.pitch(tilted);
      f.add(b);
    };
    if (down) {
      // one moment, please
      const shaking = t > 6.5 ? Math.round(Math.sin(pose.clock * 40)) : 0;
      f.stamp(HEAP, -5 + shaking, 10);
      face(-2 - shaking, 2, move === 'hurt' ? -2 : 0);
      out.add(f);
      return;
    }
    const y = 5 - pose.bob + (pose.thud > 0.4 ? 2 : 0), arch = (x: number): number => y - (move === 'idle' || move === 'win' ? 2.2 : 0.8) * Math.sin(((x + 6) / 11) * Math.PI) - pose.stretch;
    beads(f, chain(-7, y - 1, 6, 2.3, i => (move === 'run' ? 0.4 : 1.4 + pose.rise * 0.4) - (i > 3 ? 0.6 * (i - 3) : 0) + 0.16 * wave(pose, 0.6, -i * 0.1)).slice(1), ['aa']);
    legBones(f, pose, [-5, 3, -3, 5], y + 1, WALK, RUN);
    ribs(f, -6, 5, arch, i => [2, 4, 4, 4, 3][i] ?? 2);
    const kick = air ? Math.round(pose.rise * 2) : 0;
    if (air) f.pitch(-kick);
    // the head is always the last to find out
    face(2 - Math.round(Math.max(0, pose.speed) * pose.glitch * 2) + slip(pose, 722, 3), y - 9 + kick - pose.stretch + (move === 'run' ? 1 : 0));
    out.add(sliding ? f.ontoWall() : f);
  },
  // too dignified for jumping
  cheer: age => ({ up: 0, facing: age > 0.3 && age < 0.6 ? -1 : 1, stretch: 0 }),
  // the ninth time
  scatter: (x, _y, a, b) => ({ wait: a * 0.06, vx: (x - 4) * 4 + (b - 0.5) * 16, vy: -34 - a * 18, fall: 170, stay: 0.1 }),
};
