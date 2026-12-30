import { COLS, PLAYER_H, PLAYER_W, ROWS, TILE } from '../core/constants';
import { standIn } from '../core/geometry';
import type { Level, Vec } from '../core/types';
import { baseAt, mapById } from '../maps';
import { occupied } from '../pieces';
import { isPower } from './powers';
import { probe } from './probe';
import { isSky } from './theme';
import { middle, type Area } from './ways';

/** Over the top: how much of a way went above everything there is, and what it simply passed over. */
export interface Over {
  /** Share of the way with nothing built above it, from 0 to 1. */
  above: number;
  /** Share of the way above the top edge of the screen. */
  outside: number;
  /** Deadly things in the level, and those that were far below when the player came by. */
  hazards: number; passed: number;
}

/** Further away than this and a hazard may just as well not be there. More than what is left at the top of a good jump over it. */
const FAR_BELOW = 3 * TILE;

/** The highest thing in every column, in px. Where there is nothing at all: as high as what stands beside it. */
export function skyline(level: Level): number[] {
  const map = mapById(level.mapId), tops = Array.from({ length: COLS }, (_, col) => {
    for (let row = 0; row < ROWS; row++) if (!'.~'.includes(baseAt(map, col, row))) return row * TILE;
    return Infinity;
  });
  for (const p of level.pieces) {
    if (isPower(p) || isSky(p)) continue;
    for (const r of occupied(p)) {
      for (let col = Math.max(0, Math.floor(r.x / TILE)); col < Math.min(COLS, Math.ceil((r.x + r.w) / TILE)); col++) tops[col] = Math.min(tops[col]!, r.y);
    }
  }
  const beside = (col: number, step: number): number => { while (col >= 0 && col < COLS && tops[col] === Infinity) col += step; return tops[col] ?? Infinity; };
  return tops.map((y, col) => (y < Infinity ? y : Math.min(beside(col, -1), beside(col, 1))));
}

export function over(level: Level, path: readonly Vec[]): Over {
  const tops = skyline(level), way = middle(path);
  let all = 0, above = 0, outside = 0;
  for (let i = 1; i < way.length; i++) {
    const { x, y } = way[i]!, far = Math.hypot(x - way[i - 1]!.x, y - way[i - 1]!.y);
    if (far > 3 * TILE) continue; // through a portal, or back at the start
    const c0 = Math.max(0, Math.floor(x / TILE)), c1 = Math.min(COLS - 1, Math.floor((x + PLAYER_W - 1) / TILE));
    all += far;
    if (y + PLAYER_H <= Math.min(tops[c0]!, tops[c1]!) + 2) above += far;
    if (y + PLAYER_H <= 0) outside += far;
  }
  let hazards = 0, passed = 0;
  for (const p of level.pieces) {
    const list = probe(p).hazards;
    if (!list.length) continue;
    hazards++;
    const x0 = Math.min(...list.map(h => h.x)), x1 = Math.max(...list.map(h => h.x + h.w)), y0 = Math.min(...list.map(h => h.y));
    const by = path.filter(v => v.x < x1 && v.x + PLAYER_W > x0);
    if (by.length && by.every(v => v.y + PLAYER_H <= y0 - FAR_BELOW)) passed++;
  }
  return { above: all ? above / all : 0, outside: all ? outside / all : 0, hazards, passed };
}

/** Everywhere above everything there is, and near the start and the goal. `slack`: px one may dip below. `away`: tiles to keep above what is deadly. */
export function overhead(level: Level, slack = 2, away = 1): Area {
  const tops = skyline(level), ends = [level.start, level.goal].map(standIn), hazards = level.pieces.flatMap(p => probe(p).hazards);
  return (x, y) => {
    if (ends.some(e => Math.hypot(e.x - x, e.y - y) < 4 * TILE)) return true;
    const c0 = Math.max(0, Math.floor(x / TILE)), c1 = Math.min(COLS - 1, Math.floor((x + PLAYER_W - 1) / TILE)), feet = y + PLAYER_H;
    return feet <= Math.min(tops[c0]!, tops[c1]!) + slack && !hazards.some(h => h.x < x + PLAYER_W && h.x + h.w > x && feet > h.y - away * TILE);
  };
}

/** Would a player say that they just flew over it all? */
export const isOver = (o: Over): boolean => o.outside >= 0.12 || (o.above >= 0.6 && o.passed > 0 && o.passed >= o.hazards / 2);
