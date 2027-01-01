/** A strict look at a level, for the tests. Written apart from the generator on purpose. */
import { COLS, HEIGHT, ROWS, TILE, WIDTH } from '../core/constants';
import { goalRect, overlaps, pieceRect, standIn } from '../core/geometry';
import type { Collider, Level, Rect } from '../core/types';
import { baseAt, mapById } from '../maps';
import { occupied, pieceDef } from '../pieces';
import { box } from '../pieces/kit';
import { createWorld, stepWorld } from '../sim/world';
import { onward } from './onward';
import { unpack } from './tape';

/** Is the way on found from the middle of the run that beats it? Whoever keeps falling there gets a practice flag. */
export function goesOn(level: Level): boolean {
  const world = createWorld(level), stood: number[] = [], tape = level.proof!;
  for (const input of unpack(tape)) { stepWorld(world, input); if (world.player.grounded && !world.player.finished) stood.push(world.tick); }
  const tick = stood[Math.floor(stood.length * 0.6)]!;
  return onward(level, tape, [tick]) === tick;
}

/** Everything that is wrong with a level, in words. */
export function faults(level: Level): string[] {
  const out: string[] = [], m = mapById(level.mapId);
  const isIn = (list: readonly { col: number; row: number }[], t: { col: number; row: number }) => list.some(o => o.col === t.col && o.row === t.row);
  if (!isIn(m.starts, level.start)) out.push('start is not one of the map');
  if (!isIn(m.goals, level.goal)) out.push('goal is not one of the map');
  if (new Set(level.pieces.map(p => p.id)).size !== level.pieces.length) out.push('ids are not unique');
  const start = standIn(level.start), body: Rect = { ...start, w: 10, h: 14 }, goal = goalRect(level.goal);
  const still: Collider[] = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const t = baseAt(m, c, r);
    if (t === '#' || t === '=') still.push(box({ x: c * TILE, y: r * TILE, w: TILE, h: t === '#' ? TILE : 6 }, t === '#' ? 'solid' : 'oneway'));
  }
  for (const p of level.pieces) {
    const d = pieceDef(p.type);
    if (!d.needsSurface && !d.step && !d.onContact && !d.force) still.push(...d.colliders({ piece: p, def: d, state: d.create(p) }));
  }
  for (const p of level.pieces) {
    const d = pieceDef(p.type), say = (what: string) => out.push(`${p.type} #${p.id}: ${what}`);
    const own = pieceRect(p), turned = p.rot % 2 === 1;
    const min = d.minSize ?? d.size, max = d.maxSize ?? d.size, cols = turned ? p.rows : p.cols, rows = turned ? p.cols : p.rows;
    if (![p.id, p.col, p.row, p.cols, p.rows].every(Number.isInteger) || p.id < 1) say('not on the grid');
    if (cols < min.cols || cols > max.cols || rows < min.rows || rows > max.rows) say(`size ${p.cols}×${p.rows}`);
    if (!(d.rotations ?? [0]).includes(p.rot)) say(`rotation ${p.rot}`);
    for (const s of d.params ?? []) if (!(p.params[s.key]! >= s.min && p.params[s.key]! <= s.max)) say(`${s.key} = ${p.params[s.key]}`);
    for (const [r, name] of [[own, 'box'] as const, ...occupied(p).map(o => [o, 'room'] as const)]) {
      if (r.x < 0 || r.y < 0 || r.x + r.w > WIDTH || r.y + r.h > HEIGHT) say(`${name} leaves the screen`);
      for (let row = 0; row < ROWS; row++) for (let col = 0; col < COLS; col++) {
        if (baseAt(m, col, row) !== '.' && overlaps(r, { x: col * TILE, y: row * TILE, w: TILE, h: TILE })) { say(`${name} overlaps the base`); row = ROWS; break; }
      }
      if (overlaps(r, body) || overlaps(r, goal)) say(`${name} covers the start or the goal`);
      for (const q of level.pieces) if (q.id > p.id && [pieceRect(q), ...occupied(q)].some(o => overlaps(r, o))) say(`${name} overlaps ${q.type} #${q.id}`);
    }
    if (d.needsSurface) {
      const [dx, dy] = [[0, 1], [-1, 0], [0, -1], [1, 0]][p.rot]!;
      const long = turned ? p.rows : p.cols;
      for (let i = 0; i < long; i++) {
        const x = own.x + (turned ? (dx! > 0 ? own.w : -1) : i * TILE + 8), y = own.y + (turned ? i * TILE + 8 : dy! > 0 ? own.h : -1);
        if (!still.some(c => overlaps(c, { x, y, w: 1, h: 1 }))) { say('floats in the air'); break; }
      }
    }
  }
  return out;
}
