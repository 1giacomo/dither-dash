import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { World } from '../../core/types';
import { COLOR } from '../../design/palette';
import { withTheme, type Theme } from '../../design/theme';
import { THEMES } from '../../maps/themes';
import { stepWorld } from '../../sim/world';
import { PLATFORMS } from '.';
import { PLANK } from './common';
import { keys, place, run, solids, standOn, worldOf } from './testing';

/** A canvas that can only do what the game may do: whole boxes on whole pixels. */
class Pixels {
  private cells: (string | null)[] | null = null;
  private x = 0; private y = 0;
  private readonly stack: [number, number][] = [];
  fillStyle = '';
  constructor(public width = 0, public height = 0) {
    Object.preventExtensions(this); // setting globalAlpha, filter and the like throws
  }
  getContext(): CanvasRenderingContext2D { return this as unknown as CanvasRenderingContext2D; }
  get all(): (string | null)[] { return this.cells ??= new Array<string | null>(this.width * this.height).fill(null); }
  at(x: number, y: number): string | null { return x < 0 || y < 0 || x >= this.width || y >= this.height ? null : this.all[y * this.width + x]!; }
  save(): void { this.stack.push([this.x, this.y]); }
  restore(): void { [this.x, this.y] = this.stack.pop()!; }
  translate(x: number, y: number): void { this.x += x; this.y += y; }
  fillRect(x: number, y: number, w: number, h: number): void {
    const color = this.fillStyle;
    this.each(x, y, w, h, () => color);
  }
  drawImage(from: Pixels, ...n: number[]): void {
    const [sx, sy, sw, sh, x, y, w, h] = n.length === 2 ? [0, 0, from.width, from.height, n[0]!, n[1]!, from.width, from.height] : n as [number, number, number, number, number, number, number, number];
    if (sw !== w || sh !== h || !Number.isInteger(sx) || !Number.isInteger(sy)) throw new Error('Pictures must not be scaled');
    this.each(x, y, w, h, (dx, dy) => from.at(sx + dx, sy + dy));
  }
  private each(x: number, y: number, w: number, h: number, color: (dx: number, dy: number) => string | null): void {
    if (![x + this.x, y + this.y, w, h].every(Number.isInteger)) throw new Error(`Not on whole pixels: ${[x + this.x, y + this.y, w, h].join()}`);
    if (w < 0 || h < 0) throw new Error(`Inside out: ${w} × ${h}`);
    for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) {
      const px = x + this.x + dx, py = y + this.y + dy;
      if (px < 0 || py < 0 || px >= this.width || py >= this.height) continue;
      const c = color(dx, dy);
      if (c) this.all[py * this.width + px] = c;
    }
  }
}

describe('drawing', () => {
  beforeEach(() => vi.stubGlobal('document', { createElement: () => new Pixels() }));
  afterEach(() => vi.unstubAllGlobals());

  /** Colors nobody else uses, so that every pixel tells where it came from. */
  const testTheme = (material: string): Theme => ({
    id: `test ${material}`, material: material as Theme['material'], sky: ['sky', 'sky', 'sky'],
    edge: 'edge', light: 'light', mid: 'mid', dark: 'dark', deep: 'deep', line: 'line', outline: 'outline', void: 'void', voidSpark: 'spark',
  });
  const MATERIALS = ['rock', 'sandstone', 'tile', 'wood', 'cloud', 'brick', 'metal', 'candy', 'window', 'something new'];
  const TESTS = MATERIALS.map(testTheme);
  /** What a world is made of, and what looks the same in all of them: warnings, lamps and plates. */
  const WORLD = ['edge', 'light', 'mid', 'dark', 'deep', 'line', 'outline'];
  const MACHINE: string[] = [COLOR.ink, COLOR.night, COLOR.gold, COLOR.panel, COLOR.dim, COLOR.line];

  const ROOM = 24;
  /** A picture of the first piece, and where its corner is in the level. */
  function photo(w: World, theme: Theme, view: { time: number; calm: boolean }) {
    const rt = w.pieces[0]!, reach = rt.def.reach(rt.piece);
    const left = Math.floor(reach.x) - ROOM, top = Math.floor(reach.y) - ROOM;
    const picture = new Pixels(Math.ceil(reach.w) + 2 * ROOM, Math.ceil(reach.h) + 2 * ROOM), g = picture.getContext();
    g.translate(-left, -top);
    withTheme(theme, () => rt.def.draw(g, rt, view));
    return { all: picture.all, width: picture.width, left, top, color: (x: number, y: number) => picture.at(x - left, y - top) };
  }
  /** The bright edge promises a place to stand, so it is nowhere else. Grass may stand up from it and hang down. */
  function edgeInTheAir(p: ReturnType<typeof photo>, boxes: { x: number; y: number; w: number }[]): string | null {
    for (let i = p.all.indexOf('edge'); i >= 0; i = p.all.indexOf('edge', i + 1)) {
      const x = p.left + (i % p.width), y = p.top + Math.floor(i / p.width);
      if (!boxes.some(b => x >= b.x && x < b.x + b.w && Math.abs(y - b.y) <= 2)) return `${x},${y}`;
    }
    return null;
  }

  // what hangs from the sky has no top on the screen, and always reaches up to the edge: see sky.test.ts
  const GROUND = PLATFORMS.filter(d => !d.sky);
  for (const def of GROUND) it(`${def.type} is clear and tidy in every world`, () => {
    const w = worldOf(place(def.type));
    standOn(w); // runs through everything it does, with somebody on it at first
    for (let i = 1; i <= 400; i++) {
      stepWorld(w, keys({ jump: i % 80 < 10 })); // jumping changes some of them
      if (i % 8) continue;
      const time = i / 60, boxes = solids(w).map(c => ({ x: Math.round(c.x), y: Math.round(c.y), w: c.w }));
      for (const theme of i % 40 ? TESTS : [...TESTS, ...THEMES]) {
        const where = `at ${time.toFixed(2)} s in ${theme.id}`;
        const calm = photo(w, theme, { time: 1, calm: true }), later = photo(w, theme, { time: 1.27, calm: true });
        if (calm.all.some((c, n) => c !== later.all[n])) expect.fail(`moves in calm mode ${where}`);
        const lively = photo(w, theme, { time, calm: false });
        if (!TESTS.includes(theme)) continue; // the rest needs colors that tell where they came from

        const air = edgeInTheAir(calm, boxes);
        if (air) expect.fail(`an edge in the air at ${air} ${where}`);
        for (const { all, color } of [calm, lively]) {
          const strange = all.find(c => c !== null && !WORLD.includes(c) && !MACHINE.includes(c));
          if (strange) expect.fail(`${strange} is no color of this world ${where}`);
          let clear = 0, rim = 0, columns = 0;
          for (const b of boxes) for (let x = b.x; x < b.x + b.w; x++) {
            // on a steep bar the next box up covers part of this one
            if (boxes.some(o => o.y < b.y && b.y - o.y <= PLANK && x >= o.x && x < o.x + o.w)) continue;
            const bright = (y: number) => ['edge', COLOR.ink, COLOR.night].includes(color(x, y) ?? '');
            columns++;
            // it may shake by a pixel
            if (bright(b.y) || bright(b.y + 1)) clear++;
            if (color(x, b.y - 1) === 'outline' || color(x, b.y - 2) === 'outline') rim++;
          }
          if (clear < columns * 0.6) expect.fail(`only ${clear} of ${columns} px have an edge ${where}`);
          if (rim < columns * 0.3) expect.fail(`only ${rim} of ${columns} px have a dark rim ${where}`);
        }
      }
    }
  });

  it('everything looks the same in every corner of the level', () => {
    for (const def of GROUND) {
      const [here, corner] = [{}, { col: 0, row: 0 }].map(spot => worldOf(place(def.type, {}, spot)));
      for (let i = 0; i < 300; i++) {
        stepWorld(here!, keys());
        stepWorld(corner!, keys());
        if (i % 10) continue;
        const [a, b] = [here!, corner!].map(w => photo(w, TESTS[0]!, { time: i / 60, calm: false }).all);
        if (a!.some((c, n) => c !== b![n])) expect.fail(`${def.type} at ${(i / 60).toFixed(2)} s`);
      }
    }
  });

  it('every material looks different, and an unknown one like rock', () => {
    for (const type of ['platform.plain', 'block.single', 'block.wall']) {
      const w = worldOf(place(type, {}, { cols: 3 }));
      const looks = TESTS.map(theme => photo(w, theme, { time: 0, calm: true }).all.join());
      expect(looks.at(-1)).toBe(looks[0]);
      expect(new Set(looks).size, type).toBe(MATERIALS.length - 1);
    }
  });

  it('everything breaks in the way of its material', () => {
    const w = worldOf(place('block.crate', { hits: 1 }));
    standOn(w);
    run(w, 0.8);
    expect(solids(w)).toEqual([]);
    const looks = TESTS.map(theme => photo(w, theme, { time: 0.2, calm: false }).all.join());
    expect(looks.at(-1)).toBe(looks[0]);
    expect(new Set(looks).size).toBeGreaterThan(5);
  });
});
