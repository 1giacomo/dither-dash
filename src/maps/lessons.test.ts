import { describe, expect, it } from 'vitest';
import { COLS, HEIGHT, PLAYER_H, ROWS, STEP, TILE } from '../core/constants';
import type { InputFrame, PlayerState } from '../core/types';
import { replay, solve } from '../generator';
import { createWorld, stepWorld } from '../sim/world';
import { baseAt, mapById } from '.';
import { lessonLevel, LESSONS, type Move } from './lessons';

/** What a player does who knows only some of the moves. `keep`: how long the jump key is held, in ticks. */
interface Player { run: boolean; keep: number; down: boolean; jump: boolean }
const KNOWS: Record<Exclude<Move, 'restart'>, Player> = {
  run: { run: false, keep: 0, down: false, jump: false },
  jump: { run: true, keep: 0, down: false, jump: false },
  high: { run: true, keep: 4, down: true, jump: true },
  drop: { run: true, keep: 60, down: false, jump: true },
  wall: { run: true, keep: 60, down: true, jump: true },
};

/**
 * Everywhere somebody can get to who knows only these moves, and no wall jumps:
 * from each place they stand, in both directions, jumping off at every point of the way.
 */
function gets(lesson: (typeof LESSONS)[number], who: Player): boolean {
  const level = lessonLevel(lesson), seen = new Set<string>(), queue: PlayerState[] = [];
  const world = createWorld(level);
  const visit = () => {
    const p = world.player;
    if (!p.grounded || p.dead) return;
    const key = `${Math.round(p.x / 6)},${Math.round(p.y)}`;
    if (!seen.has(key)) { seen.add(key); queue.push({ ...p }); }
  };
  const frame = (dir: number, jump: boolean, down = false): InputFrame => ({ left: dir < 0, right: dir > 0, up: false, down, jump, run: who.run });
  for (let i = 0; i < 20; i++) stepWorld(world, frame(0, false));
  visit();
  while (queue.length) {
    const from = queue.pop()!;
    for (const dir of [-1, 0, 1]) for (const act of ['walk', 'jump', 'down'] as const) {
      if ((act === 'jump' && !who.jump) || (act === 'down' && !who.down)) continue;
      world.player = { ...from, dead: false, finished: false, jumpHeld: false };
      for (let t = 0; t < 1.5 / STEP; t++) {
        const p = world.player;
        // a wall is no help to somebody who doesn't know what to do with it
        const again = p.wall !== 0 || p.wallCoyote !== 0;
        stepWorld(world, frame(dir, act === 'jump' && t < who.keep && !(again && t > 8 && !p.jumpHeld), act === 'down' && t < 6));
        if (p.finished) return true;
        if (p.dead || p.y > HEIGHT + PLAYER_H) break;
        visit();
        if (p.grounded && t > 12) break;
      }
    }
  }
  return false;
}

describe('the lessons', () => {
  it('are found by their id, like any other map', () => {
    for (const { map } of LESSONS) expect(mapById(map.id)).toBe(map);
  });

  for (const lesson of LESSONS) {
    const { map, move } = lesson;
    it(`${move}: has the right size, a start and a goal`, () => {
      expect(map.base).toHaveLength(ROWS);
      for (const row of map.base) expect(row).toMatch(new RegExp(`^[#=.~]{${COLS}}$`));
      for (const t of [...map.starts, ...map.goals]) {
        expect(baseAt(map, t.col, t.row)).toBe('.');
        expect('#=').toContain(baseAt(map, t.col, t.row + 1));
      }
      for (const sign of lesson.signs) expect(baseAt(map, sign.col, sign.row)).toBe('.');
    });
    it(`${move}: can be beaten with it, in a few seconds`, () => {
      const run = solve(lessonLevel(lesson));
      expect(run.solved).toBe(true);
      expect(run.inputs.length).toBeLessThan(60 * 8);
      expect(replay(lessonLevel(lesson), run.inputs)).not.toBeNull();
      if (move !== 'wall') expect(solve(lessonLevel(lesson), { walls: false }).solved, 'needs no wall jump yet').toBe(true);
    });
    if (move !== 'restart') it(`${move}: cannot be beaten without it`, () => {
      expect(gets(lesson, KNOWS[move])).toBe(false);
      // the same player gets there who knows them all, or this would prove nothing
      if (move !== 'wall') expect(gets(lesson, { run: true, keep: 60, down: true, jump: true })).toBe(true);
      else expect(solve(lessonLevel(lesson), { walls: false }).solved).toBe(false);
    });
  }
  it('begin with walking and running, and nobody has to jump there', () => {
    expect(LESSONS[0]!.move).toBe('run');
    expect(gets(LESSONS[0]!, { run: true, keep: 0, down: false, jump: false })).toBe(true);
  });
});

describe('the trap', () => {
  const lesson = LESSONS.find(l => l.trap)!, level = lessonLevel(lesson), trap = lesson.trap!;
  const from = (col: number) => solve({ ...level, start: { col, row: GROUND - 1 } }, { maxStates: 200000 });
  const GROUND = Math.round((trap.y + trap.h) / TILE);

  it('lets nobody out, not even over its walls', () => {
    for (let col = Math.ceil(trap.x / TILE); col < (trap.x + trap.w) / TILE; col += 3) expect(from(col).solved, `from column ${col}`).toBe(false);
  });
  it('is where one falls who runs or walks towards the flag, and hurts nobody', () => {
    for (const run of [false, true]) {
      const world = createWorld(level);
      for (let i = 0; i < 4 / STEP; i++) stepWorld(world, { left: false, right: true, up: false, down: false, jump: false, run });
      const { x, y, dead, grounded } = world.player;
      expect({ dead, grounded }).toEqual({ dead: false, grounded: true });
      expect(x > trap.x && x < trap.x + trap.w && y > trap.y && y < trap.y + trap.h).toBe(true);
    }
  });
});
