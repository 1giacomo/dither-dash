import { STEP } from '../core/constants';
import { pieceRect } from '../core/geometry';
import type { Level, PieceDef, View } from '../core/types';
import { MAPS } from '../maps';
import { createWorld, stepPieces } from '../sim/world';
import { fitSize, placed } from './edit';

/** A small picture of a piece with its default settings, moving like in the game. */
export function thumb(def: PieceDef<any>, w: number, h: number): { canvas: HTMLCanvasElement; draw(view: View, ticks: number): void } {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const g = canvas.getContext('2d')!, map = MAPS[0]!;
  const empty: Level = { mapId: map.id, seed: 0, difficulty: 0, start: map.starts[0]!, goal: map.goals[0]!, pieces: [] };
  const { level } = placed(empty, def.type, { x: 256, y: 144 }), piece = level.pieces[0]!;
  Object.assign(piece, fitSize(def, piece.rot, piece));
  const world = createWorld(level), rt = world.pieces[0]!;
  // alone in the dark: nothing to react to
  world.base = [];
  world.player.x = world.player.y = -9999;

  const own = pieceRect(piece), reach = def.reach(piece), fits = reach.w <= w && reach.h <= h, seen = fits ? reach : own;
  // whole steps keep the pixels square
  const small = Math.max(1, Math.ceil(Math.max(own.w / w, own.h / h))), big = seen.w * 2 <= w && seen.h * 2 <= h ? 2 : 1, zoom = big / small;
  let broken = false;
  return {
    canvas,
    draw(view, ticks) {
      if (broken) return;
      try {
        for (let i = 0; i < ticks; i++) stepPieces(world);
        g.save();
        g.clearRect(0, 0, w, h);
        g.translate(Math.round(w / 2), Math.round(h / 2));
        g.scale(zoom, zoom);
        g.translate(-Math.round(seen.x + seen.w / 2), -Math.round(seen.y + seen.h / 2));
        def.draw(g, rt, view);
        g.restore();
      } catch { broken = true; }
    },
  };
}
export const ticksIn = (seconds: number): number => Math.min(6, Math.round(seconds / STEP));
export const THUMB = { w: 100, h: 52 };
