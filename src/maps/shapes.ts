import { COLS, ROWS } from '../core/constants';
import { Rng } from '../core/rng';
import type { Landmark, Shape, Tile } from '../core/types';

/**
 * Maps made of parts: fountains and cakes, islands and bridges of light, trees
 * and saplings. Each of these functions puts the parts of one map together, in
 * another way for every number. The engine picks one of them for every new level.
 */
const at = (col: number, row: number): Tile => ({ col, row });

class Ground {
  private readonly tiles = Array.from({ length: ROWS }, () => Array<string>(COLS).fill('.'));
  fill(col: number, row: number, wide: number, high: number, what = '#'): this {
    for (let r = Math.max(0, row); r < Math.min(ROWS, row + high); r++) for (let c = Math.max(0, col); c < Math.min(COLS, col + wide); c++) this.tiles[r]![c] = what;
    return this;
  }
  get base(): string[] { return this.tiles.map(r => r.join('')); }
}

/** Cuts `room` into so many parts of `least` tiles or more. */
function split(room: number, parts: number, least: number, rng: Rng): number[] {
  const out = Array<number>(parts).fill(least);
  for (let left = room - parts * least; left > 0; left--) out[rng.int(0, parts - 1)]!++;
  return out;
}

/** The same the other way round. `wide`: how many columns its machines take when they don't say. */
function flip(s: Shape, wide: number): Shape {
  const turn = (params?: Record<string, number>) => params && Object.fromEntries(Object.entries(params).map(([k, v]) => [k, ['across', 'drift', 'way'].includes(k) ? -v : v]));
  const other = (t: Tile) => at(COLS - 1 - t.col, t.row);
  return {
    base: s.base.map(r => [...r].reverse().join('')), starts: s.starts.map(other), goals: s.goals.map(other),
    landmarks: s.landmarks?.map(({ params, short, ...l }): Landmark => ({
      ...l, col: COLS - l.col - (l.cols ?? wide), ...(params && { params: turn(params)! }),
      ...(short && { short: { ...short, ...(short.params && { params: turn(short.params)! }), ...(short.cols && l.cols && { col: COLS - l.col - short.cols }) } }),
    })),
  };
}

/** Two banks, up to two islands between them, a bridge of light over every gap, and something high up. */
function firstLight(rng: Rng): Shape {
  const g = new Ground().fill(0, 23, COLS, 1, '~'), islands = rng.int(0, 2), left = rng.int(6, 9), right = rng.int(6, 9), wide = rng.int(3, islands === 2 ? 4 : 6);
  const low = rng.int(18, 20), far = rng.int(17, 20);
  g.fill(0, low, left, 9).fill(0, low - 2, 3, 2).fill(COLS - right, far, right, 9).fill(COLS - 3, far - 2, 3, 2);
  const landmarks: Landmark[] = [], goals = [at(COLS - 2, far - 3), at(COLS - right + 1, far - 1)];
  let col = left;
  split(COLS - left - right - islands * wide, islands + 1, 8, rng).forEach((gap, i, all) => {
    const cols = Math.min(12, Math.max(5, gap - rng.int(3, 6)));
    landmarks.push({ type: 'landmark.daybreak', col: col + ((gap - cols) >> 1), row: rng.int(16, 19), cols, params: { phase: Number((i * 0.4).toFixed(1)) }, short: { cols: 5 } });
    col += gap;
    if (i === all.length - 1) return;
    const top = rng.int(13, 17);
    g.fill(col, top, wide, ROWS).fill(col + 1, top - 2, Math.max(1, wide - 3), 2);
    col += wide;
  });
  const shelf = rng.int(5, 7), over = rng.int(18, 34), row = rng.int(8, 11);
  g.fill(over, row, shelf, 2);
  goals.push(at(over + (shelf >> 1), row - 1));
  if (rng.chance(0.7)) g.fill(over > 26 ? rng.int(8, 14) : rng.int(34, 40), rng.int(10, 13), 5, 1, '=');
  return { base: g.base, landmarks, starts: [at(1, low - 3), at(left - 2, low - 1)], goals };
}

/** Cakes of all heights, and a fountain in every gap between them. */
function sugarRush(rng: Rng): Shape {
  const g = new Ground().fill(0, 23, COLS, 1, '~'), pits = rng.int(2, 4), many = pits === 4, right = many ? 6 : rng.int(6, 8), left = many ? 4 : rng.int(4, 6), wide = many ? 4 : rng.int(5, pits === 2 ? 10 : 7);
  g.fill(0, 19, left, 9).fill(COLS - right, 19, right, 9);
  const landmarks: Landmark[] = [], shelf = rng.int(6, 8), goals = [at(1, shelf - 1), at(5, shelf - 1)];
  g.fill(0, shelf, 7, 2);
  let col = COLS - right;
  const phase = rng.next();
  split(COLS - left - right - (pits - 1) * wide, pits, 6, rng).forEach((gap, i) => {
    const rows = rng.int(3, 6);
    landmarks.push({ type: 'landmark.soda', col: col - gap + ((gap - 4) >> 1), row: 23 - rows, rows, params: { high: rng.int(7, 10), throw: 3, phase: Math.floor(((phase + i * 0.37) % 1) * 20) / 20 } });
    col -= gap;
    if (i === pits - 1) return;
    const top = rng.int(13, 18);
    col -= wide;
    g.fill(col, top, wide, ROWS);
    if (!many && rng.chance(0.7)) g.fill(col + 1, top - 2, wide - 2, 2);
    if (goals.length < 4 && col > 9 && rng.chance(0.6)) { const row = rng.int(5, 7); g.fill(col, row, 5, 1, '='); goals.push(at(col + 2, row - 1)); }
  });
  return { base: g.base, landmarks, starts: [at(COLS - 2, 18), at(COLS - right + 1, 18)].filter((s, i, all) => !i || all[0]!.col - s.col > 2), goals };
}

/** A hall with one flue or two to bounce up in, and a crane wherever there is room for one. */
function nightShift(rng: Rng): Shape {
  const g = new Ground().fill(0, 22, COLS, 2), flues = rng.int(1, 2), leftTop = rng.int(7, 11), rightTop = rng.int(7, 11);
  g.fill(0, leftTop, 6, 2).fill(COLS - 6, rightTop, 6, 2);
  for (const [col, top] of [[0, leftTop], [COLS - 4, rightTop]] as const) if (rng.chance(0.7)) g.fill(col, top + 6, 4, 1, '=');
  const starts = [at(3, 21), at(COLS - 4, 21)], goals = [at(1, leftTop - 1), at(COLS - 2, rightTop - 1)], mids: number[] = [];
  for (let i = 0; i < flues; i++) {
    const mid = flues === 1 ? rng.int(17, 23) : i ? rng.int(28, 30) : rng.int(10, 13), top = rng.int(3, 6), foot = rng.int(15, 17);
    mids.push(mid);
    g.fill(mid, top, 3, 1).fill(mid + 6, top, 3, 1).fill(mid + 1, top + 1, 2, foot - top).fill(mid + 6, top + 1, 2, foot - top);
    goals.push(at(mid + 1, top - 1));
    if (flues === 1) goals.push(at(mid + 7, top - 1));
    starts.push(at(mid + 4, 21));
  }
  const crane = (from: number, to: number, top: number, phase: number): void => {
    const cols = 3, across = to - from - cols;
    if (across >= 1) landmarks.push({ type: 'landmark.crane', col: from, row: 20, cols, params: { lift: Math.min(12, 20 - top), across: Math.min(14, across), speed: 5, wait: 0.75, phase } });
  };
  const landmarks: Landmark[] = [];
  crane(7, mids[0]! - 1, leftTop, 0.95);
  if (mids[1]) crane(mids[0]! + 11, mids[1] - 2, rng.int(8, 11), 0.4);
  const end = COLS - 7, from = mids[mids.length - 1]! + 11;
  if (end - from >= 5) landmarks.push({ type: 'landmark.crane', col: end - 3, row: 20, cols: 3, params: { lift: Math.min(12, 20 - rightTop), across: -Math.min(14, end - from - 3), speed: 5, wait: 0.75, phase: 0 } });
  return { base: g.base, landmarks, starts, goals };
}

/** A cave: stone hanging from above, a few ledges, and caps to be thrown up by. */
function glowCaps(rng: Rng): Shape {
  const g = new Ground().fill(0, 0, COLS, 2).fill(0, 0, 1, ROWS).fill(COLS - 1, 0, 1, ROWS).fill(0, 2, rng.int(4, 9), 1).fill(0, 3, 3, 2).fill(COLS - rng.int(4, 9), 2, 9, 1).fill(COLS - 3, 3, 3, 2);
  g.fill(1, 23, COLS - 2, 1, '~');
  const bank = rng.int(7, 9), high = rng.int(12, 15), wide = rng.int(9, 11), floor = rng.int(19, 20);
  g.fill(0, floor, bank, 9).fill(COLS - wide, high, wide, 2).fill(COLS - 5, high, 5, ROWS);
  for (let i = 0, n = rng.int(2, 4), col = rng.int(10, 13); i < n; i++, col += rng.int(8, 11)) {
    const w = rng.int(2, 4), long = rng.int(2, 6);
    g.fill(col, 2, w, long).fill(col + (w > 2 ? 1 : 0), 2 + long, Math.max(2, w - 2), rng.int(0, 2));
  }
  const landmarks: Landmark[] = [], caps = rng.int(3, 4), gaps = split(COLS - bank - 5 - caps * 3, caps, 2, rng);
  let col = bank;
  gaps.forEach((gap, i) => {
    col += gap;
    const stem = rng.int(2, 6);
    landmarks.push({ type: 'landmark.glowcap', col, row: 23 - stem, params: { stem }, ...(i === 1 && { short: { params: { stem: 1, power: 4 } } }) });
    col += 3;
  });
  for (let i = rng.int(1, 2); i > 0; i--) g.fill(i === 1 ? rng.int(12, 18) : rng.int(24, 31), rng.int(12, 16), rng.int(3, 5), 2);
  return { base: g.base, landmarks, starts: [at(1, floor - 1), at(bank - 2, floor - 1)], goals: [at(COLS - 3, high - 1), at(COLS - wide + 1, high - 1)] };
}

/** Trees of all heights, and a sapling or two that never stop growing. */
function happyTrees(rng: Rng): Shape {
  const g = new Ground().fill(0, 23, COLS, 1, '~'), trees = rng.int(1, 3), goals: Tile[] = [], landmarks: Landmark[] = [];
  const tree = (col: number, wide: number, top: number): void => { g.fill(col, top, wide, 2).fill(col + ((wide - 3) >> 1), top + 2, 3, ROWS); };
  const first = rng.int(7, 8), last = rng.int(7, 8), floor = rng.int(18, 20), end = rng.int(10, 14);
  g.fill(0, floor, first, 2).fill(2, floor + 2, 3, ROWS).fill(COLS - last, end, last, 2).fill(COLS - 6, end + 2, 3, ROWS);
  goals.push(at(COLS - 2, end - 1), at(COLS - last + 1, end - 1));
  const crowns = Array.from({ length: trees }, () => rng.int(5, trees === 1 ? 9 : 6)), gaps = split(COLS - first - last - 5 - crowns.reduce((a, b) => a + b, 0), trees + 1, trees === 3 ? 3 : 4, rng);
  gaps[0]! += 5; // nobody gets off the first tree alone, but on from there
  let col = first, tall = false;
  gaps.forEach((gap, i) => {
    if (gap >= 6 && landmarks.length < 2) landmarks.push({ type: 'landmark.sapling', col: col + ((gap - 3) >> 1), row: 19, params: { grow: rng.int(6, 10), root: 4 } });
    col += gap;
    const wide = crowns[i];
    if (!wide) return;
    const top = !tall && rng.chance(0.6) ? rng.int(6, 8) : rng.int(13, 18);
    tree(col, wide, top);
    if (top < 9) {
      tall = true;
      goals.push(at(col + 1, top - 1));
      const trunk = col + ((wide - 3) >> 1);
      for (const [side, row] of [[-3, rng.int(11, 13)], [3, rng.int(13, 16)]] as const) g.fill(trunk + side, row, 3, 1, '=');
    }
    col += wide;
  });
  // on its shorter shift it stands where it is no help with the first step
  if (landmarks.length === 1 && gaps[trees]! >= 4) landmarks[0] = { ...landmarks[0]!, short: { col: COLS - last - ((gaps[trees]! + 3) >> 1), params: { grow: 5 } } };
  else landmarks[0] = { ...landmarks[0]!, short: { cols: 2, params: { grow: 1, root: 1 } } };
  return { base: g.base, landmarks, starts: [at(1, floor - 1), at(first - 2, floor - 1)], goals };
}

/** Clouds, big and small, with a balloon or two going up between them. */
function cloudNine(rng: Rng): Shape {
  const g = new Ground().fill(0, 23, COLS, 1, '~'), right = rng.int(10, 13), floor = rng.int(16, 18), left = rng.int(9, 12), high = rng.int(7, 9);
  g.fill(COLS - right, floor, right, 2).fill(COLS - right, floor + 2, right - 4, 1).fill(0, high, left, 2).fill(1, high + 2, left - 3, 1);
  const goals = [at(1, high - 1), at(left - 3, high - 1)], two = rng.chance(0.6), wall = rng.int(15, 18), top = rng.int(4, 7);
  g.fill(wall, top, 4, rng.int(7, 10));
  goals.push(at(wall + 1, top - 1));
  if (rng.chance(0.6)) { const col = rng.int(36, 40), row = rng.int(5, 8); g.fill(col, row, 7, 2); goals.push(at(col + 3, row - 1)); }
  for (let i = rng.int(1, 2); i > 0; i--) g.fill(i === 1 ? rng.int(3, 9) : rng.int(21, 24), rng.int(14, 18), 5, 1, '=');
  const landmarks: Landmark[] = [{ type: 'landmark.balloon', col: rng.int(27, 31), row: rng.int(17, 19), params: { up: rng.int(9, 12), drift: -rng.int(3, 6) } }];
  if (two) landmarks.push({ type: 'landmark.balloon', col: rng.int(11, 13), row: rng.int(18, 20), params: { up: rng.int(6, 9), drift: rng.int(-2, 1) } });
  return { base: g.base, landmarks, starts: [at(COLS - 2, floor - 1), at(COLS - right + 1, floor - 1)], goals };
}

interface Kit { build(rng: Rng): Shape; /** How wide its machine is. */ wide: number; /** The numbers of those that came out well. */ good: readonly number[] }
export const KITS: Readonly<Record<string, Kit>> = {
  'first-light': { build: firstLight, wide: 8, good: [7, 16, 25, 35, 38, 42, 44] },
  'happy-trees': { build: happyTrees, wide: 3, good: [11, 25, 46, 79, 96, 98, 117] },
  'cloud-nine': { build: cloudNine, wide: 2, good: [7, 11, 16, 27, 30, 42, 56] },
  'sugar-rush': { build: sugarRush, wide: 4, good: [3, 7, 14, 16, 22, 24, 30] },
  'night-shift': { build: nightShift, wide: 4, good: [1, 5, 10, 13, 21, 26, 35] },
  'glow-caps': { build: glowCaps, wide: 3, good: [5, 8, 19, 30, 34, 45, 54] },
};

/** One way to put this map together. Every other one runs the other way round. */
export function shape({ build, wide }: Kit, nr: number): Shape {
  const made = build(new Rng(nr * 7919));
  return nr % 2 ? made : flip(made, wide);
}
export const shapesOf = (id: string): Shape[] => { const kit = KITS[id]; return kit ? kit.good.map(nr => shape(kit, nr)) : []; };
