import { afterEach, describe, expect, it, vi } from 'vitest';
import { PIECES, pieceDef } from '../pieces';
import { FIRST_PIECES, PIECE_SETS, PIECES_TO_WIN, pieceRarityOf, Stock } from './stock';

const TO_WIN = [...PIECES_TO_WIN.common, ...PIECES_TO_WIN.odd, ...PIECES_TO_WIN.rare];

describe('the pieces one can have', () => {
  it('are all of them, except hazards, the machines of the maps, and what closes the sky', () => {
    const loose = PIECES.filter(p => !p.sky && !/^(hazard|landmark)\./.test(p.type)).map(p => p.type);
    // a new piece has to go into one of these lists
    expect([...FIRST_PIECES, ...TO_WIN].sort()).toEqual(loose.sort());
  });
  it('belong to exactly one set each, of 3 to 6', () => {
    expect(PIECE_SETS.flatMap(s => s.types).sort()).toEqual([...FIRST_PIECES, ...TO_WIN].sort());
    for (const { id, name, types } of PIECE_SETS) {
      expect(types.length, id).toBeGreaterThanOrEqual(3);
      expect(types.length, id).toBeLessThanOrEqual(6);
      expect(name.length, id).toBeLessThanOrEqual(18);
    }
    expect(new Set(PIECE_SETS.map(s => s.id)).size).toBe(PIECE_SETS.length);
  });
  it('are rarer the stronger they are', () => {
    expect([pieceRarityOf('platform.plain'), pieceRarityOf('gadget.fan'), pieceRarityOf('power.jetpack'), pieceRarityOf('gadget.trampoline'), pieceRarityOf('hazard.saw')])
      .toEqual(['common', 'odd', 'rare', undefined, undefined]);
    for (const type of TO_WIN) expect(pieceDef(type).name).toBeTruthy();
  });
});

describe('stock', () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  it('is remembered by the browser next to everything else, and works in one that does not remember', async () => {
    const memory: Record<string, string> = { 'dither-dash': '{"met":["bug"]}' };
    const open = async () => { vi.resetModules(); return (await import('./stock')).stock; };
    vi.stubGlobal('localStorage', { getItem: (k: string) => memory[k] ?? null, setItem: (k: string, v: string) => { memory[k] = v; } });
    (await open()).unlock('gadget.fan');
    expect((await open()).has('gadget.fan')).toBe(true);
    expect(JSON.parse(memory['dither-dash']!)).toEqual({ met: ['bug'], pieces: ['gadget.fan'] });
    const refuse = () => { throw new Error('private window'); };
    vi.stubGlobal('localStorage', { getItem: refuse, setItem: refuse });
    const stock = await open();
    expect([stock.has('gadget.fan'), stock.unlock('gadget.fan'), stock.has('gadget.fan')]).toEqual([false, true, true]);
  });
  it('begins with a trampoline and a single block', () => {
    const stock = new Stock();
    expect(stock.mine()).toEqual(['gadget.trampoline', 'block.single']);
    expect(stock.missing()).toEqual(TO_WIN);
    expect([stock.has('block.single'), stock.has('platform.plain')]).toEqual([true, false]);
  });
  it('gets a piece once, tells everybody who listens, and remembers it', () => {
    const kept: string[][] = [];
    let heard = 0;
    const stock = new Stock(undefined, won => kept.push(won)), stop = stock.onChange(() => heard++);
    expect(['gadget.fan', 'platform.plain', 'gadget.fan', 'block.single', 'hazard.saw', 'landmark.train', 'nothing'].map(t => stock.unlock(t)))
      .toEqual([true, true, false, false, false, false, false]);
    expect(stock.mine().slice(2)).toEqual(['gadget.fan', 'platform.plain']);
    expect([heard, kept]).toEqual([2, [['gadget.fan'], ['gadget.fan', 'platform.plain']]]);
    stop();
    stock.unlock('gadget.ice');
    expect(heard).toBe(2);
    expect(new Stock(kept.at(-1)).mine().slice(2)).toEqual(['gadget.fan', 'platform.plain', 'gadget.ice']);
  });
  it('copes with whatever was stored', () => {
    for (const junk of [null, 5, 'gadget.fan', {}, [null, 3, 'gone', 'block.single', 'hazard.saw', {}]]) expect(new Stock(junk).mine()).toEqual(FIRST_PIECES);
    expect(new Stock(['gadget.fan', 'gone', 'gadget.fan']).mine().slice(2)).toEqual(['gadget.fan']);
  });
  it('can be full, and empty again', () => {
    const stock = new Stock(['gadget.fan']);
    stock.everything();
    expect([stock.missing(), stock.mine()[2], stock.mine().length]).toEqual([[], 'gadget.fan', 2 + TO_WIN.length]);
    stock.nothing();
    expect(stock.mine()).toEqual(FIRST_PIECES);
  });
});
