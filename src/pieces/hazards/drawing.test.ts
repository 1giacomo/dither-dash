import { beforeAll, describe, expect, it, vi } from 'vitest';
import { STEP } from '../../core/constants';
import type { View, World } from '../../core/types';
import { COLOR } from '../../design/palette';
import { SUNSET, withTheme } from '../../design/theme';
import { HAZARDS } from '.';
import { withRim } from './parts';
import { area, deadlyParts, hazard, park, play, put, stage, stand, ticks, wait } from './test-stage';

/** What was drawn since the last look, and the colors of the sprites, which are painted once and kept. */
let log: string[] = [], colors = new Set<string>(), numbers: number[] = [];
const spriteColors = new Set<string>();

/** A canvas that writes down what is drawn instead of drawing it. Sprites, painted once and kept, only note their colors. */
function recorder(canvas = { width: 0, height: 0 }): CanvasRenderingContext2D {
  let fill = '', sprite = true; // sprites never save, everything else does so first
  const note = (what: string, n: number[]) => { if (!sprite) { log.push(`${what} ${n}`); numbers.push(...n); } };
  const known: Record<string, unknown> = {
    canvas,
    createPattern: () => 'pattern',
    save: () => { sprite = false; },
    fillRect: (...n: number[]) => { note(fill, n); (sprite ? spriteColors : colors).add(fill); },
    drawImage: (c: { width: number; height: number }, ...n: number[]) => note(`image ${c.width}×${c.height}`, n),
  };
  for (const name of ['restore', 'beginPath', 'rect', 'clip', 'clearRect']) known[name] = () => {};
  for (const name of ['translate', 'transform', 'scale']) known[name] = (...n: number[]) => note(name, n);
  return new Proxy(known, {
    get: (target, key) => {
      if (!(key in target)) throw new Error(`Hazards should not need canvas.${String(key)}`);
      return target[key as string];
    },
    set: (_, key, value) => {
      // only sprites may mix, to make their dark twin
      if (key !== 'fillStyle' && !(sprite && key === 'globalCompositeOperation' && value === 'source-in')) throw new Error(`Hazards should not set canvas.${String(key)} to ${value}`);
      if (key === 'fillStyle') fill = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
}

beforeAll(() => {
  vi.stubGlobal('document', { createElement: () => {
    const canvas = { width: 0, height: 0, getContext: () => g }, g = recorder(canvas);
    return canvas;
  } });
});

/** A screen, not a sprite. */
function started(): CanvasRenderingContext2D {
  const g = recorder();
  g.save();
  return g;
}
function drawn(w: World, view: View): { log: string; colors: Set<string>; numbers: number[] } {
  log = []; colors = new Set(); numbers = [];
  const rt = hazard(w);
  rt.def.draw(started(), rt, view);
  return { log: log.join('\n'), colors, numbers };
}
const still: View = { time: 0, calm: true };

describe('drawing', () => {
  const warm = new Set<string>([COLOR.night, COLOR.plum, COLOR.crimson, COLOR.red, COLOR.gold, COLOR.ink, COLOR.dim, 'pattern']);
  for (const def of HAZARDS) it(`${def.type} uses whole pixels and warm colors`, () => {
    for (const rot of def.rotations ?? [0]) {
      const w = stage(def.type, { rot });
      for (let i = 0; i < 300; i++) {
        wait(w, STEP);
        const { colors, numbers } = drawn(w, { time: w.time, calm: false });
        expect(numbers.filter(n => !Number.isInteger(n))).toEqual([]);
        expect([...colors, ...spriteColors].filter(c => !warm.has(c))).toEqual([]);
      }
    }
  });
});

describe('in a world with other colors', () => {
  const other = { ...SUNSET, edge: 'its edge', line: 'its line', outline: 'its rim' };
  it('the rim is 1 px on each side of boxes and sprites, and nothing around nothing', () => {
    log = [];
    const picture = Object.assign(document.createElement('canvas'), { width: 6, height: 4 });
    withTheme(other, () => withRim(started(), g => {
      g.fillStyle = 'red';
      g.fillRect(10, 20, 5, 3);
      g.fillRect(50, 50, 4, 0);
      g.drawImage(picture, 30, 40);
    }));
    expect(log).toEqual([
      'its rim 9,20,7,3', 'its rim 10,19,5,5', 'image 8×6 29,39',
      'red 10,20,5,3', 'red 50,50,4,0', 'image 6×4 30,40',
    ]);
  });
  for (const def of HAZARDS) it(`${def.type} has a dark rim and stays red`, () => {
    const w = stage(def.type);
    wait(w, 0.3);
    const { colors, log } = withTheme(other, () => drawn(w, still));
    // every sprite comes twice: first its dark twin, 2 px larger, then itself
    const images = [...log.matchAll(/^image (\d+)×(\d+)/gm)].map(m => [Number(m[1]), Number(m[2])]), half = images.length / 2;
    expect(images.slice(0, half)).toEqual(images.slice(half).map(([w, h]) => [w! + 2, h! + 2]));
    expect(colors.has('its rim') || half > 0).toBe(true);
    expect(colors).not.toContain(COLOR.gold);
    expect([...colors, ...spriteColors]).toEqual(expect.arrayContaining([COLOR.crimson]));
    expect(log.split('\n').find(l => !/^(translate|transform|scale)/.test(l)), 'the rim comes first').toMatch(/^its rim|^image/);
    // the edge of the map marks what one can stand on, and nothing else
    expect(colors.has('its edge')).toBe(def.colliders(hazard(w)).some(c => c.kind === 'solid') && def.type !== 'hazard.turret' && def.type !== 'hazard.laser');
  });
  it('turret and laser have the edge unless they shoot upwards', () => {
    for (const type of ['hazard.turret', 'hazard.laser']) for (const rot of [0, 1, 2, 3] as const) {
      expect(withTheme(other, () => drawn(stage(type, { rot }), still)).colors.has('its edge')).toBe(rot !== 0);
    }
  });
});

describe('warnings can be seen for 0.4 s, also when calm', () => {
  for (const type of ['hazard.popspikes', 'hazard.flame', 'hazard.laser', 'hazard.leaper', 'hazard.crusher']) it(type, () => {
    const w = stage(type), pictures: string[] = [];
    while (!deadlyParts(w).length) { pictures.push(drawn(w, still).log); wait(w, STEP); }
    const resting = pictures[ticks(0.3)];
    for (const picture of pictures.slice(-ticks(0.4))) expect(picture).not.toBe(resting);
  });
  it('hazard.turret glows before each dart', () => {
    const w = stage('hazard.turret', { params: { range: 2 } });
    wait(w, 1.55); // the last dart is gone, the next one is not loading yet
    const resting = drawn(w, still).log;
    wait(w, 0.15);
    for (let i = 0; i < ticks(0.36); i++) { expect(drawn(w, still).log).not.toBe(resting); wait(w, STEP); }
    expect(deadlyParts(w)).toHaveLength(0);
    wait(w, 0.1);
    expect(deadlyParts(w)).toHaveLength(1);
  });
  it('hazard.flipblock loses its gold edge before it turns, and gets it back when it is safe', () => {
    const w = stage('hazard.flipblock');
    for (let i = 0; i < ticks(8); i++) {
      const gold = drawn(w, still).colors.has(COLOR.gold), ahead = stage('hazard.flipblock');
      wait(ahead, w.time);
      // whoever sees gold has at least 0.4 s left
      if (gold) for (let n = 0; n < ticks(0.4); n++) { expect(deadlyParts(ahead).some(c => c.y < area(w).y + 6)).toBe(false); wait(ahead, STEP); }
      wait(w, STEP);
    }
  });
  it('hazard.trapblock lights its fuse', () => {
    const w = stage('hazard.trapblock'), r = area(w), waiting = drawn(w, still);
    expect(waiting.colors.has(COLOR.gold)).toBe(true);
    stand(w, r.x + 16, r.y);
    play(w, 0.1);
    for (let i = 0; i < ticks(0.4); i++) {
      expect(drawn(w, still).colors.has(COLOR.gold)).toBe(false);
      expect(deadlyParts(w)).toHaveLength(0);
      park(w); play(w, STEP);
    }
    put(w, 5, 7);
  });
});
