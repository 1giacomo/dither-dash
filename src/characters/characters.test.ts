import { describe, expect, it } from 'vitest';
import { CHARACTERS, CREATURES, STARTERS } from '.';
import { PLAYER_H } from '../core/constants';
import { COLOR, rgb } from '../design/palette';
import { THEMES } from '../maps/themes';
import { frameOf } from './creature';
import { NIGHT } from './frame';
import { footAt, moveOf, poseOf } from './pose';
import { MOVES, player, view } from './testing';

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

describe('the cast', () => {
  it('begins with the six that were chosen, Fib first, each in a colour of its own', () => {
    expect(STARTERS.map(c => c.id)).toEqual(['fib', 'moss', 'echo', 'blip', 'spike', 'raw']);
    expect(CHARACTERS.slice(0, 6).map(c => c.id)).toEqual(STARTERS.map(c => c.id));
    for (const c of STARTERS) for (const d of STARTERS) if (d !== c) expect(apart(c.color, d.color), `${c.name} and ${d.name}`).toBeGreaterThan(7);
  });

  it('has everybody once', () => {
    expect(CHARACTERS.length).toBeGreaterThan(60);
    for (const key of ['id', 'name'] as const) expect(new Set(CHARACTERS.map(c => c[key])).size).toBe(CHARACTERS.length);
  });

  it('stands out from its own dark rim in every world, and from danger and the goal', () => {
    // natural colours come close to some skies and grounds: there the rim keeps them readable
    for (const c of CHARACTERS) {
      for (const t of THEMES) {
        expect(apart(c.color, t.outline), `${c.name} and the outline of ${t.id}`).toBeGreaterThan(30);
      }
      expect(apart(c.color, COLOR.red), `${c.name} and danger`).toBeGreaterThan(8);
      expect(apart(c.color, COLOR.gold), `${c.name} and the goal`).toBeGreaterThan(9);
    }
  });

  it('has nobody who could be taken for somebody else', () => {
    const shapes = CREATURES.map(c => {
      const cells = new Set<string>();
      frameOf(c, poseOf(player(), view, c.legs)).each((x, y) => cells.add(`${x},${y}`));
      return cells;
    });
    for (let a = 0; a < shapes.length; a++) for (let b = 0; b < a; b++) {
      const one = CREATURES[a]!, other = CREATURES[b]!, all = shapes[a]!.size + shapes[b]!.size;
      let shared = 0;
      for (const k of shapes[a]!) if (shapes[b]!.has(k)) shared++;
      // the same colour needs another shape, and the same shape another colour
      const same = shared / (all - shared), colors = apart(one.color, other.color);
      expect(same, `overlap of ${one.name} and ${other.name}`).toBeLessThan(a < STARTERS.length ? 0.8 : colors > 15 ? 1 : colors > 7 ? 0.9 : 0.8);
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

describe('the rim', () => {
  it('never reaches below the feet', () => {
    for (const c of CREATURES) frameOf(c, poseOf(player(), view, c.legs)).each((_, y, value) => {
      if (value === NIGHT) expect(y).toBeLessThan(PLAYER_H);
    });
  });
});
