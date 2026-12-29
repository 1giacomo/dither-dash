import { describe, expect, it } from 'vitest';
import { CHARACTERS, CREATURES, DEATH_TIME, WIN_TIME, drawDeath, drawWin } from '.';
import { HEIGHT, PLAYER_H, PLAYER_W } from '../core/constants';
import type { PlayerState } from '../core/types';
import { COLOR } from '../design/palette';
import { T, withTheme } from '../design/theme';
import { THEMES } from '../maps/themes';
import { createPlayer } from '../sim/world';
import { frameOf } from './creature';
import { poseOf } from './pose';

/** Just enough canvas to see which pixel got which colour. */
function paper() {
  const pixels = new Map<string, string>();
  const g = {
    fillStyle: '',
    fillRect(x: number, y: number, w: number, h: number) {
      if (![x, y, w, h].every(Number.isInteger)) throw new Error(`whole pixels only, not ${[x, y, w, h]}`);
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) pixels.set(`${x + i},${y + j}`, g.fillStyle);
    },
  };
  const at = (axis: 0 | 1) => [...pixels.keys()].map(k => Number(k.split(',')[axis]));
  return { g: g as unknown as CanvasRenderingContext2D, pixels, xs: () => at(0), ys: () => at(1) };
}
export const player = (over: Partial<PlayerState> = {}): PlayerState => ({ ...createPlayer({ x: 100, y: 50 }), grounded: true, ...over });
export const view = { time: 1, calm: false };
const calm = { time: 1, calm: true };
export const MOVES: Record<string, Partial<PlayerState>> = {
  idle: {}, walk: { vx: 96 }, run: { vx: 152, running: true }, skid: { vx: 100, facing: -1 },
  jump: { vy: -200, grounded: false }, fall: { vy: 200, grounded: false }, slide: { vy: 48, grounded: false, wall: 1, sliding: true },
  win: { finished: true },
};
/** Just pushed off a wall on the left. */
const LEAP: Partial<PlayerState> = { vx: 160, vy: -200, grounded: false, kick: -0.1 };
const GROUNDED = ['idle', 'walk', 'run', 'skid', 'win'];

/** What every single character has to get right. Several files share the work, so that it can be done side by side. */
export function checkEverybody(part: number, parts: number): void {
  for (const c of CHARACTERS.filter((_, i) => i % parts === part)) describe(c.name, () => {
    const draw = (state: Partial<PlayerState>, v = view) => {
      const p = paper();
      c.draw(p.g, Object.freeze(player(state)), v);
      return p;
    };

    it('keeps everything that is wider than the collision box behind or above it', () => {
      const creature = CREATURES.find(x => x.id === c.id)!;
      const seen: Record<string, Partial<PlayerState>> = { ...MOVES, leap: LEAP, landing: { landed: 0.02 } };
      for (const [move, state] of Object.entries(seen)) if (move !== 'win') {
        let beside = -99, above = -99, least = 99;
        for (let i = 0; i < 60; i++) {
          let front = -99;
          frameOf(creature, poseOf(player({ ...state, x: 100 + i }), { time: i * 0.17, calm: false }, creature.legs, creature.offset)).each((x, y) => {
            front = Math.max(front, x);
            // the dark rim hangs one row below what is above the box
            if (y >= 1) beside = Math.max(beside, x); else above = Math.max(above, x);
          });
          least = Math.min(least, front);
        }
        // one more than allowed for the body: the dark rim
        expect(beside, `${move}, beside`).toBeLessThanOrEqual(PLAYER_W);
        expect(above, `${move}, above`).toBeLessThanOrEqual(PLAYER_W + 3);
        expect(least, `${move} reaches the front`).toBeGreaterThanOrEqual(PLAYER_W - 3);
      }
    });

    it('stands exactly on the bottom of the collision box', () => {
      for (const [move, state] of Object.entries(MOVES)) for (let i = 0; i < 40; i++) {
        const bottom = Math.max(...draw({ ...state, x: 100 + i }, { time: i * 0.11, calm: false }).ys());
        if (GROUNDED.includes(move) && move !== 'run') expect(bottom, move).toBe(50 + PLAYER_H - 1);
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
      // hooves and claws are dark, so every pixel counts. The rim never reaches below the feet, and the sparks are gone by then
      const feet = (p: ReturnType<typeof paper>) => Math.max(...p.ys());
      expect(new Set([0.1, 0.2, 0.31, 0.45].map(age => JSON.stringify([...at(age).pixels]))).size, 'something happens').toBe(4);
      expect(feet(at(WIN_TIME))).toBe(50 + PLAYER_H - 1);
      expect(feet(at(WIN_TIME + 30))).toBe(50 + PLAYER_H - 1);
      expect(at(0.1, calm).pixels).toEqual(at(0.5, calm).pixels);
    });
  });
}
