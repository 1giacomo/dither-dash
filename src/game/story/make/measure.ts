import { HEIGHT, PLAYER_H, PLAYER_W } from '../../../core/constants';
import type { InputFrame, Level, Rect } from '../../../core/types';
import { solve } from '../../../generator';
import { pieceDef } from '../../../pieces';
import { createWorld, stepWorld } from '../../../sim/world';

/** What can be said about a level without looking at it. For sorting out the boring ones: which of the rest is good, people decide. */
export interface Measure {
  /** How long the run takes that proves the level. */
  seconds: number;
  /** Kinds of things the way really uses: stood on, thrown by, pulled by, picked up. */
  uses: string[];
  /** Hazards one gets past by a hair. */
  misses: string[];
  /** Things that only work together. */
  teams: number;
  wallJumps: number;
  /** How often the way turns around. */
  turns: number;
  /** px between the highest and the lowest point. */
  height: number;
  /** The map's own machine is used, or there is no way without it. */
  machine: 'no' | 'used' | 'needed';
  /** All of it in one number. */
  score: number;
  /** Why nobody should bother to look. Empty = have a look. */
  boring: string[];
}

/** px between player and hazard that count as "by a hair". */
const HAIR = 12;
const apart = (a: Rect, b: Rect): number =>
  Math.hypot(Math.max(0, b.x - a.x - a.w, a.x - b.x - b.w), Math.max(0, b.y - a.y - a.h, a.y - b.y - b.h));

export function measure(level: Level, inputs: readonly InputFrame[]): Measure {
  const w = createWorld(level), uses = new Set<number>(), misses = new Set<number>();
  let wallJumps = 0, turns = 0, dir = 0, low = HEIGHT, high = 0, mark = w.player.x;
  for (const input of inputs) {
    const events = stepWorld(w, input), p = w.player, me = { x: p.x, y: p.y, w: PLAYER_W, h: PLAYER_H };
    if (p.grounded && p.groundPiece > 0) uses.add(p.groundPiece);
    wallJumps += events.filter(e => e.type === 'walljump').length;
    for (const rt of w.pieces) {
      const { id } = rt.piece;
      if (!uses.has(id)) {
        const f = rt.def.force?.(rt, p, w);
        if (f && Math.hypot(f.x, f.y) > 60) uses.add(id);
        if (events.some(e => e.type === 'bounce' || e.type === 'power') && rt.def.role !== 'hazard' && apart(me, rt.def.reach(rt.piece)) < 4) uses.add(id);
      }
      if (rt.def.role === 'hazard' && !misses.has(id) && rt.def.colliders(rt).some(c => c.kind === 'hazard' && apart(me, c) < HAIR)) misses.add(id);
    }
    low = Math.min(low, p.y); high = Math.max(high, p.y);
    if (Math.abs(p.x - mark) > 20) {
      const now = Math.sign(p.x - mark);
      if (dir && now !== dir) turns++;
      dir = now; mark = p.x;
    }
  }
  const kinds = (ids: Set<number>) => [...new Set(level.pieces.filter(p => ids.has(p.id)).map(p => p.type))].sort();
  const own = level.pieces.filter(p => pieceDef(p.type).home), seconds = inputs.length / 60, height = high - low, teams = level.teams?.length ?? 0;
  const { proof, ...open } = level;
  void proof;
  const machine = !own.length ? 'no'
    : !solve({ ...open, pieces: level.pieces.filter(p => !own.includes(p)) }, { maxStates: 4000 }).solved ? 'needed'
    : own.some(p => uses.has(p.id)) ? 'used' : 'no';
  const used = kinds(uses), missed = kinds(misses);
  const score = Math.min(seconds, 12) * 1.1 + used.length * 1.4 + Math.min(missed.length, 4) * 1.2 + teams * 3
    + Math.min(wallJumps, 4) * 0.6 + Math.min(turns, 4) * 0.7 + Math.min(height, 200) / 60 + (machine === 'needed' ? 2 : machine === 'used' ? 1 : 0);
  const boring = [
    ...(seconds < 2.8 ? ['short'] : []), ...(used.length < 2 ? ['nothing to use'] : []),
    ...(level.difficulty > 0.25 && !missed.length ? ['no danger'] : []),
  ];
  return { seconds, uses: used, misses: missed, teams, wallJumps, turns, height, machine, score, boring };
}
