import { describe, expect, it } from 'vitest';
import { PAD_PARTS, PADS } from '../design/caps';
import { PAD_SIZE, padSpot } from '../design/gamepad';
import { controlsOf } from './controls';
import { drawControls, PICTURE } from './controls-picture';

/** Just enough canvas to see where something is painted. */
function paper() {
  const box = { left: Infinity, top: Infinity, right: 0, bottom: 0 }, colors = new Map<string, string>();
  const g = {
    fillStyle: '', clearRect() {},
    fillRect(x: number, y: number, w: number, h: number) {
      if (![x, y, w, h].every(Number.isInteger)) throw new Error(`whole pixels only, not ${[x, y, w, h]}`);
      box.left = Math.min(box.left, x); box.top = Math.min(box.top, y); box.right = Math.max(box.right, x + w); box.bottom = Math.max(box.bottom, y + h);
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) colors.set(`${x + i},${y + j}`, g.fillStyle);
    },
  };
  return { g: g as unknown as CanvasRenderingContext2D, box, colors };
}
const IDS = { xbox: 'Xbox (045e)', dualsense: 'DualSense (054c 0ce6)', dualshock: 'Wireless Controller (054c 09cc)', nintendo: 'Pro Controller (057e)', keyboard: null };

describe('the picture of the controls', () => {
  it.each(Object.entries(IDS))('fits into its canvas, in whole pixels: %s', (_, id) => {
    for (const mode of ['run', 'build'] as const) {
      const { g, box } = paper();
      drawControls(g, mode, id);
      expect([box.left >= 0, box.top >= 0, box.right <= PICTURE.w, box.bottom <= PICTURE.h], `${mode} ${JSON.stringify(box)}`).toEqual([true, true, true, true]);
    }
  });
  it('is another one for running than for building', () => {
    const [run, build] = (['run', 'build'] as const).map(mode => { const { g, colors } = paper(); drawControls(g, mode, IDS.xbox); return colors; });
    expect(run).not.toEqual(build);
    expect(controlsOf('run').filter(name => controlsOf('build').includes(name))).toEqual([]);
  });
});

describe('the gamepad', () => {
  it('has every button inside the picture, and no two of the bright ones at the same place', () => {
    for (const kind of PADS) for (const part of PAD_PARTS) {
      const { x, y } = padSpot(kind, part);
      expect([x > 0, x < PAD_SIZE.w, y > 0, y < PAD_SIZE.h], `${kind} ${part}`).toEqual([true, true, true, true]);
    }
    for (const kind of PADS) {
      const spots = (['stick', 'right stick', 'dpad', 'left', 'top', 'right', 'bottom', 'l1', 'l2', 'r1', 'r2', 'start', 'select'] as const).map(part => Object.values(padSpot(kind, part)).join());
      expect(new Set(spots).size).toBe(spots.length);
    }
  });
});
