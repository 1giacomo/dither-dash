import { HEIGHT, TILE, WIDTH } from '../core/constants';
import type { MapDef, View } from '../core/types';
import { T } from '../design/theme';
import { drawBase } from '../maps';

const picture = (h: number): CanvasRenderingContext2D => {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH; canvas.height = h;
  return canvas.getContext('2d')!;
};
interface Still { key: string; h: number; backdrop: HTMLCanvasElement; ground: HTMLCanvasElement }

/**
 * What a map looks like behind and below its pieces, down to where the picture
 * ends. Backdrop and ground never move, so they are painted once per map,
 * theme and height. The map's theme has to be set.
 */
export class Scenery {
  private still: Still | null = null;

  /** Everything behind the ground. */
  draw(g: CanvasRenderingContext2D, map: MapDef, view: View): void {
    const { backdrop, h } = this.stillOf(map, view);
    g.drawImage(backdrop, 0, 0);
    map.scene?.(g, view, { x: 0, y: 0, w: WIDTH, h });
  }
  drawGround(g: CanvasRenderingContext2D, map: MapDef, view: View): void {
    g.drawImage(this.stillOf(map, view).ground, 0, 0);
  }

  /** In whole tiles, so that dragging the window rarely paints anew. */
  private stillOf(map: MapDef, { bottom = HEIGHT }: View): Still {
    const h = Math.ceil(bottom / TILE) * TILE, key = `${map.id} ${T.id} ${h}`;
    if (this.still?.key === key) return this.still;
    const backdrop = picture(h), ground = picture(h);
    map.backdrop(backdrop, { x: 0, y: 0, w: WIDTH, h });
    drawBase(ground, map, h);
    return this.still = { key, h, backdrop: backdrop.canvas, ground: ground.canvas };
  }
}
