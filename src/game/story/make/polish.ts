import { Rng } from '../../../core/rng';
import type { InputFrame, Level, World } from '../../../core/types';
import { pack, solve } from '../../../generator';
import { cloneWorld, createWorld, stepWorld } from '../../../sim/world';

/**
 * How fast can a level be done? The run that proves a level is careful and only
 * looks for a way, not for the fastest one. This one starts from it and changes
 * a few keys at a time for as long as it helps. Slow, so it is only for making
 * the levels that come with the game.
 */

/** Ticks between the worlds that are kept, so that a change near the end does not play everything again. */
const KEEP = 15;

/** Every tick at which this run could be picked up again. */
function snapshots(level: Level, inputs: readonly InputFrame[]): World[] {
  const w = createWorld(level), out = [cloneWorld(w)];
  inputs.forEach((input, i) => { stepWorld(w, input); if ((i + 1) % KEEP === 0) out.push(cloneWorld(w)); });
  return out;
}

/** Ticks until these keys win, played from the last snapshot before the change. Infinity when they don't, or take longer than `most`. */
function ticksOf(from: World, at: number, inputs: readonly InputFrame[], most: number): number {
  const w = cloneWorld(from);
  for (let t = at; t < Math.min(inputs.length, most); t++) {
    const events = stepWorld(w, inputs[t]!);
    // a shield or a save point is nothing to build a best time on
    if (w.player.dead || events.some(e => e.type === 'power' && (e.what === 'hit' || e.what === 'load'))) return Infinity;
    if (w.player.finished) return t + 1;
  }
  return Infinity;
}

/** One small change. Returns the new keys and the first tick that is different. */
function change(run: readonly InputFrame[], rng: Rng): { inputs: InputFrame[]; from: number } {
  const inputs = [...run], at = rng.int(0, run.length - 1), long = rng.pick([1, 1, 2, 3, 5, 8, 13, 21]), end = Math.min(run.length, at + long);
  const edit = (f: (input: InputFrame) => InputFrame) => { for (let t = at; t < end; t++) inputs[t] = f(inputs[t]!); };
  switch (rng.int(0, 7)) {
    case 0: case 1: inputs.splice(at, long); break;                                    // leave something out
    case 2: inputs.splice(at, 0, ...Array.from({ length: Math.min(long, 5) }, () => run[at]!)); break; // or hold it longer
    case 3: edit(i => ({ ...i, run: true })); break;
    case 4: edit(i => ({ ...i, jump: !i.jump })); break;
    case 5: edit(i => ({ ...i, left: true, right: false, run: true })); break;
    case 6: edit(i => ({ ...i, left: false, right: true, run: true })); break;
    default: { const from = Math.max(0, at - long); edit(() => run[from]!); }           // go on with what was before
  }
  // whoever gets there sooner still has to hold something
  while (inputs.length < run.length + 5) inputs.push(run[run.length - 1]!);
  return { inputs, from: at };
}

/** A faster way to do the same. `tries`: changes that are looked at. The same numbers always give the same run. */
export function polish(level: Level, start: readonly InputFrame[], tries = 6000, seed = 1): InputFrame[] {
  const rng = new Rng(seed);
  let best = [...start], worlds = snapshots(level, best);
  for (let i = 0; i < tries; i++) {
    const { inputs, from } = change(best, rng), k = Math.min(worlds.length - 1, Math.floor(from / KEEP));
    const ticks = ticksOf(worlds[k]!, k * KEEP, inputs, best.length);
    if (ticks > best.length) continue;
    best = inputs.slice(0, ticks);
    worlds = snapshots(level, best);
  }
  return best;
}

/** The engine's best run: a quick polish for every way it finds, and a long one for the best of them. */
export function fastest(level: Level, tries = 6000): InputFrame[] {
  const { proof, ...open } = level;
  void proof;
  const starts = new Map([level, open].flatMap(l => [0, 2].map(margin => solve(l, { margin }))).filter(s => s.solved).map(s => [JSON.stringify(pack(s.inputs)), s.inputs]));
  if (!starts.size) throw new Error(`Nobody can beat ${level.mapId}, seed ${level.seed}`);
  const [best] = [...starts.values()].map(start => polish(level, start, tries / 4)).sort((a, b) => a.length - b.length);
  return polish(level, best!, tries, 2);
}
