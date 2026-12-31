import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HEIGHT, WIDTH } from '../core/constants';
import { Screen } from './screen';

/** Just enough of a canvas to have a size. */
const canvasOf = (parent?: object) => {
  const canvas = { width: 0, height: 0, style: {}, parentElement: parent, getBoundingClientRect: () => ({ left: 0, top: 0 }), getContext: () => pen };
  const pen = { canvas, drawImage() {}, fillRect() {} };
  return canvas as unknown as HTMLCanvasElement;
};

describe('the screen', () => {
  beforeEach(() => {
    vi.stubGlobal('document', { createElement: () => canvasOf() });
    vi.stubGlobal('addEventListener', () => {});
    vi.stubGlobal('devicePixelRatio', 2);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('knows where the mouse is, also after the window moved to a monitor with other pixels', () => {
    const canvas = canvasOf({ clientWidth: WIDTH, clientHeight: HEIGHT }), screen = new Screen(canvas);
    const middle = { x: WIDTH / 2, y: HEIGHT / 2 };
    expect(canvas.width).toBe(WIDTH * 2);
    expect(screen.toLevel(middle.x, middle.y)).toEqual(middle);
    vi.stubGlobal('devicePixelRatio', 1); // the size stays, so nothing says `resize`
    expect(screen.toLevel(middle.x, middle.y)).toEqual(middle);
    screen.show();
    expect(canvas.width).toBe(WIDTH);
    expect(screen.toLevel(middle.x, middle.y)).toEqual(middle);
  });
});
