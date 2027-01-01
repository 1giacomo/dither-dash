import { describe, expect, it, vi } from 'vitest';
import type { View } from '../core/types';
import { LevelSign, type Shown } from './level-sign';

const drawText = vi.hoisted(() => vi.fn());
vi.mock('../design/text', async original => ({ ...await original<object>(), drawText }));

const g = new Proxy({}, { get: () => () => {}, set: () => true }) as CanvasRenderingContext2D, AWAY = { x: 400, y: 200 };
const at = (round: number, more: Partial<Shown> = {}): Shown => ({ round, record: false, edited: false, ...more });
/** The texts of one picture, without their rims, and how high they are. */
function picture(sign: LevelSign, shown: Shown, time: number, player = AWAY, calm = false): [string, number][] {
  drawText.mockClear();
  sign.draw(g, shown, player, { time, calm } as View);
  // the rim comes first, then the text itself, with the same words
  return [...new Map(drawText.mock.calls.map(([, text, , y]) => [text, [text, y] as [string, number]])).values()];
}
const words = (...a: Parameters<typeof picture>) => picture(...a).map(([text]) => text);

describe('the number of the level', () => {
  it('is there from the first picture, and rolls over to the next one after a win', () => {
    const sign = new LevelSign();
    expect(words(sign, at(7), 0)).toEqual(['Level', '7']);
    expect(words(sign, at(8), 1)).toEqual(['Level', '7', '8']);
    const [, [, old], [, next]] = picture(sign, at(8), 1.1) as [unknown, [string, number], [string, number]];
    expect(next).toBeGreaterThan(old);
    expect(words(sign, at(8), 1.5)).toEqual(['Level', '8']);
  });
  it('just changes for whoever wants less movement', () => {
    const sign = new LevelSign();
    words(sign, at(7), 0, AWAY, true);
    expect(words(sign, at(8), 1, AWAY, true)).toEqual(['Level', '8']);
  });
  it('hides nobody who jumps behind it, however long it is', () => {
    const sign = new LevelSign(), { x, y, w, h } = LevelSign.area(1000);
    expect(w).toBeGreaterThan(LevelSign.area(7).w);
    for (const player of [{ x, y }, { x: x + w - 2, y: y + h - 2 }]) expect(words(sign, at(1000), 0, player)).toEqual([]);
    expect(words(sign, at(1000), 0, { x: x + w, y })).toEqual(['Level', '1000']);
  });
  it('says so when the level is one that somebody has built', () => {
    expect(words(new LevelSign(), at(7, { edited: true }), 0)).toEqual(['Your level']);
  });
});
