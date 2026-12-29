import type { Creature } from '../creature';
import { footAt, type Gait } from '../pose';
import { COAT } from './coat';
import { eye, now, slip, wave, type Mood } from './kit';

/** A small crab with a large temper. Its claws are not always attached. */
const SHELL = ['....aaaaaa....', '..aaaaaaaaaa..', '.aaaaaaaaaaaa.', 'aaabaaaaaabaaa', 'baaaaaaaaaaaab', '.cbbaaaaaabbc.', '...ccccccc....'];
const OPEN = ['.aa...', 'aaa..a', 'aaa.aa', 'aaaaaa', 'baaaa.', '.bba..'], CLOSED = ['..aa..', '.aaaa.', 'aaaana', 'aannaa', 'baaaa.', '.bba..'];
const flip = (rows: string[]): string[] => rows.map(r => [...r].reverse().join(''));
const WALK: Gait = { stride: 8, stance: 4, lift: 1 }, RUN: Gait = { stride: 14, stance: 5, lift: 2 };

export const clip: Creature = {
  id: 'clip', name: 'Clip', ...COAT.crab, offset: 7.7, back: 2,
  dance: { tempo: 2.6, steps: ['step', 'twist', 'stomp', 'robot'] },
  legs: { walk: { stride: 16, stance: 8, lift: 1 }, run: { stride: 28, stance: 10, lift: 2 }, front: 6, stand: [0, 6] },
  build(f, pose) {
    const moving = pose.move === 'walk' || pose.move === 'run', air = pose.move === 'jump' || pose.move === 'fall', sliding = pose.move === 'slide';
    const drop = pose.thud > 0.4 ? 1 : 0, bob = (moving ? pose.bob : pose.stretch) - drop + (air ? 1 : 0);
    // six little legs in a hurry
    for (let i = 0; i < 6; i++) {
      const side = i < 3 ? -1 : 1, k = i % 3, hip = side < 0 ? 1 - k : 7 + k;
      const base = side < 0 ? -k * 2 : 6 + k * 2;
      const foot = moving ? footAt(pose.distance + (i % 2 ? 0 : (pose.move === 'run' ? RUN : WALK).stride / 2), pose.move === 'run' ? RUN : WALK, base + 2) : { x: base, lift: 0 };
      const wiggle = air || sliding ? Math.round(wave(pose, 5, i * 0.3)) : 0;
      f.path([[hip, 10], [foot.x + side * (air ? 0 : 1), 11 - foot.lift], [foot.x + wiggle, 13 - foot.lift]], 1, k ? 'e' : 'b');
    }
    const top = 5 - bob, dx = sliding ? -3 : 0;
    // eyes on stalks, brows down
    const cross: Mood = pose.move === 'hurt' ? 'dead' : pose.move === 'win' ? 'happy' : pose.blink ? 'shut' : 'angry';
    for (const [x, seed] of [[1, 1], [6, 2]] as const) {
      const off = slip(pose, seed + 20, 2);
      f.path([[x + 1 + dx, top], [x + 1 + dx + off, top - 2]], 1, 'e');
      f.disc(x + 1 + dx + off, top - 3, 2.3, 'a');
      eye(f, x + dx + off, top - 4, 3, 3, cross, { look: [sliding ? 1 : 1, 0], pupil: [1, 2], nose: x < 4 ? 1 : -1 });
    }
    f.stamp(SHELL, -2 + dx, top);
    // the mouth never smiles, except once
    f.stamp(pose.move === 'win' ? ['nnnnn', '.nnn.'] : ['.nnn.', 'n...n'], 2 + dx, top + 3);

    // claws, always up, always snapping: one behind, one over its head
    const quick = pose.move === 'win' ? 4 : pose.move === 'run' ? 3 : 1.1;
    for (const side of [-1, 1] as const) {
      const shut = pose.clock ? (pose.clock * quick + (side > 0 ? pose.glitch * 0.4 : 0)) % 1 < 0.35 : false;
      const shake = moving ? Math.round(wave(pose, 2.5, side * 0.25) * 2) : pose.move === 'win' ? Math.round(wave(pose, 3, side * 0.25) * 2) : 0;
      let x = side < 0 ? -8 : 7, y = (side < 0 ? -2 : -7) - bob + shake + (pose.move === 'fall' ? -3 : pose.move === 'jump' ? 2 : 0);
      if (sliding) { if (side > 0) { x = 6; y = -6; } else { x = -9; y = -3 + Math.round(wave(pose, 3)); } }
      // not attached: a gap that grows with the glitch
      const loose = Math.round(pose.glitch * 3) + Math.abs(slip(pose, 30 + side, 4)), at = x - (side > 0 || sliding ? 0 : loose - 1), high = side > 0 && !sliding ? loose - 1 : 0;
      const shoulder: [number, number] = [side < 0 ? -1 + dx : 9 + dx, top + (side < 0 ? 2 : 1)];
      if (loose < 2) f.path([shoulder, [at + (side < 0 ? 4 : 2), y - high + 5]], 2, 'c');
      else f.stamp(['cc', 'cc'], side < 0 ? shoulder[0] - 1 : shoulder[0], shoulder[1] - 1);
      f.stamp(side < 0 ? flip(shut ? CLOSED : OPEN) : shut ? CLOSED : OPEN, at, y - high - Math.round(pose.thud * pose.glitch * 5));
    }
    // steam
    if (pose.move === 'idle' && now(pose, 4, 0.8)) { const t = (pose.clock % 4) / 0.8; f.stamp(['ll'], 1, top - 7 - Math.round(t * 3)); f.stamp(['ll'], 7, top - 7 - Math.round(t * 3)); }
  },
  cheer: age => ({ up: age < 0.8 ? Math.round(Math.abs(Math.sin(age * 12)) * 3) : 0, facing: 1, stretch: 0 }),
  // the claws snap on without it
  scatter: (x, y, a, b) => {
    const claw = (x < -2 || x > 11) && y < 5;
    return claw ? { wait: 0, vx: x < 4 ? -8 : 8, vy: -8, fall: 34, stay: 0.4 } : { wait: 0, vx: (x - 4.5) * 2.4 + (a - 0.5) * 8, vy: -6 - b * 16, fall: 70 };
  },
};
