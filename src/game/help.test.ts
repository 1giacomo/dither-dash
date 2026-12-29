import { describe, expect, it } from 'vitest';
import type { Level, Piece } from '../core/types';
import { makePiece } from '../pieces';
import { kindOf, Offer, otherKind, type Way } from './help';

const spikes = makePiece('hazard.spikes', 1, 5, 5), step: Piece = { ...makePiece('platform.plain', 2, 9, 9), origin: 'helper' };
const level = (...pieces: Piece[]): Level => ({ mapId: 'first-light', seed: 1, difficulty: 0.5, start: { col: 1, row: 1 }, goal: { col: 9, row: 1 }, pieces });
const way = (kind: Way['kind'], l: Level): Way => ({ kind, level: l, difficulty: 0.5, twist: null });
const before = level(spikes), support = level(spikes, step), less = level();

describe('the choice of help', () => {
  it('knows which kind it was', () => {
    expect([kindOf(before, support), kindOf(before, less), kindOf(before, before)]).toEqual(['support', 'less', null]);
    expect([otherKind('support'), otherKind('less')]).toEqual(['less', 'support']);
  });
  it('goes around: this one, another one, none', () => {
    const o = new Offer(way('help', support), way('none', before));
    expect([o.now.kind, o.question]).toEqual(['help', 'no, thanks']);
    o.add(way('other', less));
    expect(o.question).toBe('other help');
    expect([o.turn().kind, o.turn().kind, o.question, o.turn().kind]).toEqual(['other', 'none', 'help after all', 'help']);
  });
  it('a no stays a no when the other help turns up late', () => {
    const o = new Offer(way('help', support), way('none', before));
    o.turn();
    o.add(way('other', less));
    expect(o.now.kind).toBe('none');
  });
  it('does not offer the same twice', () => {
    for (const same of [support, before]) {
      const o = new Offer(way('help', support), way('none', before));
      o.add(way('other', structuredClone(same)));
      expect(o.question).toBe('no, thanks');
    }
  });
});
