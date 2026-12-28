import { describe, expect, it } from 'vitest';
import { ANIMALS } from '.';
import { PLAYER_H } from '../../core/constants';
import type { PlayerState } from '../../core/types';
import { createPlayer } from '../../sim/world';
import { frameOf } from '../creature';
import { DUST } from '../frame';
import { moveOf, poseOf, type Move } from '../pose';

const STATES: Partial<Record<Move, Partial<PlayerState>>> = {
  idle: {}, walk: { vx: 96 }, run: { vx: 152, running: true }, skid: { vx: 100, facing: -1 }, win: { finished: true }, hurt: { dead: true },
  jump: { vy: -200, grounded: false }, fall: { vy: 200, grounded: false }, slide: { vy: 60, grounded: false, wall: 1, sliding: true },
};
const player = (over: Partial<PlayerState>): PlayerState => ({ ...createPlayer({ x: 0, y: 0 }), grounded: true, ...over });

for (const animal of ANIMALS) describe(animal.name, () => {
  const picture = (move: Move, x: number, time: number, calm = false, glitch = 0.35): string[] => {
    const cells: string[] = [];
    frameOf(animal, poseOf(player({ ...STATES[move], x }), { time, calm }, animal.legs, animal.offset, { glitch })).each((cx, cy, v) => cells.push(`${cx},${cy},${v}`));
    return cells;
  };
  const rows = (cells: string[]) => cells.filter(c => !c.endsWith(`,${DUST}`)).map(c => Number(c.split(',')[1]));

  for (const move of Object.keys(STATES) as Move[]) it(`${move}: draws, repeats exactly, and respects the ground`, () => {
    expect(moveOf(player(STATES[move]!))).toBe(move);
    for (let i = 0; i < 60; i++) {
      const cells = picture(move, i, i * 0.13);
      expect(cells.length).toBeGreaterThan(90);
      expect(cells).toEqual(picture(move, i, i * 0.13));
      if (['idle', 'walk', 'skid', 'win', 'hurt'].includes(move) && !(animal.id === 'bug' && move === 'walk')) expect(Math.max(...rows(cells))).toBe(PLAYER_H - 1);
      if (move === 'run') expect(Math.max(...rows(cells))).toBeLessThan(PLAYER_H);
    }
  });

  it('stands still in calm mode, whatever the glitch is set to', () => {
    const looks = new Set<string>();
    for (let time = 0; time < 13; time += 0.05) looks.add(picture('idle', 0, time, true, 1).join());
    expect(looks.size).toBeLessThanOrEqual(2);
  });
});
