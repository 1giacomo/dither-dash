import { noise } from '../../design/glitch';
import type { Creature } from '../creature';
import { Frame } from '../frame';
import { COAT } from './coat';
import { eye, mod, moodOf, now, slip } from './kit';

/** A snake made of eight blocks. It learned to walk on an old phone and only turns at right angles. */
const BLOCK = ['aaae', 'aaae', 'aaae', 'eeee'];
const HEAD = ['aaaaaaaae', 'aaaaaaaae', 'aaaaaaaae', 'aaaaaaaae', 'aaaaaaaae', 'aaaaaaaae', 'eeeeeeeee'];
/** Cells from the tail to the neck, x and up. */
const COIL: readonly (readonly [number, number])[] = [[-3, 0], [-2, 0], [-1, 0], [0, 0], [1, 0], [1, 1], [0, 1]];

export const byte: Creature = {
  id: 'byte', name: 'Byte', ...COAT.viper, offset: 7.7, back: 1,
  dance: { tempo: 2.2, steps: ['robot', 'wave', 'step', 'robot'] },
  legs: { walk: { stride: 16, stance: 8, lift: 1 }, run: { stride: 16, stance: 8, lift: 1 }, front: 6, stand: [0, 6] },
  build(out, pose) {
    const f = new Frame(), { move } = pose, sliding = move === 'slide', going = move === 'walk' || move === 'run', air = move === 'jump' || move === 'fall';
    let cells: readonly (readonly [number, number])[], hx = 1, hy = -2;
    if (going || sliding || move === 'skid') {
      // the squares stay where they are on the ground, the snake moves on to the next one
      const at = sliding ? Math.floor(pose.clock * 5) : Math.floor(pose.distance / 4), rest = sliding ? 0 : mod(pose.distance, 4);
      cells = Array.from({ length: 7 }, (_, i) => [i - 5 - rest / 4, mod(at + i, 4) < 2 ? 0 : 1] as const);
      hx = 2; hy = 3 - (mod(at, 2) ? 1 : 0);
    } else if (air) {
      const down = move === 'jump' ? 1 : -1;
      cells = [[-2, -3], [-2, -2], [-1, -2], [-1, -1], [0, -1], [0, 0], [0, 1]].map(([x, y]) => [x!, down > 0 ? Math.max(-1, y! + 1) : -y! - 1] as const);
      hx = 1; hy = move === 'jump' ? 0 : 5;
    } else cells = COIL;
    const squash = pose.thud > 0.4 ? 2 : 0, beat = Math.floor(pose.clock * 6);
    for (const [i, [cx, cy]] of cells.entries()) {
      // now and then a block takes a wrong turn, never the one it stands on
      const lost = pose.clock && cy > 0 && noise(beat, 210 + i) < pose.glitch * 0.2 ? (noise(beat, 220 + i) < 0.5 ? -1 : 1) : 0;
      f.stamp(BLOCK, Math.round(cx * 4) + lost * 4, 10 - cy * 4 + (cy > 0 ? squash : 0));
    }
    const tuck = pose.stretch > 0 ? 1 : 0, x = hx + slip(pose, 230, 3), y = hy + squash - tuck;
    if (move === 'win') f.stamp(BLOCK, 3, y + 5);
    f.stamp(HEAD, x, y);
    const mood = moodOf(pose, 'open');
    for (const ex of [x + 1, x + 5]) eye(f, ex, y + 1, 3, 3, mood, { look: [move === 'idle' && now(pose, 4.2, 1.2) ? -1 : 1, air ? pose.rise : 0], pupil: [1, 3] });
    // tastes the air, in two directions
    if (move !== 'hurt' && now(pose, 1.3, 0.25)) f.stamp(['ww', '.w'], x + 6, y + 6);
    else f.stamp(['nn'], x + 5, y + 5);
    out.add(sliding ? f.ontoWall() : f);
  },
  // block by block, tail first, like game over
  scatter: (x, y) => ({ wait: Math.max(0, Math.floor((x + 14) / 4)) * 0.045, vx: 0, vy: 0, fall: (Math.floor((x + 14) / 4) + Math.floor((y + 6) / 4)) % 2 ? 160 : 60 }),
};
