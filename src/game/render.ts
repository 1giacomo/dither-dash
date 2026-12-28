import { HEIGHT, PLAYER_H, TILE, WIDTH } from '../core/constants';
import type { CharacterDef, Tile, View, World } from '../core/types';
import { ditherRect } from '../design/dither';
import { COLOR } from '../design/palette';
import { drawBase, mapById } from '../maps';

const still = new Map<string, HTMLCanvasElement>();

/** Backdrop and ground never change, so they are painted once per map. */
function mapPicture(mapId: string): HTMLCanvasElement {
  let canvas = still.get(mapId);
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.width = WIDTH; canvas.height = HEIGHT;
    const g = canvas.getContext('2d')!, map = mapById(mapId);
    map.backdrop(g);
    drawBase(g, map);
    still.set(mapId, canvas);
  }
  return canvas;
}

function drawStart(g: CanvasRenderingContext2D, t: Tile): void {
  const x = t.col * TILE, y = (t.row + 1) * TILE;
  g.fillStyle = COLOR.dim;
  g.fillRect(x + 2, y - 2, TILE - 4, 2);
  ditherRect(g, { x: x + 3, y: y - 8, w: TILE - 6, h: 6 }, COLOR.dim, 0.25);
}

/** A flag with light pouring off it, so it is the first thing you look for. */
function drawGoal(g: CanvasRenderingContext2D, t: Tile, view: View): void {
  const x = t.col * TILE + TILE / 2, y = (t.row + 1) * TILE;
  const pulse = view.calm ? 0.5 : 0.5 + 0.5 * Math.sin(view.time * 3);
  for (let i = 3; i > 0; i--) {
    ditherRect(g, { x: x - i * 5, y: y - 24 - i * 5, w: i * 10, h: 24 + i * 5 }, COLOR.gold, 0.06 + pulse * 0.05);
  }
  g.fillStyle = COLOR.ink;
  g.fillRect(x - 1, y - 28, 2, 28);
  for (let row = 0; row < 9; row++) {
    const wave = view.calm ? 0 : Math.round(Math.sin(view.time * 6 + row * 0.7));
    g.fillStyle = row % 4 < 2 ? COLOR.gold : COLOR.orange;
    g.fillRect(x + 1, y - 28 + row, 10 - Math.abs(4 - row) + wave, 1);
  }
}

export function drawWorld(g: CanvasRenderingContext2D, world: World, character: CharacterDef, view: View): void {
  const isolated = (draw: () => void) => { g.save(); draw(); g.restore(); };
  g.drawImage(mapPicture(world.level.mapId), 0, 0);
  drawStart(g, world.level.start);
  drawGoal(g, world.level.goal, view);
  for (const rt of world.pieces) isolated(() => rt.def.draw(g, rt, view));
  if (!world.player.dead && world.player.y < HEIGHT + PLAYER_H) isolated(() => character.draw(g, world.player, view));
}
