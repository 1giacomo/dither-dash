import { drawWin } from '../characters';
import { COLS, HEIGHT, PLAYER_H, PLAYER_W, ROWS, TILE, WIDTH } from '../core/constants';
import type { CharacterDef, MapDef, PieceRuntime, PlayerState, View } from '../core/types';
import { withTheme } from '../design/theme';
import { drawBase } from '../maps';
import { makePiece, pieceDef } from '../pieces';
import { createPlayer } from '../sim/world';
import { drawGoal } from './render';

/** How many level pixels fit across the window, more or less. Few, so that everything is big. */
const ACROSS = 256;
/** Rows of ground, and how much of it can be seen. */
const FLOOR = ROWS - 3, GROUND = 15;
/** Seconds somebody who was just chosen is happy about it. */
const CHEER = 1.6;

/** The piece of a level that is shown, in its own pixels, and how big each of them gets. */
export interface Window { scale: number; x: number; y: number; w: number; h: number }
/** Fills a window of these CSS pixels. Every level pixel is a whole number of screen pixels, and the level is big enough. */
export function sceneWindow(width: number, height: number, dpr: number): Window {
  const least = Math.max(width / WIDTH, height / (FLOOR * TILE + GROUND), 1 / dpr);
  const scale = Math.max(Math.ceil(least * dpr), Math.floor((width / ACROSS) * dpr)) / dpr;
  const w = Math.min(WIDTH, Math.ceil(width / scale)), h = Math.min(FLOOR * TILE + GROUND, Math.ceil(height / scale));
  return { scale, w, h, x: Math.floor((WIDTH - w) / 2), y: FLOOR * TILE + GROUND - h };
}

/** A corner of this world with even ground: its own sky, its own stone. */
const plain = (map: MapDef): MapDef => ({ ...map, base: Array.from({ length: ROWS }, (_, row) => (row < FLOOR ? '.' : '#').repeat(COLS)) });
const layer = (): CanvasRenderingContext2D => {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH; canvas.height = HEIGHT;
  return canvas.getContext('2d')!;
};

/** What stands behind the menu: whoever is chosen, on the ground of the chosen world, with spikes and the flag ahead. */
export class MenuScene {
  private back = layer();
  private ground = layer();
  private painted: MapDef | null = null;
  private pickedAt = -Infinity;
  private g: CanvasRenderingContext2D;
  private spikes: PieceRuntime;
  private seen: Window = { scale: 1, x: 0, y: 0, w: 0, h: 0 };

  constructor(readonly canvas: HTMLCanvasElement, public map: MapDef, public character: CharacterDef) {
    this.g = canvas.getContext('2d')!;
    const piece = { ...makePiece('hazard.spikes', 1, 0, FLOOR - 1), cols: 3 }, def = pieceDef(piece.type);
    this.spikes = { piece, def, state: def.create(piece) };
  }

  /** CSS pixels for one of its own. */
  get scale(): number { return this.seen.scale; }
  /** Somebody was chosen. */
  pick(character: CharacterDef, now: number): void { this.character = character; this.pickedAt = now; }

  resize(width: number, height: number): void {
    const s = this.seen = sceneWindow(width, height, devicePixelRatio);
    this.canvas.width = s.w; this.canvas.height = s.h;
    this.canvas.style.width = `${s.w * s.scale}px`; this.canvas.style.height = `${s.h * s.scale}px`;
  }

  draw(view: View): void {
    const { g, map, seen } = this;
    if (!seen.w) return;
    withTheme(map.theme, () => {
      if (this.painted !== map) {
        this.painted = map;
        map.backdrop(this.back);
        this.ground.clearRect(0, 0, WIDTH, HEIGHT);
        drawBase(this.ground, plain(map));
      }
      const isolated = (draw: () => void) => { g.save(); draw(); g.restore(); };
      // on small windows everything moves closer together
      const col = (part: number) => Math.round((seen.x + seen.w * part) / TILE), row = FLOOR - 1;
      const home = col(0.24), at = { x: home * TILE + (TILE - PLAYER_W) / 2, y: FLOOR * TILE - PLAYER_H };
      g.save();
      g.translate(-seen.x, -seen.y);
      g.drawImage(this.back.canvas, 0, 0);
      isolated(() => map.scene?.(g, view));
      g.drawImage(this.ground.canvas, 0, 0);
      drawGoal(g, { col: Math.max(home + 5, col(0.8)), row }, view);
      this.spikes.piece.col = Math.max(home + 2, col(0.5) - 1);
      isolated(() => this.spikes.def.draw(g, this.spikes, view));
      const age = view.time - this.pickedAt, standing: PlayerState = { ...createPlayer(at), grounded: true };
      isolated(() => (age < CHEER ? drawWin(g, this.character, at.x, at.y, age, view) : this.character.draw(g, standing, view)));
      g.restore();
    });
  }
}
