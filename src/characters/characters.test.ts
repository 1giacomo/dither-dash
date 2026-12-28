import { describe, expect, it } from 'vitest';
import { CHARACTERS, CREATURES, DEATH_TIME, WIN_TIME, drawDeath, drawWin } from '.';
import { HEIGHT, PLAYER_H, PLAYER_W } from '../core/constants';
import type { PlayerState } from '../core/types';
import { COLOR, rgb } from '../design/palette';
import { T, withTheme } from '../design/theme';
import { THEMES } from '../maps/themes';
import { createPlayer } from '../sim/world';
import { frameOf } from './creature';
import { NIGHT } from './frame';
import { footAt, moveOf, poseOf } from './pose';

/** How different two colours look (OKLab distance × 100). Below 5 they are hard to tell apart. */
function apart(a: string, b: string): number {
  const lab = (hex: string): number[] => {
    const [r, g, b] = rgb(hex).map(v => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)) as [number, number, number];
    const l = Math.cbrt(0.4122 * r + 0.5363 * g + 0.0514 * b), m = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b), s = Math.cbrt(0.0883 * r + 0.2817 * g + 0.63 * b);
    return [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s];
  };
  const p = lab(a), q = lab(b);
  return 100 * Math.hypot(...p.map((v, i) => v - q[i]!));
}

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
const player = (over: Partial<PlayerState> = {}): PlayerState => ({ ...createPlayer({ x: 100, y: 50 }), grounded: true, ...over });
const view = { time: 1, calm: false }, calm = { time: 1, calm: true };
const MOVES: Record<string, Partial<PlayerState>> = {
  idle: {}, walk: { vx: 96 }, run: { vx: 152, running: true }, skid: { vx: 100, facing: -1 },
  jump: { vy: -200, grounded: false }, fall: { vy: 200, grounded: false }, slide: { vy: 48, grounded: false, wall: 1, sliding: true },
  win: { finished: true },
};
/** Just pushed off a wall on the left. */
const LEAP: Partial<PlayerState> = { vx: 160, vy: -200, grounded: false, kick: -0.1 };
const GROUNDED = ['idle', 'walk', 'run', 'skid', 'win'];

describe('the cast', () => {
  it('is the seven that were chosen, Echo first, each in a colour of its own', () => {
    expect(CHARACTERS.map(c => c.id)).toEqual(['echo', 'clip', 'bug', 'jitter', 'moss', 'blip', 'hex']);
    expect(new Set(CHARACTERS.map(c => c.color)).size).toBe(CHARACTERS.length);
  });

  it('stands out from every sky, every ground, danger and goal, and from each other', () => {
    for (const c of CHARACTERS) {
      for (const t of THEMES) {
        for (const other of [...t.sky, t.edge, t.light, t.mid]) expect(apart(c.color, other), `${c.name} on ${t.id}, ${other}`).toBeGreaterThan(9);
        expect(apart(c.color, t.outline), `${c.name} and the outline of ${t.id}`).toBeGreaterThan(30);
      }
      expect(apart(c.color, COLOR.red), `${c.name} and danger`).toBeGreaterThan(25);
      expect(apart(c.color, COLOR.gold), `${c.name} and the goal`).toBeGreaterThan(18);
      for (const d of CHARACTERS) if (d !== c) expect(apart(c.color, d.color), `${c.name} and ${d.name}`).toBeGreaterThan(9);
    }
  });

  it('can be told apart without colour', () => {
    const shapes = CREATURES.map(c => {
      const cells = new Set<string>();
      frameOf(c, poseOf(player(), view, c.legs)).each((x, y) => cells.add(`${x},${y}`));
      return cells;
    });
    for (let a = 0; a < shapes.length; a++) for (let b = 0; b < a; b++) {
      const shared = [...shapes[a]!].filter(k => shapes[b]!.has(k)).length;
      const all = new Set([...shapes[a]!, ...shapes[b]!]).size;
      expect(shared / all, `overlap of ${CREATURES[a]!.name} and ${CREATURES[b]!.name}`).toBeLessThan(0.8);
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

  it('keeps everything that is wider than the collision box behind or above it', () => {
    const seen: Record<string, Partial<PlayerState>> = { ...MOVES, leap: LEAP, landing: { landed: 0.02 } };
    for (const [move, state] of Object.entries(seen)) for (const facing of [1, -1] as const) for (let i = 0; i < 60; i++) {
      if (move === 'win') continue;
      const looks = (facing * (state.facing ?? 1)) as 1 | -1;
      const p = draw({ ...state, x: 100 + i, vx: (state.vx ?? 0) * facing, kick: (state.kick ?? 0) * facing, wall: ((state.wall ?? 0) * facing) as 0, facing: looks }, { time: i * 0.17, calm: false });
      const ahead = (test: (y: number) => boolean) => Math.max(...[...p.pixels.keys()].map(k => k.split(',').map(Number) as [number, number]).filter(([, y]) => test(y - 50)).map(([x]) => (looks > 0 ? x - (100 + i) - PLAYER_W + 1 : 100 + i - x)));
      // one more for the dark rim, which also hangs one row below what is above the box
      expect(ahead(y => y >= 1), `${move}, beside`).toBeLessThanOrEqual(1);
      expect(ahead(y => y < 0), `${move}, above`).toBeLessThanOrEqual(4);
      expect(ahead(() => true), `${move} reaches the front`).toBeGreaterThanOrEqual(-2);
    }
  });

  it('stands exactly on the bottom of the collision box', () => {
    for (const [move, state] of Object.entries(MOVES)) for (let i = 0; i < 40; i++) {
      const bottom = Math.max(...draw({ ...state, x: 100 + i }, { time: i * 0.11, calm: false }).ys());
      if (GROUNDED.includes(move) && move !== 'run' && !(c.id === 'bug' && move === 'walk')) expect(bottom, move).toBe(50 + PLAYER_H - 1);
      if (GROUNDED.includes(move)) expect(bottom, move).toBeLessThan(50 + PLAYER_H);
    }
  });

  it('gives way when it lands and leaps away from a wall', () => {
    const picture = (state: Partial<PlayerState>) => JSON.stringify([...draw(state).pixels]);
    expect(picture({ landed: 0.02 })).not.toBe(picture({}));
    expect(picture({ landed: 5 })).toBe(picture({}));
    expect(picture(LEAP)).not.toBe(picture({ ...LEAP, kick: 0 }));
  });

  it('has a dark rim in the outline colour of the world', () => {
    for (const theme of THEMES) {
      const p = withTheme(theme, () => draw({}));
      expect([...p.pixels.values()]).toContain(theme.outline);
      if (theme.outline !== COLOR.night) expect([...p.pixels.values()]).not.toContain(COLOR.night);
    }
  });

  it('uses only its own two colours, ink and the outline, and dust when it skids', () => {
    const allowed = [c.color, c.shade, COLOR.ink, T.outline];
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
    expect(looks.size).toBeLessThanOrEqual(2);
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
    expect(new Set([0.1, 0.2, 0.31, 0.45].map(age => JSON.stringify([...at(age).pixels]))).size, 'something happens').toBe(4);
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
