import { describe, expect, it } from 'vitest';
import { capArt, capTextSize, capWord, DARK, drawCap, drawCapText, FACE, PAD_PARTS, PADS, SIDE, type CapArt } from './caps';
import { COLOR } from './palette';

const KEYS = ['A', 'Q', '1', 'Space', 'Shift', 'Esc', 'Tab', '←', '↑', 'WASD', 'Arrows'];
const BUTTONS = PADS.flatMap(kind => PAD_PARTS.map(part => `${kind} ${part}`));
const at = (a: CapArt, x: number, y: number) => (x < 0 || y < 0 || x >= a.w || y >= a.h ? 0 : a.cells[y * a.w + x]!);
const look = (a: CapArt) => Array.from({ length: a.h }, (_, y) => Array.from({ length: a.w }, (_, x) => ' .:#-'[at(a, x, y)]).join(''));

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
  return { g: g as unknown as CanvasRenderingContext2D, pixels };
}

describe('pictures of keys', () => {
  it('is a square cap with the letter in the middle, a side below and a rim around it', () => {
    expect(look(capArt('A'))).toEqual([
      '#############',
      '#...........#',
      '#...........#',
      '#.....#.....#',
      '#....#.#....#',
      '#....###....#',
      '#....#.#....#',
      '#....#.#....#',
      '#...........#',
      '#...........#',
      '#:::::::::::#',
      '#:::::::::::#',
      '#############',
    ]);
  });
  it('sinks by the height of its side when it is pressed, and stands on the same spot', () => {
    const up = look(capArt('A')), down = look(capArt('A', true));
    expect(down.slice(0, 2).join('').trim()).toBe('');
    expect(down.slice(2, 12)).toEqual(up.slice(0, 10));
    expect(down.at(-1)).toBe(up.at(-1));
    expect(down.join('')).not.toContain(':');
  });
  it('puts W above A S D, and Space is as wide as the three of them', () => {
    const wasd = capArt('WASD');
    expect(look(wasd)[0]).toBe(`${' '.repeat(12)}${'#'.repeat(13)}${' '.repeat(12)}`);
    expect(capArt('Arrows')).toMatchObject({ w: wasd.w, h: wasd.h });
    expect(capArt('Space').w).toBe(wasd.w);
  });
  it.each([...KEYS, ...BUTTONS])('%s has a closed rim, pressed or not', name => {
    for (const pressed of [false, true]) {
      const a = capArt(name, pressed);
      for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) {
        const value = at(a, x, y);
        if (!value || value === DARK) continue;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) expect(at(a, x + dx, y + dy), `${name} at ${x},${y}`).not.toBe(0);
      }
      expect(a.cells.includes(FACE)).toBe(true);
      expect(a.cells.includes(SIDE)).toBe(!pressed);
    }
  });
  it('has the same size pressed and not, so nothing around it moves', () => {
    for (const name of [...KEYS, ...BUTTONS]) {
      const { w, h } = capArt(name);
      expect(capArt(name, true), name).toMatchObject({ w, h });
    }
  });
  it('looks different for every button of a gamepad', () => {
    for (const kind of PADS) expect(new Set(PAD_PARTS.map(part => look(capArt(`${kind} ${part}`)).join('\n'))).size).toBe(PAD_PARTS.length);
    // the key A and the button A are not the same thing
    expect(look(capArt('A'))).not.toEqual(look(capArt('xbox bottom')));
  });
});

describe('drawing them', () => {
  it('uses the colors of the palette, on whole pixels', () => {
    const up = paper(), down = paper();
    expect(drawCap(up.g, 'A', 3.4, 5.6)).toBe(13);
    expect(new Set(up.pixels.values())).toEqual(new Set([COLOR.ink, COLOR.dim, COLOR.night]));
    expect(up.pixels.get('3,6')).toBe(COLOR.night);
    drawCap(down.g, 'A', 0, 0, true);
    expect(new Set(down.pixels.values())).toEqual(new Set([COLOR.gold, COLOR.night]));
  });
  it('puts caps into a line of text without overlaps', () => {
    const { g } = paper(), words: [string, number][] = [];
    drawCapText(g, 'Hold [Space] in the air', 100, 10, (text, x) => words.push([text, x]), 'center');
    const { w, h } = capTextSize('Hold [Space] in the air');
    expect(h).toBe(13);
    const left = Math.round(100 - w / 2);
    expect(words).toEqual([['Hold', left], ['in the air', left + 15 + 4 + 37 + 4]]);
    expect(capTextSize('')).toEqual({ w: 0, h: 5 });
  });
});

describe('their words', () => {
  it('says what is meant, for everybody who can not see the picture', () => {
    expect(['Space', '←', 'WASD', 'xbox bottom', 'dualsense bottom', 'nintendo bottom', 'dualshock select', 'xbox r3', 'xbox stick left', 'nintendo west'].map(capWord))
      .toEqual(['Space', 'Left arrow', 'W A S D', 'A', 'Cross', 'B', 'Share', 'Press the right stick', 'Left stick left', 'D-pad left']);
    for (const kind of PADS) expect(new Set(PAD_PARTS.map(part => capWord(`${kind} ${part}`))).size).toBe(PAD_PARTS.length);
  });
});
