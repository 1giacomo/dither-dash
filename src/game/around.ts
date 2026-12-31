import { HEIGHT, TILE, WIDTH } from '../core/constants';
import type { MapDef, Rect, View } from '../core/types';
import { T } from '../design/theme';
import { drawAround } from '../maps';

const picture = (w: number, h: number): CanvasRenderingContext2D => {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  return canvas.getContext('2d')!;
};
interface Still { map: MapDef; theme: string; area: Rect; backdrop: HTMLCanvasElement; ground: HTMLCanvasElement }

/**
 * The level is as big as whole pixels allow, so there is nearly always some
 * window left around it. The map goes on there: its scenery and its ground, but
 * nothing to play with. This canvas lies behind the level's and shows it.
 */
export class Around {
  private g = picture(WIDTH, HEIGHT);
  /** What the canvas shows, in px of the level. */
  private area: Rect = { x: 0, y: 0, w: WIDTH, h: HEIGHT };
  private still: Still | null = null;

  constructor(private level: HTMLCanvasElement) {
    this.g.canvas.className = 'around';
    this.g.canvas.setAttribute('aria-hidden', 'true');
    level.before(this.g.canvas);
  }

  /** The level has got its size: `px` is how big one of its pixels is on the page. Whole tiles, so that dragging the window rarely paints anew. */
  fit(px: number): void {
    const { canvas } = this.g, stage = canvas.parentElement!.getBoundingClientRect(), level = this.level.getBoundingClientRect();
    const [left, top, right, bottom] = [level.left - stage.left, level.top - stage.top, stage.right - level.right, stage.bottom - level.bottom]
      .map(room => Math.max(0, Math.ceil(room / px / TILE)) * TILE) as [number, number, number, number];
    const area = { x: -left, y: -top, w: left + WIDTH + right, h: top + HEIGHT + bottom };
    if (area.w !== canvas.width || area.h !== canvas.height) { canvas.width = area.w; canvas.height = area.h; }
    this.area = area;
    canvas.style.width = `${area.w * px}px`;
    canvas.style.height = `${area.h * px}px`;
    canvas.style.left = `${level.left - stage.left - left * px}px`;
    canvas.style.top = `${level.top - stage.top - top * px}px`;
  }

  /** Paints the scenery, and hands the level its part of it. The map's theme has to be set. */
  draw(map: MapDef, view: View, level: CanvasRenderingContext2D): void {
    const { g, area } = this, { backdrop, ground } = this.stillOf(map);
    g.drawImage(backdrop, 0, 0);
    map.scene?.(g, view, area);
    level.drawImage(g.canvas, area.x, area.y);
    g.drawImage(ground, 0, 0);
  }

  /** None of it ever moves, so it is painted once per map, theme and window. */
  private stillOf(map: MapDef): Still {
    const { still, area } = this;
    if (still?.map === map && still.theme === T.id && (['x', 'y', 'w', 'h'] as const).every(k => still.area[k] === area[k])) return still;
    const backdrop = picture(area.w, area.h), ground = picture(area.w, area.h);
    map.backdrop(backdrop, area);
    drawAround(ground, map, area);
    return this.still = { map, theme: T.id, area, backdrop: backdrop.canvas, ground: ground.canvas };
  }
}
