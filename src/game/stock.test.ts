import { afterEach, describe, expect, it, vi } from 'vitest';
import { PIECES, pieceDef } from '../pieces';
import { FIRST_PIECES, nextPieceAt, PIECE_LEVELS, PIECE_SETS, Stock } from './stock';

const LATER = Object.keys(PIECE_LEVELS), LEVELS = Object.values(PIECE_LEVELS);

describe('the pieces one can have', () => {
  it('are all of them, except hazards, the machines of the maps, and what closes the sky', () => {
    const loose = PIECES.filter(p => !p.sky && !/^(hazard|landmark)\./.test(p.type)).map(p => p.type);
    // a new piece has to go into one of these lists
    expect([...FIRST_PIECES, ...LATER].sort()).toEqual(loose.sort());
  });
  it('belong to exactly one set each, of 3 to 6', () => {
    expect(PIECE_SETS.flatMap(s => s.types).sort()).toEqual([...FIRST_PIECES, ...LATER].sort());
    for (const { id, name, types } of PIECE_SETS) {
      expect(types.length, id).toBeGreaterThanOrEqual(3);
      expect(types.length, id).toBeLessThanOrEqual(6);
      expect(name.length, id).toBeLessThanOrEqual(18);
    }
    expect(new Set(PIECE_SETS.map(s => s.id)).size).toBe(PIECE_SETS.length);
  });
  it('come one at a time, quickly at first, and the last one at level 1000', () => {
    const steps = LEVELS.map((l, i) => l - (LEVELS[i - 1] ?? 0));
    expect([LEVELS[0], LEVELS.at(-1)]).toEqual([10, 1000]);
    expect(Math.min(...steps)).toBeGreaterThanOrEqual(10);
    expect(steps).toEqual([...steps].sort((a, b) => a - b));
    for (const type of LATER) expect(pieceDef(type).name).toBeTruthy();
  });
  it('are in the sets in that order, too', () => {
    const first = PIECE_SETS.map(({ types }) => { const at = types.map(t => PIECE_LEVELS[t] ?? 0); expect(at).toEqual([...at].sort((a, b) => a - b)); return at.find(l => l > 0)!; });
    expect(first.slice(2)).toEqual(first.slice(2).sort((a, b) => a - b));
  });
});

describe('stock', () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  it('is remembered by the browser next to everything else, and works in one that does not remember', async () => {
    const memory: Record<string, string> = { 'dither-dash': '{"met":["bug"]}' };
    const open = async () => { vi.resetModules(); return (await import('./stock')).stock; };
    vi.stubGlobal('localStorage', { getItem: (k: string) => memory[k] ?? null, setItem: (k: string, v: string) => { memory[k] = v; } });
    (await open()).reach(10);
    expect((await open()).has('platform.plain')).toBe(true);
    expect(JSON.parse(memory['dither-dash']!)).toEqual({ met: ['bug'], pieces: ['platform.plain'] });
    const refuse = () => { throw new Error('private window'); };
    vi.stubGlobal('localStorage', { getItem: refuse, setItem: refuse });
    const stock = await open();
    expect([stock.has('platform.plain'), stock.reach(10), stock.has('platform.plain')]).toEqual([false, ['platform.plain'], true]);
  });
  it('begins with a trampoline and a single block', () => {
    const stock = new Stock();
    expect(stock.mine()).toEqual(['gadget.trampoline', 'block.single']);
    expect(stock.missing()).toEqual(LATER);
    expect([stock.has('block.single'), stock.has('platform.plain')]).toEqual([true, false]);
  });
  it('gets a piece once, tells everybody who listens, and remembers it', () => {
    const kept: string[][] = [];
    let heard = 0;
    const stock = new Stock(undefined, won => kept.push(won)), stop = stock.onChange(() => heard++);
    expect([1, 9, 10, 10, 19, 32].map(level => stock.reach(level))).toEqual([[], [], ['platform.plain'], [], [], ['block.steps', 'platform.moving']]);
    expect(stock.mine().slice(2)).toEqual(['platform.plain', 'block.steps', 'platform.moving']);
    expect([heard, kept.length]).toEqual([2, 2]);
    stop();
    stock.reach(40);
    expect(heard).toBe(2);
    expect(new Stock(kept.at(-1)).mine().slice(2)).toEqual(['platform.plain', 'block.steps', 'platform.moving', 'gadget.ice']);
  });
  it('keeps what somebody has won in another way before, and knows what comes next', () => {
    const stock = new Stock(['gadget.fan', 'platform.plain']);
    expect([nextPieceAt(stock.mine()), stock.reach(100)]).toEqual([20, ['block.steps', 'platform.moving', 'gadget.ice', 'block.wall', 'platform.lift']]);
    expect([nextPieceAt(stock.mine()), stock.reach(1000).length, nextPieceAt(stock.mine())]).toEqual([125, 25, null]);
  });
  it('copes with whatever was stored', () => {
    for (const junk of [null, 5, 'gadget.fan', {}, [null, 3, 'gone', 'block.single', 'hazard.saw', {}]]) expect(new Stock(junk).mine()).toEqual(FIRST_PIECES);
    expect(new Stock(['gadget.fan', 'gone', 'gadget.fan']).mine().slice(2)).toEqual(['gadget.fan']);
  });
  it('can be full, and empty again', () => {
    const stock = new Stock(['gadget.fan']);
    stock.everything();
    expect([stock.missing(), stock.mine()[2], stock.mine().length]).toEqual([[], 'gadget.fan', 2 + LATER.length]);
    stock.nothing();
    expect(stock.mine()).toEqual(FIRST_PIECES);
  });
});
