import { describe, expect, it } from 'vitest';
import { Rng } from '../core/rng';
import type { Level } from '../core/types';
import { readyLevels } from '../game/ready';
import { evolve, pack, solve } from '../generator';
import { makePiece, pieceDef } from '../pieces';
import { createWorld } from '../sim/world';
import { fits, freeId, rebuilt } from './level';

/** What a player may do to a level: a few pieces away, a few of the first two kinds added, anywhere. */
function meddle(level: Level, seed: number): Level {
  const rng = new Rng(seed);
  for (let i = 0; i < 2; i++) {
    const mine = level.pieces.filter(p => !pieceDef(p.type).home);
    if (mine.length) { const gone = rng.pick(mine); level = rebuilt(level, level.pieces.filter(p => p !== gone)); }
  }
  for (let tries = 0, put = 0; tries < 200 && put < 4; tries++) {
    const piece = makePiece(rng.pick(['gadget.trampoline', 'block.single']), freeId(level), rng.int(0, 46), rng.int(2, 22));
    if (!fits({ level, world: createWorld(level), swap: () => {} }, piece)) continue;
    level = rebuilt(level, [...level.pieces, piece]);
    put++;
  }
  return level;
}

describe('the engine after somebody has built', () => {
  const levels = readyLevels().filter(l => l.pieces.length > 8);
  const some = Array.from({ length: 6 }, (_, i) => levels[Math.floor((i * levels.length) / 6)]!);
  it.each(some.map((l, i) => [l.mapId, l, i] as const))('goes on with %s, and it can still be beaten', (_, level, i) => {
    // it goes on once somebody has won, and how they did that is the proof (see `win` in flow.ts)
    let mine = level, won = null;
    for (let seed = 7 + i; !won?.solved; seed += 10) {
      expect(seed, 'nearly every level can still be beaten').toBeLessThan(40);
      won = solve(mine = meddle(level, seed));
    }
    const next = evolve({ ...mine, proof: pack(won.inputs) }, 'harder', 5 + i);
    expect(next.seed).toBe(level.seed);
    expect(next.proof?.length).toBeGreaterThan(0);
    expect(solve(next).solved).toBe(true);
  });
});
