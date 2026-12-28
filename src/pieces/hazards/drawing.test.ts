import { beforeAll, describe, expect, it, vi } from 'vitest';
import { STEP } from '../../core/constants';
import type { View, World } from '../../core/types';
import { COLOR } from '../../design/palette';
import { HAZARDS } from '.';
import { area, deadlyParts, hazard, park, play, put, stage, stand, ticks, wait } from './test-stage';

/** A canvas that writes down what is drawn instead of drawing it. */
function recorder(log: string[], colors: Set<string>, numbers: number[]): CanvasRenderingContext2D {
  let fill = '';
  const known: Record<string, unknown> = {
    createPattern: () => 'pattern',
    fillRect: (...n: number[]) => { log.push(`${fill} ${n}`); colors.add(fill); numbers.push(...n); },
    drawImage: (c: { width: number; height: number }, ...n: number[]) => { log.push(`image ${c.width}×${c.height} ${n}`); numbers.push(...n); },
  };
  for (const name of ['save', 'restore', 'beginPath', 'rect', 'clip']) known[name] = () => {};
  for (const name of ['translate', 'transform', 'scale']) known[name] = (...n: number[]) => { log.push(`${name} ${n}`); numbers.push(...n); };
  return new Proxy(known, {
    get: (target, key) => {
      if (!(key in target)) throw new Error(`Hazards should not need canvas.${String(key)}`);
      return target[key as string];
    },
    set: (_, key, value) => {
      if (key !== 'fillStyle') throw new Error(`Hazards should not set canvas.${String(key)}`);
      fill = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
}

const spriteColors = new Set<string>();
beforeAll(() => {
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => recorder([], spriteColors, []) }) });
});

function drawn(w: World, view: View): { log: string; colors: Set<string>; numbers: number[] } {
  const log: string[] = [], colors = new Set<string>(), numbers: number[] = [], rt = hazard(w);
  rt.def.draw(recorder(log, colors, numbers), rt, view);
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
