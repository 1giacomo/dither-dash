import { WIDTH } from '../core/constants';
import { COLOR } from '../design/palette';
import { fitLevel, type Fit } from './size';

const picture = (): CanvasRenderingContext2D => document.createElement('canvas').getContext('2d')!;
/** Setting a canvas's size empties it, even to the same one. */
const resize = ({ canvas }: CanvasRenderingContext2D, w: number, h: number): void => {
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
};

/**
 * The window onto the game. Everybody draws on `g`, in pixels of the level, and
 * `show` brings that to the window in the size that fits.
 */
export class Screen {
  readonly g = picture();
  private pen: CanvasRenderingContext2D;
  private enlarged = picture();
  private fit: Fit = fitLevel(WIDTH, 0);
  /** Screen pixels per CSS pixel when it was fitted. Another monitor may have others, and moving there is no `resize`. */
  private dpr = 1;

  constructor(readonly canvas: HTMLCanvasElement) {
    this.pen = canvas.getContext('2d')!;
    addEventListener('resize', () => this.resize());
    this.resize();
  }

  /** Where the picture ends, in px of the level. */
  get bottom(): number { return this.fit.bottom; }

  /** The canvas fills its parent, one of its pixels for each pixel of the screen. */
  private resize(): void {
    const { canvas } = this, room = canvas.parentElement!, dpr = this.dpr = devicePixelRatio;
    const w = Math.max(1, Math.round(room.clientWidth * dpr)), h = Math.max(1, Math.round(room.clientHeight * dpr));
    resize(this.pen, w, h);
    canvas.style.width = `${w / dpr}px`;
    canvas.style.height = `${h / dpr}px`;
    this.fit = fitLevel(w, h);
    resize(this.g, WIDTH, this.bottom);
  }

  /**
   * First enlarged to the next whole number, with hard edges, then made a
   * little smaller. So every pixel of the level is equally big in any window,
   * and dithering stays even.
   */
  show(): void {
    if (this.dpr !== devicePixelRatio) this.resize();
    const { pen, g, enlarged, fit: { scale, bottom, x, y } } = this, { width, height } = pen.canvas, whole = Math.ceil(scale - 1e-3);
    resize(enlarged, WIDTH * whole, bottom * whole);
    enlarged.imageSmoothingEnabled = false;
    enlarged.drawImage(g.canvas, 0, 0, WIDTH * whole, bottom * whole);
    pen.fillStyle = COLOR.night;
    pen.fillRect(0, 0, width, height);
    pen.imageSmoothingEnabled = Math.abs(whole - scale) > 1e-3;
    pen.imageSmoothingQuality = 'medium';
    pen.drawImage(enlarged.canvas, x, y, WIDTH * scale, bottom * scale);
  }

  /** Position on the page → px of the level. */
  toLevel(clientX: number, clientY: number): { x: number; y: number } {
    const { left, top } = this.canvas.getBoundingClientRect(), { dpr, fit: { scale, x, y } } = this;
    return { x: ((clientX - left) * dpr - x) / scale, y: ((clientY - top) * dpr - y) / scale };
  }
}
