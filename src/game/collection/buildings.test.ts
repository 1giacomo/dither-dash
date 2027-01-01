import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { CREATURES, STARTERS } from '../../characters';
import { FIRST_PIECES, Stock } from '../stock';
import { groupsOf, type Part } from './groups';
import { unitFor } from './sheet';
import { house } from './house';
import type { Look } from './look';
import { Camera } from './plan';
import { site, stretches } from './site';
import { thingOf } from './things';

/** Takes everything that is drawn, and has nothing to show for it. */
function pen(canvas: { width: number; height: number }): CanvasRenderingContext2D {
  const image = (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) });
  const known: Record<string, unknown> = {
    canvas, createPattern: () => ({}), createImageData: image, getImageData: (_x: number, _y: number, w: number, h: number) => image(w, h), measureText: () => ({ width: 1 }),
    createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }),
  };
  return new Proxy(known, { get: (all, name: string) => all[name] ?? (() => {}), set: () => true }) as never;
}
const canvasOf = () => { const c = { width: 1, height: 1, getContext: () => (g ??= pen(c)) }; let g: CanvasRenderingContext2D | null = null; return c; };
beforeAll(() => { vi.stubGlobal('document', { createElement: canvasOf }); vi.stubGlobal('window', undefined); });
afterAll(() => { vi.unstubAllGlobals(); });

const LOOKS: Record<Part, Look> = { people: house, pieces: site };
const stock = new Stock();
stock.everything();
const people = [...STARTERS.map(c => c.id), ...CREATURES.map(c => c.id).filter(id => !STARTERS.some(s => s.id === id))];
/** The first ones and so many others. */
const some = (part: Part, more: number): string[] => (part === 'people' ? people.slice(0, STARTERS.length + more) : stock.mine().slice(0, FIRST_PIECES.length + more));
/** Windows in screen pixels: a wide one, a square one, phones upright and lying. */
const WINDOWS = [[1280, 720], [2560, 1440], [1000, 1000], [1170, 2532], [780, 1500], [2532, 1170], [390, 844]] as const;

describe.each(['people', 'pieces'] as const)('the building for %s', part => {
  it.each(WINDOWS)('has room for everybody in a window of %i × %i', (width, height) => {
    const unit = unitFor(width, height), w = Math.ceil(width / unit), bottom = Math.ceil(height / unit) - 22;
    for (const more of [0, 1, 5, 20, 63]) {
      const mine = some(part, more), groups = groupsOf(part, mine), all = groups.flatMap(g => g.who);
      for (const id of [all[0]!, all.at(-1)!]) {
        const spots = LOOKS[part](pen({ width: w, height }), {
          part, groups, chosen: thingOf(part, id), marked: true, thing: one => thingOf(part, one), has: one => mine.includes(one), how: () => 'idle', reached: 999,
          w, top: 24, bottom, view: { time: 0, calm: true }, passed: 0, camera: new Camera(),
        });
        expect(spots.map(s => s.id).sort()).toEqual([...all].sort());
        for (const s of spots) { expect(s.x, `${s.id} left`).toBeGreaterThanOrEqual(0); expect(s.x + s.w, `${s.id} right`).toBeLessThanOrEqual(w); }
        // nobody in front of somebody else
        for (const a of spots) for (const b of spots) if (a !== b && a.y === b.y) expect(a.x + a.w <= b.x || b.x + b.w <= a.x, `${a.id} and ${b.id}`).toBe(true);
        // the chosen one is in the picture
        const s = spots.find(s => s.id === id)!;
        expect(s.y).toBeGreaterThanOrEqual(24);
        expect(s.y + s.h).toBeLessThanOrEqual(bottom);
      }
    }
  });
});

describe('a bay of the building site', () => {
  it('has a wall behind whatever is there, in one piece where it can', () => {
    const mine = ['b', 'c', 'e'], who = ['a', 'b', 'c', 'd', 'e'];
    expect(stretches(who, id => mine.includes(id))).toEqual([[1, 3], [4, 5]]);
    expect(stretches(who, id => !mine.includes(id))).toEqual([[0, 1], [3, 4]]);
    expect(stretches([], () => true)).toEqual([]);
  });
});
