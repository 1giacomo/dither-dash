import { HEIGHT, PLAYER_H, PLAYER_W, WIDTH } from '../core/constants';
import { goalRect, pieceRect } from '../core/geometry';
import type { Rect, View, World } from '../core/types';
import { bayer } from '../design/dither';
import { COLOR, rgb } from '../design/palette';
import { DEEPEST } from './size';

/** px of light around the player, and around what glows by itself. */
const LAMP = 46, GLOW = 11, FLAG = 18;
/** The edge of the light, from the outside in: how far out, and how much of the dark is gone there. */
const EDGE: readonly (readonly [number, number])[] = [[20, 0.12], [15, 0.3], [10, 0.5], [5, 0.75], [0, 1]];
/** Seconds the whole level can be seen before it gets dark, and how long that takes. */
const LIT = 1.1, CLOSING = 0.7;

interface Light { box: Rect; reach: number }

/** What can be seen in the dark: a circle around the player, everything that hurts, what can be picked up, and the flag. */
export function lights(world: World, view: View): Light[] {
  const { player: p } = world, flicker = view.calm ? 0 : Math.round(Math.sin(view.time * 9) + Math.sin(view.time * 23) * 0.6);
  const out: Light[] = [
    { box: { x: p.x, y: p.y, w: PLAYER_W, h: PLAYER_H }, reach: LAMP + flicker },
    { box: goalRect(world.level.goal), reach: FLAG + flicker },
  ];
  for (const rt of world.pieces) {
    if (rt.def.role === 'power') out.push({ box: pieceRect(rt.piece), reach: GLOW });
    // where a hazard lives, also while it is off, and where it is right now
    if (rt.def.role === 'hazard') out.push({ box: pieceRect(rt.piece), reach: GLOW >> 1 });
    for (const c of rt.def.colliders(rt)) if (c.kind === 'hazard') out.push({ box: c, reach: GLOW });
  }
  return out;
}

/** 0 = the level is lit as always, 1 = dark. `since`: seconds since this try began. */
export const darkness = (since: number): number => Math.max(0, Math.min(1, (since - LIT) / CLOSING));

/** For each pixel of the level how much light it gets: 0 = none, EDGE.length = all. */
const lit = new Uint8Array(WIDTH * (HEIGHT + DEEPEST));
export function shine(list: readonly Light[], wider = 0): Uint8Array {
  lit.fill(0);
  // from the outside in, so that the brighter light wins where two meet
  EDGE.forEach(([out], step) => { for (const { box, reach } of list) hole(box, reach + out + wider, step + 1); });
  return lit;
}
/** Everything within `reach` of a box, in rows of whole pixels. */
function hole(b: Rect, reach: number, step: number): void {
  const x = Math.round(b.x), y = Math.round(b.y), w = Math.round(b.w), h = Math.round(b.h);
  for (let row = Math.max(0, y - reach); row < Math.min(HEIGHT + DEEPEST, y + h + reach); row++) {
    const dy = row < y ? y - row : row >= y + h ? row - y - h + 1 : 0, dx = Math.floor(Math.sqrt(reach * reach - dy * dy));
    const from = Math.max(0, x - dx), to = Math.min(WIDTH, x + w + dx);
    if (from < to) lit.fill(step, row * WIDTH + from, row * WIDTH + to);
  }
}

/** For each step of light the 8 × 8 pixels of the dither: is this one still dark? */
const DITHER = [0, ...EDGE.map(([, amount]) => amount)].map(amount => Uint8Array.from({ length: 64 }, (_, i) => +(bayer(i & 7, i >> 3) >= amount)));
let mask: { g: CanvasRenderingContext2D; picture: ImageData; pixels: Uint32Array; night: number } | null = null;

/**
 * The lights go out. The dark is laid over the finished level with dithered
 * holes in it, so nothing is ever half transparent. Drawing only: the level is
 * the same as with the light on.
 */
export function drawDark(g: CanvasRenderingContext2D, world: World, view: View, since: number): void {
  const { bottom = HEIGHT } = view;
  const dark = view.calm ? Math.floor(darkness(since)) : darkness(since);
  if (dark <= 0) return;
  if (mask?.g.canvas.height !== bottom) {
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH; canvas.height = bottom;
    const own = canvas.getContext('2d')!, picture = own.createImageData(WIDTH, bottom), pixels = new Uint32Array(picture.data.buffer);
    picture.data.set([...rgb(COLOR.night), 255]);
    mask = { g: own, picture, pixels, night: pixels[0]! };
  }
  const { pixels, night } = mask, light = shine(lights(world, view), Math.round((1 - dark) ** 2 * WIDTH));
  for (let y = 0, i = 0; y < bottom; y++) for (let x = 0; x < WIDTH; x++, i++) pixels[i] = DITHER[light[i]!]![(y & 7) * 8 + (x & 7)] ? night : 0;
  mask.g.putImageData(mask.picture, 0, 0);
  g.drawImage(mask.g.canvas, 0, 0);
}
