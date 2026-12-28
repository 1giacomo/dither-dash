import { describe, expect, it } from 'vitest';
import { CHARACTERS, CREATURES, DEATH_TIME, WIN_TIME, drawDeath, drawWin } from '.';
import { HEIGHT, PLAYER_H, PLAYER_W } from '../core/constants';
import type { PlayerState } from '../core/types';
import { COLOR } from '../design/palette';
import { frameOf } from './creature';
import { NIGHT } from './frame';
import { footAt, moveOf, poseOf } from './pose';

/** Just enough canvas to see which pixel got which colour. */
function paper() {
  const pixels = new Map<string, string>();
  const g = {
    fillStyle: '',
    fillRect(x: number, y: number, w: number, h: number) {
      for (const n of [x, y, w, h]) expect(Number.isInteger(n), 'whole pixels only').toBe(true);
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) pixels.set(`${x + i},${y + j}`, g.fillStyle);
    },
  };
  const at = (axis: 0 | 1) => [...pixels.keys()].map(k => Number(k.split(',')[axis]));
  return { g: g as unknown as CanvasRenderingContext2D, pixels, xs: () => at(0), ys: () => at(1) };
}
const player = (over: Partial<PlayerState> = {}): PlayerState => ({
  x: 100, y: 50, vx: 0, vy: 0, facing: 1, grounded: true, groundPiece: 0, groundPart: 0,
  coyote: 0, buffer: 0, jumpHeld: false, jumping: false, running: false, wall: 0, sliding: false, dead: false, finished: false, ...over,
});
const view = { time: 1, calm: false }, calm = { time: 1, calm: true };
const MOVES: Record<string, Partial<PlayerState>> = {
  idle: {}, walk: { vx: 96 }, run: { vx: 152, running: true }, skid: { vx: 100, facing: -1 },
  jump: { vy: -200, grounded: false }, fall: { vy: 200, grounded: false }, win: { finished: true },
};
const GROUNDED = ['idle', 'walk', 'run', 'skid', 'win'];

describe('the cast', () => {
  it('is Blip, Moss and Hex in blue, mint and violet', () => {
    expect(CHARACTERS.map(c => c.id)).toEqual(['blip', 'moss', 'hex']);
    expect(CHARACTERS.map(c => c.color)).toEqual([COLOR.blue, COLOR.mint, COLOR.violet]);
  });

  it('can be told apart without colour', () => {
    const shapes = CREATURES.map(c => {
      const cells = new Set<string>();
      frameOf(c, poseOf(player(), view, c.legs)).each((x, y) => cells.add(`${x},${y}`));
      return cells;
    });
    for (const [a, b] of [[0, 1], [0, 2], [1, 2]] as const) {
      const shared = [...shapes[a]!].filter(k => shapes[b]!.has(k)).length;
      const all = new Set([...shapes[a]!, ...shapes[b]!]).size;
      expect(shared / all, 'overlap of two silhouettes').toBeLessThan(0.75);
    }
  });
});

describe('choosing a pose', () => {
  for (const [move, state] of Object.entries(MOVES)) it(`recognises ${move}`, () => expect(moveOf(player(state))).toBe(move));
  it('skids only while the old speed points the other way', () => {
    expect(moveOf(player({ vx: -100, facing: 1 }))).toBe('skid');
    expect(moveOf(player({ vx: -100, facing: -1 }))).toBe('walk');
  });
});

describe('the step cycle', () => {
  for (const c of CREATURES) for (const move of ['walk', 'run'] as const) it(`${c.name}'s planted foot never slides in a ${move}`, () => {
    const gait = c.legs[move];
    let planted = 0;
    for (let d = -100; d < 100; d++) {
      const a = footAt(d, gait, c.legs.front), b = footAt(d + 1, gait, c.legs.front);
      if (a.lift || b.lift) continue;
      expect(d + a.x).toBe(d + 1 + b.x);
      planted++;
    }
    expect(planted).toBeGreaterThan(20);
  });
});

for (const c of CHARACTERS) describe(c.name, () => {
  const draw = (state: Partial<PlayerState>, v = view) => {
    const p = paper();
    c.draw(p.g, Object.freeze(player(state)), v);
    return p;
  };

  it('stays close to the collision box, with the feet exactly on its bottom', () => {
    for (const [move, state] of Object.entries(MOVES)) for (const facing of [1, -1] as const) for (let i = 0; i < 40; i++) {
      const flip = facing * (state.facing ?? 1);
      const p = draw({ ...state, x: 100 + i, vx: (state.vx ?? 0) * facing, facing: flip as 1 | -1 }, { time: i * 0.11, calm: false });
      const bottom = Math.max(...p.ys());
      if (GROUNDED.includes(move) && move !== 'run') expect(bottom, move).toBe(50 + PLAYER_H - 1);
      // in the air the dark rim goes around the feet as well
      expect(bottom, move).toBeLessThan(50 + PLAYER_H + (GROUNDED.includes(move) ? 0 : 1));
      expect(Math.min(...p.ys()), move).toBeGreaterThanOrEqual(50 - 9);
      expect(Math.min(...p.xs()), move).toBeGreaterThanOrEqual(100 + i - 8);
      expect(Math.max(...p.xs()), move).toBeLessThan(100 + i + PLAYER_W + 8);
    }
  });

  it('is at most 18 × 19 pixels when standing, dark rim included', () => {
    const p = draw({}, calm);
    expect(Math.max(...p.xs()) - Math.min(...p.xs()) + 1).toBeLessThanOrEqual(18);
    expect(Math.max(...p.ys()) - Math.min(...p.ys()) + 1).toBeLessThanOrEqual(19);
  });

  it('uses only its own two colours, ink and night, and dust when it skids', () => {
    const allowed = [c.color, c.shade, COLOR.ink, COLOR.night];
    for (const [move, state] of Object.entries(MOVES)) {
      for (const used of draw(state).pixels.values()) expect(move === 'skid' ? [...allowed, COLOR.dim] : allowed).toContain(used);
    }
    expect([...draw(MOVES.skid!).pixels.values()]).toContain(COLOR.dim);
  });

  it('is mirrored when it looks left', () => {
    const right = draw({ x: 0, vx: 96 }).pixels, left = draw({ x: 0, vx: -96, facing: -1 }).pixels;
    expect(left.size).toBe(right.size);
    for (const [key, value] of right) {
      const [x, y] = key.split(',').map(Number);
      expect(left.get(`${PLAYER_W - 1 - x!},${y}`)).toBe(value);
    }
  });

  it('draws the same picture for the same state', () => {
    for (const state of Object.values(MOVES)) expect(draw(state).pixels).toEqual(draw(state).pixels);
  });

  it('only blinks when it stands still in calm mode', () => {
    const looks = new Set<string>();
    for (let time = 0; time < 9; time += 0.05) looks.add(JSON.stringify([...draw({}, { time, calm: true }).pixels]));
    expect(looks.size).toBe(2);
  });

  it('thins out and is gone after dying', () => {
    const count = (age: number, v = view) => {
      const p = paper();
      drawDeath(p.g, c, 100, 50, age, v);
      return p.pixels.size;
    };
    for (const v of [view, calm]) {
      expect(count(0, v)).toBeGreaterThan(60);
      expect(count(0.6, v)).toBeLessThan(count(0.2, v) / 2);
      expect(count(DEATH_TIME, v)).toBe(0);
    }
  });

  it('dies without flashing or flying apart in calm mode', () => {
    const first = paper();
    drawDeath(first.g, c, 100, 50, 0, calm);
    expect([...first.pixels.values()]).toContain(c.color);
    for (let age = 0; age < DEATH_TIME; age += 0.05) {
      const p = paper();
      drawDeath(p.g, c, 100, 50, age, calm);
      for (const [key, value] of p.pixels) expect(first.pixels.get(key)).toBe(value);
    }
  });

  it('is still seen when it falls out of the level', () => {
    const p = paper();
    drawDeath(p.g, c, 100, HEIGHT + 24, 0.2, view);
    expect(p.ys().filter(y => y < HEIGHT).length).toBeGreaterThan(20);
  });

  it('celebrates, and ends up standing where it was', () => {
    const at = (age: number, v = view) => {
      const p = paper();
      drawWin(p.g, c, 100, 50, age, v);
      return p;
    };
    const feet = (p: ReturnType<typeof paper>) => Math.max(...[...p.pixels].filter(([, v]) => v === c.color || v === c.shade).map(([k]) => Number(k.split(',')[1])));
    expect(Math.min(...at(0.31).ys())).toBeLessThan(Math.min(...at(WIN_TIME).ys()) - 8);
    expect(feet(at(WIN_TIME))).toBe(50 + PLAYER_H - 1);
    expect(feet(at(WIN_TIME + 30))).toBe(50 + PLAYER_H - 1);
    expect(at(0.1, calm).pixels).toEqual(at(0.5, calm).pixels);
  });
});

describe('the rim', () => {
  it('never reaches below the feet', () => {
    for (const c of CREATURES) frameOf(c, poseOf(player(), view, c.legs)).each((_, y, value) => {
      if (value === NIGHT) expect(y).toBeLessThan(PLAYER_H);
    });
  });
});
