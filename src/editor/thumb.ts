import { HEIGHT, STEP, WIDTH } from '../core/constants';
import { pieceRect } from '../core/geometry';
import type { Level, PieceDef, View } from '../core/types';
import { T } from '../design/theme';
import { MAPS } from '../maps';
import { createWorld, stepPieces } from '../sim/world';
import { placed } from './edit';

type Draw = (view: View, ticks: number) => void;

/**
 * A small picture of a piece with its default settings, moving like in the game,
 * in the colors of the map that is being drawn.
 * Set up when it is first shown. A piece that fails leaves its picture empty.
 */
export function thumb(def: PieceDef<any>, w: number, h: number): { canvas: HTMLCanvasElement; draw: Draw } {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  let run: Draw | null = null, broken = false;
  return {
    canvas,
    draw(view, ticks) {
      if (broken) return;
      try { (run ??= prepare(def, canvas))(view, ticks); } catch { broken = true; }
    },
  };
}

function prepare(def: PieceDef<any>, canvas: HTMLCanvasElement): Draw {
  const { width: w, height: h } = canvas, g = canvas.getContext('2d')!, map = MAPS[0]!;
  const empty: Level = { mapId: map.id, seed: 0, difficulty: 0, start: map.starts[0]!, goal: map.goals[0]!, pieces: [] };
  const { level } = placed(empty, def.type, { x: WIDTH / 2, y: HEIGHT / 2 }), piece = level.pieces[0]!;
  const world = createWorld(level), rt = world.pieces[0]!;
  // all alone: nothing to react to
  world.base = [];
  world.player.x = world.player.y = -9999;

  const own = pieceRect(piece), reach = def.reach(piece), seen = reach.w <= w && reach.h <= h ? reach : own;
  // whole steps keep the pixels square
  const small = Math.max(1, Math.ceil(Math.max(own.w / w, own.h / h))), big = seen.w * 2 <= w && seen.h * 2 <= h ? 2 : 1;
  return (view, ticks) => {
    for (let i = 0; i < ticks; i++) stepPieces(world);
    g.fillStyle = T.sky[0];
    g.fillRect(0, 0, w, h);
    g.save();
    g.translate(Math.round(w / 2), Math.round(h / 2));
    g.scale(big / small, big / small);
    g.translate(-Math.round(seen.x + seen.w / 2), -Math.round(seen.y + seen.h / 2));
    def.draw(g, rt, view);
    g.restore();
  };
}
export const ticksIn = (seconds: number): number => Math.min(6, Math.round(seconds / STEP));
export const THUMB = { w: 100, h: 52 };
