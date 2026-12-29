import type { Creature } from '../creature';
import { Frame, INK, MAIN, SHADE } from '../frame';
import { COAT } from './coat';
import { eye, mod, moodOf, now, slip } from './kit';

/** The snake from an old phone, screen light included. Grows with every bite, until it bites itself. */
const SQUARE = ['aaaaa', 'aeeea', 'aeeea', 'aeeea', 'aaaaa'];
const HEAD = ['aaaaaaaaa', 'aeeeaeeea', 'aeeeaeeea', 'aeeeaeeea', 'aaaaaaaaa', 'aeeeeeeea', 'aeaaaaaaa', 'aeeeeeeea', 'aaaaaaaaa'];
const FOOD = ['aaaaa', 'aaeaa', 'aeaea', 'aaeaa', 'aaaaa'];
type Cell = readonly [number, number];
/** From the neck to the tail, cells of 4 px: x and up. */
const COIL: readonly Cell[] = [[1, 0], [0, 0], [-1, 0], [-2, 0], [-2, 1], [-3, 1], [-3, 0], [-4, 0], [-4, 1], [-4, 2], [-4, 3], [-3, 3]];

export const bit: Creature = {
  id: 'bit', name: 'Bit', ...COAT.lcd, offset: 142.9, back: 0,
  dance: { tempo: 2.3, steps: ['robot', 'step', 'negative', 'robot'] },
  legs: { walk: { stride: 16, stance: 8, lift: 1 }, run: { stride: 16, stance: 8, lift: 1 }, front: 6, stand: [0, 6] },
  build(out, pose) {
    const f = new Frame(), { move } = pose, sliding = move === 'slide', going = move === 'walk' || move === 'run' || move === 'skid', air = move === 'jump' || move === 'fall';
    let cells: Cell[], late = 0, hy = 1, food: Cell | undefined, over = false;
    if (going || sliding) {
      // one square at a time. What is in between was never shown
      const at = sliding ? Math.floor(pose.clock * 7) : Math.floor(pose.distance / 4), high = (i: number): number => (mod(at - i, 6) < 3 ? 0 : 1);
      late = sliding ? 0 : -mod(pose.distance, 4); hy = 5;
      cells = [];
      for (let i = 1; i <= (move === 'run' ? 7 : 6); i++) {
        if (high(i) !== high(i - 1) && i > 1) cells.push([-i, high(i - 1)]);
        cells.push([-i, high(i)]);
      }
      cells.unshift([0, 0]);
    } else if (air) {
      const down = move === 'jump' ? -1 : 1;
      cells = [[-1, 1], [-1, 1 + down], [-2, 1 + down], [-2, 1 + 2 * down], [-3, 1 + 2 * down], [-3, 1 + 3 * down]];
    } else {
      const t = mod(pose.clock, 9.5), playing = move === 'idle' && pose.clock > 0 && pose.glitch > 0.1, long = move === 'win' ? 12 : playing ? Math.min(12, 4 + Math.floor(t)) : 8;
      cells = COIL.slice(0, long);
      if (playing && long < 12) food = COIL[long];
      over = playing && t > 8.2;
    }
    const at = ([cx, cy]: Cell): [number, number] => [1 + cx * 4 + late, 9 - cy * 4];
    if (food && Math.floor(pose.clock * 3) % 3) f.stamp(FOOD, ...at(food));
    // now and then one square is shown in the wrong place
    cells.forEach((cell, i) => { const [x, y] = at(cell); f.stamp(SQUARE, x, y + (cell[1] ? -4 * Math.abs(Math.sign(slip(pose, 770 + i, 2))) : 0)); });
    const squash = pose.thud > 0.4 ? 1 : 0, x = 1 + late + Math.min(0, 4 * Math.sign(slip(pose, 785, 2))), y = hy + squash - (pose.stretch > 0 ? 1 : 0);
    f.stamp(HEAD, x, y);
    const mood = over ? 'dead' : moodOf(pose, 'open'), look: [number, number] = [move === 'idle' && now(pose, 4.2, 1.2) ? -1 : 1, air ? pose.rise : 0];
    for (const ex of [x + 1, x + 5]) f.stamp(['www', 'www', 'www'], ex, y + 1);
    eye(f, x + 1, y + 1, 3, 3, mood, { look, pupil: [2, 2] }); eye(f, x + 5, y + 1, 3, 3, mood, { look, pupil: [2, 2] });
    if (move === 'win') f.stamp(['eeeeeee', 'ewwwwwe', 'eeeeeee'], x + 1, y + 5);
    // game over: the screen turns itself around, twice
    if (over && Math.floor(pose.clock * 4) % 2) f.each((cx, cy, v) => { if (v === MAIN) f.set(cx, cy, SHADE); else if (v === SHADE) f.set(cx, cy, MAIN); });
    if (move === 'hurt') f.set(x + 8, y + 8, INK);
    out.add(sliding ? f.ontoWall() : f);
  },
  cheer: age => ({ up: Math.floor(Math.max(0, Math.sin(Math.min(1, age / 0.7) * Math.PI)) * 2) * 4, facing: 1, stretch: 0 }),
  // square by square, from the tail
  scatter: (x, y) => ({ wait: Math.max(0, Math.floor((x + 19) / 4)) * 0.05, vx: 0, vy: 0, fall: Math.floor((y + 23) / 4) % 2 ? 170 : 110 }),
};
