import { drawDeath, drawWin } from '../characters';
import { HEIGHT, PLAYER_H, TILE, WIDTH } from '../core/constants';
import type { CharacterDef, MapDef, Tile, View, World } from '../core/types';
import { ditherRect } from '../design/dither';
import { COLOR } from '../design/palette';
import { setTheme, T, type Theme } from '../design/theme';
import { drawBase, mapById } from '../maps';
import { isFrozen } from '../pieces/powers/act';
import { drawFrost, drawPowerBehind, drawPowerFront } from '../pieces/powers/aura';
import { worldColliders } from '../sim/world';

interface Still { backdrop: HTMLCanvasElement; base: HTMLCanvasElement }
const stills = new Map<string, Still>();

const picture = (paint: (g: CanvasRenderingContext2D) => void): HTMLCanvasElement => {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH; canvas.height = HEIGHT;
  paint(canvas.getContext('2d')!);
  return canvas;
};

/** Backdrop and ground never change, so they are painted once per map and theme. */
function stillOf(map: MapDef): Still {
  const key = `${map.id} ${T.id}`;
  let done = stills.get(key);
  if (!done) stills.set(key, done = { backdrop: picture(g => map.backdrop(g)), base: picture(g => drawBase(g, map)) });
  return done;
}

function drawStart(g: CanvasRenderingContext2D, t: Tile): void {
  const x = t.col * TILE, y = (t.row + 1) * TILE;
  g.fillStyle = T.line;
  g.fillRect(x + 2, y - 2, TILE - 4, 2);
  ditherRect(g, { x: x + 3, y: y - 8, w: TILE - 6, h: 6 }, T.line, 0.25);
}

/** A flag with light pouring off it, so it is the first thing you look for. */
export function drawGoal(g: CanvasRenderingContext2D, t: Tile, view: View): void {
  const x = t.col * TILE + TILE / 2, y = (t.row + 1) * TILE;
  const pulse = view.calm ? 0.5 : 0.5 + 0.5 * Math.sin(view.time * 3);
  for (let i = 3; i > 0; i--) {
    ditherRect(g, { x: x - i * 5, y: y - 24 - i * 5, w: i * 10, h: 24 + i * 5 }, COLOR.gold, 0.06 + pulse * 0.05);
  }
  // a dark rim, so that it stands out from bright skies too
  g.fillStyle = T.outline;
  g.fillRect(x - 2, y - 29, 4, 29);
  g.fillRect(x + 1, y - 29, 11, 11);
  g.fillStyle = COLOR.ink;
  g.fillRect(x - 1, y - 28, 2, 28);
  for (let row = 0; row < 9; row++) {
    const wave = view.calm ? 0 : Math.round(Math.sin(view.time * 6 + row * 0.7));
    g.fillStyle = row % 4 < 2 ? COLOR.gold : COLOR.orange;
    g.fillRect(x + 1, y - 28 + row, 10 - Math.abs(4 - row) + wave, 1);
  }
}

/** How the player's run ended: where, and at what `view.time`. */
export interface Ended { won: boolean; x: number; y: number; at: number }
interface Extras {
  /** Drawn on the scenery, behind everything one can touch. */
  underlays?: Iterable<(g: CanvasRenderingContext2D, view: View) => void>;
  ended?: Ended | null;
  /** Colors of another world instead of the map's own. */
  theme?: Theme | null;
}

export function drawWorld(
  g: CanvasRenderingContext2D, world: World, character: CharacterDef, view: View,
  { underlays = [], ended = null, theme = null }: Extras = {},
): void {
  const isolated = (draw: () => void) => { g.save(); draw(); g.restore(); };
  const map = mapById(world.level.mapId);
  setTheme(theme ?? map.theme);
  const { backdrop, base } = stillOf(map);
  g.drawImage(backdrop, 0, 0);
  if (map.scene) isolated(() => map.scene!(g, view));
  for (const draw of underlays) isolated(() => draw(g, view));
  g.drawImage(base, 0, 0);
  drawStart(g, world.level.start);
  drawGoal(g, world.level.goal, view);
  // frozen pieces don't move at all, not even for decoration
  const still = isFrozen(world.player) ? { ...view, time: world.time } : view;
  for (const rt of world.pieces) isolated(() => rt.def.draw(g, rt, rt.def.pickUp ? view : still));
  isolated(() => drawFrost(g, world, view));
  if (ended) isolated(() => {
    // whoever fell into the void is already below the picture: show it at the edge
    const y = Math.min(ended.y, HEIGHT - PLAYER_H);
    (ended.won ? drawWin : drawDeath)(g, character, ended.x, y, view.time - ended.at, view);
  });
  else {
    isolated(() => drawPowerBehind(g, character, world, view));
    if (world.player.y < HEIGHT + PLAYER_H) isolated(() => character.draw(g, world.player, view));
    if (world.player.power || world.player.safe) isolated(() => drawPowerFront(g, character, world, worldColliders(world).colliders, view));
  }
}
